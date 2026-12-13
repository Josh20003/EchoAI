import { authenticatedFetch } from '../scripts/test-fixtures/account.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import { unzipSync, strFromU8 } from 'fflate'
import { convertWithILovePDF, ConversionError, readConversionConfig } from '../server/conversions.js'
import { createApp, readAIConfig } from '../server/app.js'
import { CONVERSION_TOOLS, conversionIntent, MAX_CONVERSION_BYTES } from '../shared/conversions.js'

const input = readFileSync(new URL('../scripts/test-fixtures/data/resume.docx', import.meta.url))
const pdf = readFileSync(new URL('../scripts/test-fixtures/data/proposal.pdf', import.meta.url))
const config = { secretKey: 'secret_test_key_not_a_real_credential', timeoutMs: 1000 }
const file = { toolId: 'word-to-pdf', filename: 'Resume.docx', bytes: input }
const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })
function provider({ startServer = 'api11.ilovepdf.com', failed = false, output = pdf, status = 200 } = {}) {
  const calls = []
  return { calls, fetch: async (url, options = {}) => {
    calls.push({ url, ...options })
    if (url.includes('/start/')) return json({ server: startServer, task: 'test_task_12345678' })
    if (options.method === 'DELETE') return json({ status: 'TaskDeleted' })
    if (url.endsWith('/upload')) return json({ server_filename: 'uploaded-file.docx' })
    if (url.endsWith('/process')) return json({ status: failed ? 'TaskError' : 'TaskSuccess', output_filenumber: 1 })
    return new Response(output, { status })
  } }
}

test('conversion executes the official workflow, returns actual output bytes and removes its task', async () => {
  const mock = provider()
  const result = await convertWithILovePDF(file, { config, fetchProvider: mock.fetch })
  assert.equal(result.filename, 'Resume.pdf')
  assert.equal(result.mime, 'application/pdf')
  assert.deepEqual(result.bytes, pdf)
  assert.deepEqual(mock.calls.map(call => call.method || 'GET'), ['GET', 'POST', 'POST', 'GET', 'DELETE'])
  assert.equal(mock.calls[0].url, 'https://api.ilovepdf.com/v1/start/officepdf')
  for (const call of mock.calls) { assert.equal(call.headers['X-Api-Key'], config.secretKey); assert.equal(call.redirect, 'error'); assert.ok(!call.url.includes(config.secretKey)) }
  const upload = mock.calls[1].body
  assert.equal(upload.get('task'), 'test_task_12345678')
  assert.equal(upload.get('file').name, 'Resume.docx')
  assert.deepEqual(Buffer.from(await upload.get('file').arrayBuffer()), input)
  const processing = JSON.parse(mock.calls[2].body)
  assert.equal(processing.tool, 'officepdf')
  assert.equal(processing.files[0].filename, 'Resume.docx')
  assert.equal(processing.ignore_errors, false)
  assert.ok(!mock.calls[2].body.includes(config.secretKey))
})

test('a project key pair signs short-lived tokens and supports assigned Office processing hosts', async () => {
  const pair = readConversionConfig({ ILOVEPDF_PUBLIC_KEY: ' project_test_public ', ILOVEPDF_SECRET_KEY: ` ${config.secretKey} ` })
  const mock = provider({ startServer: 'api43w.ilovepdf.com' })
  const result = await convertWithILovePDF(file, { config: pair, fetchProvider: mock.fetch })
  assert.equal(result.mime, 'application/pdf')
  const authorization = mock.calls[0].headers.Authorization
  assert.ok(authorization.startsWith('Bearer '))
  const [header, payload, signature] = authorization.slice(7).split('.')
  const claims = JSON.parse(Buffer.from(payload, 'base64url'))
  assert.equal(JSON.parse(Buffer.from(header, 'base64url')).alg, 'HS256')
  assert.equal(claims.jti, 'project_test_public')
  assert.equal(claims.iss, 'api.ilovepdf.com')
  assert.ok(claims.iat <= Date.now() / 1000 && claims.exp > Date.now() / 1000)
  assert.ok(claims.exp - claims.iat <= 610)
  assert.equal(signature, createHmac('sha256', config.secretKey).update(`${header}.${payload}`).digest('base64url'))
  for (const call of mock.calls) {
    assert.equal(call.headers.Authorization, authorization)
    assert.equal(call.headers['X-Api-Key'], undefined)
    assert.ok(!JSON.stringify({ url: call.url, headers: call.headers }).includes(config.secretKey))
  }
})

