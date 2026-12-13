import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { createApp } from '../server/app.js'
import { loadStorage, r2Storage } from '../server/object-storage.js'
import { authenticatedFetch } from '../scripts/test-fixtures/account.js'

async function start(t, storage = null) {
  const directory = mkdtempSync(join(tmpdir(), 'echoai-api-'))
  const app = createApp({ directory, storage })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
    app.locals.db.close()
    rmSync(directory, { recursive: true, force: true, maxRetries: 3 })
  })
  return { base: 'http://127.0.0.1:' + server.address().port, db: app.locals.db, directory }
}
const json = (data, method = 'POST') => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
const postFile = { method: 'POST', body: 'private text 1234', headers: { 'Content-Type': 'application/octet-stream' } }

test('registration, password checks, protected endpoints, session rotation, logout and expiration', async t => {
  const { base, db } = await start(t)
  const api = base + '/api/'
  for (const path of ['workspace', 'ai/status', 'conversions/status', 'files/missing']) {
    assert.equal((await fetch(api + path)).status, 401)
  }
  assert.equal((await fetch(api + 'chat', json({}))).status, 401)
  const data = { email: 'fixture@example.test', password: 'a test account password', name: 'First' }
  assert.equal((await fetch(api + 'auth/signup', json({ ...data, password: '123' }))).status, 400)
  const first = await authenticatedFetch(base)
  const current = await (await first(api + 'auth/session')).json()
  assert.equal(current.user.email, data.email)
  assert.equal((await first(api + 'workspace', { headers: { 'X-Echo-Account': 'another-owner' } })).status, 401)
  assert.equal((await first(api + 'workspace', { headers: { Origin: 'https://invalid.example' } })).status, 403)
  assert.equal((await fetch(api + 'auth/signup', json({ ...data, email: 'FIXTURE@example.test' }))).status, 409)
  assert.equal((await fetch(api + 'auth/login', json({ ...data, password: 'wrong' }))).status, 401)
  assert.equal((await first(api + 'auth/logout', { method: 'POST' })).status, 204)
  assert.equal((await first(api + 'workspace')).status, 401)
  const login = await fetch(api + 'auth/login', json(data))
  assert.equal(login.status, 200)
  const header = login.headers.get('set-cookie')
  assert.match(header, /HttpOnly/i)
  assert.match(header, /SameSite=Strict/i)
  const session = () => fetch(api + 'workspace', { headers: { Cookie: header.split(';')[0] } })
  assert.equal((await session()).status, 200)
  db.exec('UPDATE sessions SET expires=0')
  assert.equal((await session()).status, 401)
})

test('workspace revisions, real uploads and files stay isolated between two accounts', async t => {
  const { base } = await start(t)
  const first = await authenticatedFetch(base)
  const second = await authenticatedFetch(base, 'second@example.test')
  const path = base + '/api/workspace'
  const state = { categories: [], preferences: { name: 'User', email: 'other@example.test' }, conversations: [{ title: 'private' }], revision: 0 }
  assert.equal((await first(path, json(state, 'PUT'))).status, 200)
  assert.equal((await first(path, json(state, 'PUT'))).status, 409)
  assert.equal((await first(base + '/api/files?name=../escape.txt', postFile)).status, 400)
  const upload = await first(base + '/api/files?name=report.txt', postFile)
  assert.equal(upload.status, 201)
  const { file } = await upload.json()
  const item = base + '/api/files/' + file.id
  assert.equal(file.text, postFile.body)
  assert.equal((await (await first(path)).json()).preferences.email, 'fixture@example.test')
  const other = await (await second(path)).json()
  assert.equal(other.canImport, false)
  assert.deepEqual(other.files, [])
  assert.equal(other.conversations, undefined)
  for (const method of ['GET', 'PATCH', 'DELETE']) assert.equal((await second(item, { method })).status, 404)
  assert.equal((await first(item, json({ name: 'renamed.txt', favorite: true }, 'PATCH'))).status, 200)
  assert.equal(await (await first(item)).text(), postFile.body)
  assert.equal((await first(item, { method: 'DELETE' })).status, 204)
  assert.equal((await first(item)).status, 404)
})

test('R2 adapter uses private owner keys, streams correct bytes and cleans up on deletion or failed write', async t => {
  assert.equal(loadStorage(null, {}), null)
  assert.throws(() => loadStorage(null, { R2_BUCKET: 'incomplete' }))
  const objects = new Map()
  let unavailable = false
  const storage = r2Storage({ accountId: '0'.repeat(32), bucket: 'test-bucket', accessKeyId: 'fixture', secretAccessKey: 'test-only' }, {
    async send(command) {
      const { Bucket, Key, Body, ContentLength } = command.input
      assert.equal(Bucket, 'test-bucket')
      if (command.constructor.name === 'PutObjectCommand') {
        const chunks = []
        for await (const chunk of Body) chunks.push(chunk)
        if (unavailable) throw new Error('storage unavailable')
        const data = Buffer.concat(chunks)
        assert.equal(data.length, ContentLength)
        objects.set(Key, data)
      } else if (command.constructor.name === 'GetObjectCommand') return { Body: Readable.from([objects.get(Key)]) }
      else if (command.constructor.name === 'DeleteObjectCommand') objects.delete(Key)
      else assert.fail('Unexpected operation')
    }
  })
  const { base, directory } = await start(t, storage)
  const account = await authenticatedFetch(base)
  const { user } = await (await account(base + '/api/auth/session')).json()
  const { file } = await (await account(base + '/api/files?name=a.txt', postFile)).json()
  assert.equal(file.storage, 'r2')
  assert.deepEqual([...objects.keys()], ['echoai/' + user.id + '/' + file.id])
  const url = base + '/api/files/' + file.id
  assert.equal(await (await account(url)).text(), postFile.body)
  assert.equal(existsSync(join(directory, 'files', user.id, file.id + '.bin')), false)
  assert.equal((await account(url, { method: 'DELETE' })).status, 204)
  assert.equal(objects.size, 0)
  unavailable = true
  assert.equal((await account(base + '/api/files?name=b.txt', postFile)).status, 500)
  assert.deepEqual((await (await account(base + '/api/workspace')).json()).files, [])
})

test('uploads preserve the original and make readable PDF and Office text searchable', async t => {
  const { base } = await start(t)
  const account = await authenticatedFetch(base)
  for (const [filename, term] of [['proposal.pdf', /proposal/i], ['resume.docx', /experience/i], ['financial-report.xlsx', /development/i], ['presentation.pptx', /project goals/i]]) {
    const body = readFileSync('scripts/test-fixtures/data/' + filename)
    const response = await account(base + '/api/files?name=' + filename, { ...postFile, body })
    const { file } = await response.json()
    assert.match(file.text, term)
    const download = await account(base + '/api/files/' + file.id)
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), body)
  }
})
