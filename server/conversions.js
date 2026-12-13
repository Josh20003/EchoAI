import express from 'express'
import { createHmac } from 'node:crypto'
import { ConversionError } from './conversion-errors.js'
import { convertPDFLocally } from './local-conversions.js'
import { CONVERSION_TOOLS, MAX_CONVERSION_BYTES, conversionTool, fileExtension } from '../shared/conversions.js'

const API = 'https://api.ilovepdf.com/v1'
const MAX_OUTPUT_BYTES = 75 * 1024 * 1024
export { ConversionError } from './conversion-errors.js'
export function readConversionConfig(env = process.env) {
  return { publicKey: (env.ILOVEPDF_PUBLIC_KEY || '').trim(), secretKey: (env.ILOVEPDF_SECRET_KEY || '').trim(), timeoutMs: 120_000 }
}
function authenticationHeaders(config) {
  if (!config.publicKey) return { 'X-Api-Key': config.secretKey }
  // Match the official SDK's self-signed token, with a short expiration.
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ jti: config.publicKey, iss: 'api.ilovepdf.com', iat: now - 5, exp: now + 600 })}`
  const signature = createHmac('sha256', config.secretKey).update(unsigned).digest('base64url')
  return { Authorization: `Bearer ${unsigned}.${signature}` }
}
const safeName = name => String(name || '').replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '').trim().slice(0, 180)
const starts = (buffer, hex) => buffer.subarray(0, hex.length / 2).equals(Buffer.from(hex, 'hex'))
function validateInput(tool, filename, bytes) {
  if (!tool) throw new ConversionError(400, 'Choose a supported conversion tool.')
  if (!filename || !Buffer.isBuffer(bytes) || !bytes.length) throw new ConversionError(400, 'Choose a nonempty file to convert.')
  if (bytes.length > MAX_CONVERSION_BYTES) throw new ConversionError(413, 'Conversion files must be 30 MB or smaller.')
  const extension = fileExtension(filename)
  if (!tool.input.includes(extension)) throw new ConversionError(415, `This tool accepts ${tool.input.join(', ')} files.`)
  const valid = extension === 'PDF' ? bytes.subarray(0, 1024).includes(Buffer.from('%PDF-')) : extension === 'PNG' ? starts(bytes, '89504e470d0a1a0a') : ['JPG', 'JPEG'].includes(extension) ? starts(bytes, 'ffd8ff') : ['DOCX', 'XLSX', 'PPTX'].includes(extension) ? starts(bytes, '504b0304') : starts(bytes, 'd0cf11e0a1b11ae1')
  if (!valid) throw new ConversionError(415, 'The file contents do not match its extension. Choose the original document or image.')
}
function providerError(status) {
  if (status === 401 || status === 403) return new ConversionError(503, 'iLovePDF rejected the project key or its access restrictions. Check the conversion connection settings.')
  if (status === 429 || status === 402) return new ConversionError(429, 'The iLovePDF account has reached its credit or request limit. Check its dashboard before retrying.')
  if (status === 400 || status === 422) return new ConversionError(422, 'iLovePDF could not convert this file. Check that it opens correctly and is not password protected.')
  return new ConversionError(502, 'The conversion provider is unavailable. Please try again later.')
}
async function boundedBuffer(response, maximum) {
  if (Number(response.headers.get('content-length')) > maximum) {
    await response.body?.cancel()
    throw new ConversionError(413, 'The converted download is too large for this workspace.')
  }
  const chunks = []; let size = 0
  for await (const chunk of response.body || []) {
    size += chunk.byteLength
    if (size > maximum) throw new ConversionError(413, 'The converted download is too large for this workspace.')
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}
export async function convertWithILovePDF({ toolId, filename, bytes }, { config = readConversionConfig(), fetchProvider = fetch, signal: parentSignal } = {}) {
  const tool = conversionTool(toolId)
  filename = safeName(filename)
  validateInput(tool, filename, bytes)
  if (!tool.apiTool) throw new ConversionError(400, 'Choose a direct iLovePDF conversion.')
  if (!config.secretKey) throw new ConversionError(503, 'iLovePDF is not connected yet. Add ILOVEPDF_SECRET_KEY to the server configuration and restart the backend.')
  const deadline = AbortSignal.timeout(config.timeoutMs)
  const signal = parentSignal ? AbortSignal.any([parentSignal, deadline]) : deadline
  let server, task
  const headers = authenticationHeaders(config)
  const request = async (url, options = {}) => {
    const response = await fetchProvider(url, { ...options, headers: { ...headers, ...options.headers }, signal, redirect: 'error' })
    if (!response.ok) { await response.body?.cancel().catch(() => {}); throw providerError(response.status) }
    return response
  }
  const json = async (url, options) => {
    const response = await request(url, options)
    const data = await response.json().catch(() => null)
    if (!data || data.error) throw new ConversionError(502, 'iLovePDF returned an invalid task response. Please try again.')
    return data
  }
  try {
    const start = await json(`${API}/start/${tool.apiTool}`)
    // Office tasks can use hosts such as api43w. Keep credentials on official API hosts.
    if (!/^api[a-z0-9-]+\.ilovepdf\.com$/.test(start.server || '') || !/^[a-zA-Z0-9_-]{8,200}$/.test(start.task || '')) throw new ConversionError(502, 'iLovePDF returned an invalid processing server.')
    server = `https://${start.server}/v1`; task = start.task
    const body = new FormData()
    body.set('task', task); body.set('file', new Blob([bytes]), filename)
    const uploaded = await json(`${server}/upload`, { method: 'POST', body })
    if (typeof uploaded.server_filename !== 'string' || !uploaded.server_filename || uploaded.server_filename.length > 255) throw new ConversionError(502, 'iLovePDF did not accept the uploaded file.')
    const options = tool.apiTool === 'pdfjpg' ? { pdfjpg_mode: 'pages' } : tool.apiTool === 'imagepdf' ? { pagesize: 'fit', merge_after: true } : {}
    const processed = await json(`${server}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, tool: tool.apiTool, files: [{ server_filename: uploaded.server_filename, filename }], ignore_errors: false, ignore_password: false, ...options }) })
    if (!['TaskSuccess', 'TaskSuccessWithWarnings'].includes(processed.status) || Number(processed.output_filenumber) === 0) throw new ConversionError(422, 'The conversion did not finish successfully. No download was created.')
    const output = await boundedBuffer(await request(`${server}/download/${encodeURIComponent(task)}`), MAX_OUTPUT_BYTES)
    const pdf = output.subarray(0, 1024).includes(Buffer.from('%PDF-'))
    const jpg = starts(output, 'ffd8ff'), zip = starts(output, '504b0304')
    if (!output.length || (tool.output === 'PDF' ? !pdf && !zip : !jpg && !zip)) throw new ConversionError(502, 'iLovePDF returned an invalid converted file.')
    const extension = zip ? 'zip' : pdf ? 'pdf' : 'jpg'
    const name = `${filename.replace(/\.[^.]+$/, '')}${zip ? '-converted' : ''}.${extension}`
    return { bytes: output, filename: name, mime: zip ? 'application/zip' : pdf ? 'application/pdf' : 'image/jpeg' }
  } catch (error) {
    if (error instanceof ConversionError) throw error
    if (signal.aborted) throw new ConversionError(504, parentSignal?.aborted ? 'The conversion was cancelled.' : 'The conversion took too long. Check the provider dashboard before retrying.')
    throw new ConversionError(502, 'Unable to reach iLovePDF. Check the connection and try again later.')
  } finally {
    if (server && task) {
      try {
        const response = await fetchProvider(`${server}/task/${encodeURIComponent(task)}`, { method: 'DELETE', headers, signal: AbortSignal.timeout(5000), redirect: 'error' })
        await response.body?.cancel()
      } catch { /* Provider retention applies if immediate cleanup is unavailable. */ }
    }
  }
}

async function runConversion(input, { config, fetchProvider, signal }) {
  const tool = conversionTool(input.toolId)
  validateInput(tool, input.filename, input.bytes)
  if (tool.engine === 'local') return convertPDFLocally(input, { signal, timeoutMs: config.timeoutMs })
  if (tool.engine !== 'via-pdf') return convertWithILovePDF(input, { config, fetchProvider, signal })

  // The intermediate stays in this request. Never add it to the account or chat.
  const deadline = Date.now() + config.timeoutMs
  const pdf = await convertWithILovePDF({ ...input, toolId: tool.exportId }, { config, fetchProvider, signal })
  if (pdf.mime !== 'application/pdf') throw new ConversionError(422, 'The export did not produce a single PDF. Try a smaller document.')
  if (pdf.bytes.length > MAX_CONVERSION_BYTES) throw new ConversionError(413, 'The temporary PDF exceeded 30 MB. Try a smaller document.')
  const timeoutMs = deadline - Date.now()
  if (timeoutMs <= 0) throw new ConversionError(504, 'The conversion took too long. Try a smaller document.')
  return convertPDFLocally({ toolId: tool.importId, filename: pdf.filename, bytes: pdf.bytes }, { signal, timeoutMs })
}

export function conversionRouter({ config = readConversionConfig(), fetchProvider = fetch } = {}) {
  const router = express.Router(); let active = 0
  const guests = new Map()
  router.get('/status', (_req, res) => res.set('Cache-Control', 'no-store').json({ configured: true, provider: 'iLovePDF + EchoAI local converter', providers: { ilovepdf: Boolean(config.secretKey), local: true }, maxBytes: MAX_CONVERSION_BYTES, localMaxPages: 60, tools: CONVERSION_TOOLS.map(({ apiTool, ...tool }) => ({ ...tool, configured: tool.engine === 'local' || Boolean(config.secretKey) })), unsupported: [] }))
  router.post('/:tool', (req, res, next) => {
    if (!conversionTool(req.params.tool)) return res.status(400).json({ error: 'Choose a supported conversion tool.' })
    if (conversionTool(req.params.tool).engine !== 'local' && !config.secretKey) return res.status(503).json({ error: 'iLovePDF is not connected yet. Add ILOVEPDF_SECRET_KEY to the server configuration and restart the backend.' })
    if (!req.is('application/octet-stream')) return res.status(415).json({ error: 'Send the original file as a binary upload.' })
    if (active >= 2) return res.status(429).json({ error: 'Two conversions are already running. Wait for one to finish.' })
    if (!req.user) {
      const now = Date.now()
      for (const [ip, entry] of guests) if (entry.until <= now) guests.delete(ip)
      const entry = guests.get(req.ip) || { count: 0, until: now + 10 * 60_000 }
      if (entry.count >= 10) {
        return res.status(429).set('Retry-After', String(Math.ceil((entry.until - now) / 1000)))
          .json({ error: 'Guest conversion limit reached. Try again in a few minutes or sign in.' })
      }
      entry.count++
      guests.set(req.ip, entry)
    }
    active++; res.once('close', () => { active-- }); next()
  }, express.raw({ type: 'application/octet-stream', limit: MAX_CONVERSION_BYTES, inflate: false }), async (req, res) => {
    const controller = new AbortController()
    res.once('close', () => { if (!res.writableEnded) controller.abort() })
    try {
      if (typeof req.query.filename !== 'string') throw new ConversionError(400, 'Provide a filename.')
      const input = { toolId: req.params.tool, filename: safeName(req.query.filename), bytes: req.body }
      const result = await runConversion(input, { config, fetchProvider, signal: controller.signal })
      res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Output-Filename': encodeURIComponent(result.filename), 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(result.filename)}` }).type(result.mime).send(result.bytes)
    } catch (error) {
      if (!res.destroyed) res.status(error instanceof ConversionError ? error.status : 502).json({ error: error instanceof ConversionError ? error.message : 'Unable to complete this conversion.' })
    }
  })
  router.use((error, _req, res, _next) => res.status(error.type === 'entity.too.large' ? 413 : 400).json({ error: error.type === 'entity.too.large' ? 'Conversion files must be 30 MB or smaller.' : 'Invalid file upload.' }))
  return router
}
