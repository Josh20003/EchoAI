import { authenticatedFetch } from '../scripts/test-fixtures/account.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { once } from 'node:events'
import { unzipSync, strFromU8 } from 'fflate'
import { convertPDFLocally } from '../server/local-conversions.js'
import { createApp, readAIConfig } from '../server/app.js'
import { conversionIntent } from '../shared/conversions.js'
import { makePDF } from '../scripts/test-fixtures/pdf.js'

const input = makePDF()
const convert = (toolId, bytes = input, options) => convertPDFLocally({ toolId, filename: 'Report.pdf', bytes }, options)
const xml = (files, name) => strFromU8(files[name])

test('PDF to Word creates a real document with editable source text from every page', async () => {
  const result = await convert('pdf-to-word')
  const files = unzipSync(result.bytes)
  assert.equal(result.filename, 'Report.docx')
  assert.match(result.mime, /wordprocessingml/)
  const body = xml(files, 'word/document.xml')
  assert.match(body, /EchoAI conversion page 1/)
  assert.match(body, /EchoAI conversion page 2/)
  assert.match(body, /Design/)
  assert.match(body, /<w:t[^>]*>[^<]*1200[^<]*<\/w:t>/)
})

test('PDF to Excel extracts actual table cells and keeps identifiers and formula-like text literal', async () => {
  const result = await convert('pdf-to-excel')
  const files = unzipSync(result.bytes)
  assert.equal(result.filename, 'Report.xlsx')
  assert.match(xml(files, 'xl/workbook.xml'), /Page 2/)
  const cells = xml(files, 'xl/worksheets/sheet1.xml')
  assert.match(cells, /1200/)
  const strings = files['xl/sharedStrings.xml'] ? xml(files, 'xl/sharedStrings.xml') : cells
  assert.match(strings, /Design/)
  assert.match(strings, /00123/)
  assert.match(strings, /=1\+1/)
  assert.doesNotMatch(cells, /<f(?:\s|>)/)
  assert.ok(files['xl/worksheets/sheet2.xml'])
})

test('PDF to PowerPoint creates one image slide per page and retains extracted text in notes', async () => {
  const result = await convert('pdf-to-powerpoint')
  const files = unzipSync(result.bytes)
  assert.equal(result.filename, 'Report.pptx')
  assert.ok(files['ppt/slides/slide1.xml'] && files['ppt/slides/slide2.xml'])
  assert.match(xml(files, 'ppt/slides/slide1.xml'), /<p:pic>/)
  assert.match(xml(files, 'ppt/notesSlides/notesSlide2.xml'), /EchoAI conversion page 2/)
  assert.ok(Object.keys(files).some(name => name.startsWith('ppt/media/') && files[name].byteLength > 100))
})

test('image-only PDFs remain visible in Word and PowerPoint while Excel explains its OCR requirement', async () => {
  const scan = makePDF({ count: 1, imageOnly: true })
  const word = unzipSync((await convert('pdf-to-word', scan)).bytes)
  assert.match(xml(word, 'word/document.xml'), /<w:drawing>/)
  assert.ok(Object.keys(word).some(name => name.startsWith('word/media/')))
  const slides = unzipSync((await convert('pdf-to-powerpoint', scan)).bytes)
  assert.ok(slides['ppt/slides/slide1.xml'])
  await assert.rejects(convert('pdf-to-excel', scan), error => error.status === 422 && /OCR/.test(error.message))
})

test('invalid PDFs, page limits, cancellation and deadlines stop without fake downloads', async () => {
  await assert.rejects(convert('pdf-to-word', Buffer.from('%PDF-1.4\nnot a real PDF')), error => error.status === 422 && !error.message.includes('node_modules'))
  await assert.rejects(convert('pdf-to-word', makePDF({ count: 61 })), error => error.status === 413 && /60 pages/.test(error.message))
  await assert.rejects(convert('pdf-to-word', input, { timeoutMs: 1 }), error => error.status === 504)
  const controller = new AbortController()
  const job = convert('pdf-to-powerpoint', input, { signal: controller.signal })
  controller.abort()
  await assert.rejects(job, error => error.status === 499)
})

test('the HTTP route serves local Office conversions without a provider key or network call', async t => {
  let externalCalls = 0
  const server = createApp({ directory: null, storage: null, config: readAIConfig({}), conversionConfig: { secretKey: '', timeoutMs: 120000 }, fetchConversion: () => { externalCalls++; throw new Error('Unexpected provider call') } }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const base = `http://127.0.0.1:${server.address().port}`
  const loggedIn = await authenticatedFetch(base)
  const status = await (await loggedIn(`${base}/api/conversions/status`)).json()
  assert.equal(status.providers.local, true)
  assert.equal(status.providers.ilovepdf, false)
  assert.equal(status.tools.find(tool => tool.id === 'pdf-to-word').configured, true)
  const response = await loggedIn(`${base}/api/conversions/pdf-to-word?filename=Report.pdf`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: input })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-output-filename'), 'Report.docx')
  assert.match(response.headers.get('content-type'), /wordprocessingml/)
  assert.ok(unzipSync(new Uint8Array(await response.arrayBuffer()))['word/document.xml'])
  assert.equal(externalCalls, 0)
  assert.equal(conversionIntent('Convert it to Excel', [{ id: 'pdf', name: 'Report.pdf' }], [{ fileIds: [], convertedFiles: [{ id: 'pdf', name: 'Report.pdf' }] }]).toolId, 'pdf-to-excel')
})
