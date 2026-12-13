import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { r2Storage } from '../server/object-storage.js'

async function configure() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Run npm run setup:r2 in a local interactive terminal.')
  const directory = resolve('.echoai')
  const path = join(directory, 'r2.json')
  if (existsSync(path)) throw new Error('R2 is already configured. Move .echoai/r2.json to a secure backup before changing buckets.')
  let muted = false
  const output = new Writable({
    write(chunk, _, done) {
      if (muted) done()
      else process.stdout.write(chunk, done)
    }
  })
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 })
  const ask = async (prompt, hidden = false) => {
    process.stdout.write(prompt + ' ')
    muted = hidden
    try { return (await rl.question('')).trim() }
    finally { muted = false; if (hidden) process.stdout.write('\n') }
  }
  console.log('Use a private bucket and an Object Read & Write token scoped to it.')
  console.log('This test writes, reads and deletes one small random object. Normal R2 rates apply.')
  let config
  try {
    config = {
      accountId: await ask('Cloudflare account ID:'),
      bucket: await ask('Bucket name:'),
      accessKeyId: await ask('Access Key ID (hidden):', true),
      secretAccessKey: await ask('Secret Access Key (hidden):', true)
    }
    if (!/^y(es)?$/i.test(await ask('Test this bucket and save the credentials in .echoai/r2.json? [y/N]'))) return
  } finally { rl.close() }
  const storage = r2Storage(config)
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const temp = await mkdtemp(join(directory, 'verify-'))
  const file = join(temp, 'probe')
  const id = randomUUID()
  const data = Buffer.from(randomUUID())
  try {
    await writeFile(file, data, { mode: 0o600 })
    await storage.put('setup', id, file, data.length)
    try {
      const chunks = []
      await storage.send('setup', id, new Writable({ write(chunk, _, done) { chunks.push(chunk); done() } }))
      if (!Buffer.concat(chunks).equals(data)) throw new Error('Check failed')
    } finally { await storage.remove('setup', id) }
  } catch {
    throw new Error('R2 verification failed. Check your connection, bucket and permissions. No credentials saved. Check for a leftover test object at echoai/setup/' + id)
  } finally { await rm(temp, { recursive: true, force: true }) }
  await writeFile(path, JSON.stringify(config), { flag: 'wx', mode: 0o600 })
  console.log('Verified R2 upload, download and deletion. Restart the EchoAI server. New uploads will use R2.')
}

configure().catch(error => { console.error(error.message); process.exitCode = 1 })