test('missing credentials and invalid input never send a file to the provider', async () => {
  const mock = provider()
  await assert.rejects(convertWithILovePDF(file, { config: { ...config, secretKey: '' }, fetchProvider: mock.fetch }), /not connected/)
  await assert.rejects(convertWithILovePDF({ ...file, bytes: Buffer.from('not a Word document') }, { config, fetchProvider: mock.fetch }), /contents do not match/)
  await assert.rejects(convertWithILovePDF({ ...file, toolId: 'pdf-to-svg' }, { config, fetchProvider: mock.fetch }), /supported/)
  await assert.rejects(convertWithILovePDF({ ...file, bytes: Buffer.alloc(MAX_CONVERSION_BYTES + 1) }, { config, fetchProvider: mock.fetch }), /30 MB/)
  assert.equal(mock.calls.length, 0)
})

test('provider-assigned URLs cannot receive credentials outside the official host allowlist', async () => {
  for (const host of ['evil.example', 'api11.ilovepdf.com.evil.example', 'api11.ilovepdf.com:443', 'https://api11.ilovepdf.com']) {
    const mock = provider({ startServer: host })
    await assert.rejects(convertWithILovePDF(file, { config, fetchProvider: mock.fetch }), /invalid processing server/)
    assert.equal(mock.calls.length, 1)
  }
})

test('failed processing and invalid download data do not become successful converted files', async () => {
  const failed = provider({ failed: true })
  await assert.rejects(convertWithILovePDF(file, { config, fetchProvider: failed.fetch }), /did not finish/)
  assert.ok(!failed.calls.some(call => call.url.includes('/download/')))
  assert.equal(failed.calls.at(-1).method, 'DELETE')
  const invalid = provider({ output: Buffer.from('<html>provider error</html>') })
  await assert.rejects(convertWithILovePDF(file, { config, fetchProvider: invalid.fetch }), /invalid converted file/)
  assert.equal(invalid.calls.at(-1).method, 'DELETE')
})

test('provider errors are sanitized and deadlines stop waiting without automatic retries', async () => {
  let calls = 0
  await assert.rejects(convertWithILovePDF(file, { config, fetchProvider: async () => { calls++; return new Response(config.secretKey, { status: 401 }) } }), error => error instanceof ConversionError && error.status === 503 && !error.message.includes(config.secretKey))
  assert.equal(calls, 1)
  await assert.rejects(convertWithILovePDF(file, { config: { ...config, timeoutMs: 20 }, fetchProvider: (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })) }), error => error.status === 504)
})

test('PDF pages can return a ZIP and image conversion selects the correct tool', async () => {
  const zip = readFileSync(new URL('../scripts/test-fixtures/data/financial-report.xlsx', import.meta.url))
  const mock = provider({ output: zip })
  const result = await convertWithILovePDF({ toolId: 'pdf-to-jpg', filename: 'Project.pdf', bytes: pdf }, { config, fetchProvider: mock.fetch })
  assert.equal(result.filename, 'Project-converted.zip')
  assert.equal(result.mime, 'application/zip')
  assert.equal(JSON.parse(mock.calls[2].body).pdfjpg_mode, 'pages')
  const image = provider()
  await convertWithILovePDF({ toolId: 'image-to-pdf', filename: 'image.png', bytes: readFileSync(new URL('../public/crystal-ball-logo.png', import.meta.url)) }, { config, fetchProvider: image.fetch })
  assert.equal(image.calls[0].url, 'https://api.ilovepdf.com/v1/start/imagepdf')
})

test('conversion routing validates uploads and does not expose project credentials', async t => {
  const mock = provider()
  const server = createApp({ directory: null, storage: null, config: readAIConfig({}), conversionConfig: config, fetchConversion: mock.fetch }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const base = `http://127.0.0.1:${server.address().port}`
  const loggedIn = await authenticatedFetch(base)
  const status = await (await loggedIn(`${base}/api/conversions/status`)).json()
  assert.equal(status.configured, true)
  assert.equal(status.tools.length, 14)
  assert.ok(!JSON.stringify(status).includes(config.secretKey))
  const response = await loggedIn(`${base}/api/conversions/word-to-pdf?filename=Resume.docx`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: input })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-output-filename'), 'Resume.pdf')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf)
  const unsupported = await loggedIn(`${base}/api/conversions/pdf-to-svg?filename=Test.pdf`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: pdf })
  assert.equal(unsupported.status, 400)
})

test('chat conversion intent handles file names, attachments, formats and clarification without inventing capabilities', () => {
  const files = [{ id: 'resume', name: 'Resume.docx' }, { id: 'proposal', name: 'Project Proposal.pdf' }]
  assert.equal(conversionIntent('Convert Resume.docx to PDF', files).toolId, 'word-to-pdf')
  assert.equal(conversionIntent('turn this into JPG', files, [], [files[1]]).toolId, 'pdf-to-jpg')
  assert.equal(conversionIntent('Convert Project Proposal.pdf to Word', files).toolId, 'pdf-to-word')
  assert.equal(conversionIntent('Convert Project Proposal.pdf to Excel', files).toolId, 'pdf-to-excel')
  assert.equal(conversionIntent('Convert Project Proposal.pdf to PowerPoint', files).toolId, 'pdf-to-powerpoint')
  const request = [{ conversionRequest: { output: 'PDF' } }]
  assert.equal(conversionIntent('Resume.docx', files, request).toolId, 'word-to-pdf')
  assert.equal(conversionIntent('PDF', files, [{ conversionRequest: { sourceIds: ['resume'] } }]).toolId, 'word-to-pdf')
  assert.equal(conversionIntent('hello', files), null)
  assert.equal(conversionIntent('save this file', files), null)
  assert.equal(conversionIntent('Now convert it to JPG', [...files, { id: 'result', name: 'Resume.pdf' }], [{ convertedFiles: [{ id: 'result', name: 'Resume.pdf' }] }]).toolId, 'pdf-to-jpg')
})

test('a conversational format correction keeps the selected PowerPoint and requires a clear target', () => {
  const slides = { id: 'slides', name: 'Faculty Workload Planner.pptx' }
  const history = [{ conversionRequest: { sourceUploadIds: [slides.id] } }]
  assert.equal(conversionIntent('convert it to docx', [], history, [slides]).toolId, 'powerpoint-to-word')
  assert.equal(conversionIntent('convert it to JPG', [], history, [slides]).mismatch, true)
  for (const reply of ['okay to pdf', 'OK, PDF please!', 'Yes, as a PDF.', 'PDF instead', 'sure, to .pdf']) {
    const intent = conversionIntent(reply, [], history, [slides])
    assert.equal(intent.toolId, 'powerpoint-to-pdf', reply)
    assert.deepEqual(intent.sourceIds, [slides.id])
  }
  assert.equal(conversionIntent('okay to pdf'), null)
  for (const reply of ['okay', 'no PDF', 'do not convert it to PDF', 'is it okay to PDF?', 'save it']) {
    assert.equal(conversionIntent(reply, [], history, [slides]), null, reply)
  }
})

test('all conversion tools recognize short replies from attachments and saved files', () => {
  const replies = {
    PDF: ['okay to pdf', 'PDF instead'], DOCX: ['ok, to Word', 'yes, .docx', 'a Word document'],
    XLSX: ['okay to excel', 'xlsx instead', 'make it a spreadsheet'],
    PPTX: ['okay to powerpoint', 'go with pptx', 'power point', 'yes, a presentation please'],
    JPG: ['okay to jpg', 'JPEG instead', 'yes, images please'],
  }
  for (const tool of CONVERSION_TOOLS) {
    for (const ext of tool.input) {
      const source = { name: 'Report.' + ext, id: 'original' }
      for (const reply of replies[tool.output]) {
        const saved = [{ conversionRequest: { sourceIds: ['original'] } }]
        assert.equal(conversionIntent(reply, [source], saved).toolId, tool.id, reply)
        assert.equal(conversionIntent(reply, [], [], [source]).toolId, tool.id, reply)
      }
    }
  }
})

test('each cross-Office route processes one temporary export and delivers the requested Office archive', async t => {
  const mock = provider()
  const app = createApp({ directory: null, storage: null, config: readAIConfig({}), conversionConfig: { ...config, timeoutMs: 30000 }, fetchConversion: mock.fetch })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close(); app.locals.db.close() })
  const names = { DOCX: 'resume.docx', XLSX: 'financial-report.xlsx', PPTX: 'presentation.pptx' }
  const members = { DOCX: 'word/document.xml', XLSX: 'xl/worksheets/sheet1.xml', PPTX: 'ppt/slides/slide1.xml' }
  for (const tool of CONVERSION_TOOLS.filter(item => item.engine === 'via-pdf')) {
    const name = names[tool.input.at(-1)]
    const body = readFileSync('scripts/test-fixtures/data/' + name)
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/conversions/' + tool.id + '?filename=' + name, {
      method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' }
    })
    assert.equal(response.status, 200, tool.id)
    assert.equal(response.headers.get('x-output-filename'), name.split('.')[0] + '.' + tool.output.toLowerCase())
    const archive = unzipSync(new Uint8Array(await response.arrayBuffer()))
    assert.ok(archive[members[tool.output]], tool.id)
    if (tool.output === 'DOCX') assert.match(strFromU8(archive['word/document.xml']), /Project Proposal/)
  }
  assert.equal(mock.calls.filter(call => call.url.endsWith('/start/officepdf')).length, 6)
  assert.equal(mock.calls.filter(call => call.method === 'DELETE').length, 6)
  assert.equal(app.locals.db.prepare('SELECT count(*) AS n FROM files').get().n, 0)
})

test('guests can request only conversions and have a separate rate limit from signed-in accounts', async t => {
  const mock = provider()
  const app = createApp({ directory: null, storage: null, config: readAIConfig({}), conversionConfig: config, fetchConversion: mock.fetch })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close(); app.locals.db.close() })
  const base = 'http://127.0.0.1:' + server.address().port
  const path = base + '/api/conversions/word-to-pdf?filename=Resume.docx'
  const post = { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: input }
  for (const route of ['chat', 'files?name=Resume.docx', 'workspace']) {
    assert.equal((await fetch(base + '/api/' + route, post)).status, 401)
  }
  assert.equal((await fetch(base + '/api/conversions/status')).status, 401)
  assert.equal((await fetch(path, { ...post, headers: { ...post.headers, Origin: 'https://example.invalid' } })).status, 403)
  assert.equal(mock.calls.length, 0)
  for (let n = 0; n < 10; n++) {
    const response = await fetch(path, post)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('set-cookie'), null)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf)
  }
  const blocked = await fetch(path, post)
  assert.equal(blocked.status, 429)
  assert.ok(Number(blocked.headers.get('retry-after')) > 0)
  for (const table of ['files', 'users', 'sessions']) assert.equal(app.locals.db.prepare('SELECT count(*) AS n FROM ' + table).get().n, 0)
  const signed = await authenticatedFetch(base)
  assert.equal((await signed(path, post)).status, 200)
})
