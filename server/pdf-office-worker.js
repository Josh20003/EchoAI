import { PDFParse } from 'pdf-parse'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const MAX_PAGES = 60
const MAX_OUTPUT = 75 * 1024 * 1024
const MAX_TEXT = 2_000_000
const fail = (status, message) => { throw Object.assign(new Error(message), { status }) }
const clean = value => String(value || '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
const pdfRoot = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')))
const factoryPath = folder => join(pdfRoot, folder).replaceAll('\\', '/') + '/'

async function screenshot(parser, page) {
  const scale = Math.min(2, 1600 / Math.max(page.width, page.height))
  const result = await parser.getScreenshot({ partial: [page.pageNumber], scale, imageDataUrl: false, imageBuffer: true })
  const image = result.pages[0]
  if (!image?.data?.length) fail(422, `PDF page ${page.pageNumber} could not be rendered.`)
  return image
}

async function word(parser, pages, texts, title) {
  const { Document, Packer, Paragraph, TextRun, ImageRun, SectionType } = await import('docx')
  const sections = []
  for (const page of pages) {
    const text = texts.get(page.pageNumber) || ''
    const pageWidth = Math.max(288, Math.min(1584, page.width)), pageHeight = Math.max(288, Math.min(1584, page.height))
    const maxWidth = (pageWidth - 72) * 4 / 3, maxHeight = (pageHeight - 72) * 4 / 3
    const children = []
    if (text.trim()) {
      for (const line of text.split('\n')) children.push(new Paragraph({ children: [new TextRun({ text: line, size: 22 })], spacing: { after: 45 } }))
      // Keep embedded photos as images; PDF drawing/layout reconstruction is approximate.
      const images = await parser.getImage({ partial: [page.pageNumber], imageThreshold: 0, imageDataUrl: false, imageBuffer: true })
      if ((images.pages[0]?.images.length || 0) > 100) fail(413, 'This PDF page contains too many images. Split it into a smaller document first.')
      for (const image of images.pages[0]?.images || []) {
        if (!image.data?.length) continue
        const factor = Math.min(1, maxWidth / image.width, maxHeight / image.height)
        children.push(new Paragraph({ children: [new ImageRun({ data: image.data, type: 'png', transformation: { width: Math.round(image.width * factor), height: Math.round(image.height * factor) } })] }))
      }
    } else {
      // Image-only pages remain readable instead of becoming empty Word pages.
      const image = await screenshot(parser, page)
      const factor = Math.min(maxWidth / image.width, maxHeight / image.height)
      children.push(new Paragraph({ children: [new ImageRun({ data: image.data, type: 'png', transformation: { width: Math.round(image.width * factor), height: Math.round(image.height * factor) } })] }))
    }
    sections.push({ properties: { type: SectionType.NEXT_PAGE, page: { size: { width: Math.round(pageWidth * 20), height: Math.round(pageHeight * 20) }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } }, children })
  }
  return Packer.toBuffer(new Document({ creator: 'EchoAI', title, sections }))
}

async function excel(parser, pages, texts) {
  const { default: writeExcelFile } = await import('write-excel-file/node')
  if (![...texts.values()].some(text => text.trim())) fail(422, 'This PDF has no extractable text. Scanned PDFs need OCR before they can become editable Excel cells.')
  const sheets = []
  let cells = 0
  const cell = value => {
    const text = clean(value)
    if (++cells > 100_000 || text.length > 32767) fail(413, 'This PDF contains too much spreadsheet data. Split it into smaller PDFs first.')
    // Leading-zero identifiers and formula-like strings remain literal text.
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text) && text.replace(/[-.]/g, '').length <= 15) return { value: Number(text), type: Number }
    return { value: text, type: String, wrap: true }
  }
  for (const page of pages) {
    const result = await parser.getTable({ partial: [page.pageNumber] })
    const tables = result.pages[0]?.tables.filter(table => table.length && table.some(row => row.some(value => String(value).trim()))) || []
    let rows
    if (tables.length) rows = tables.flatMap((table, index) => [...(index ? [[]] : []), ...table])
    else rows = (texts.get(page.pageNumber) || '').split('\n').filter(line => line.trim()).map(line => line.split(/\t| {2,}/))
    if (!rows.length) rows = [['No extractable text on this page. OCR is required for editable cells.']]
    const columns = Math.max(...rows.map(row => row.length))
    if (columns > 256) fail(413, 'This PDF page has too many columns. Split it into a smaller table first.')
    sheets.push({ sheet: `Page ${page.pageNumber}`, data: rows.map(row => row.map(cell)), columns: Array.from({ length: columns }, () => ({ width: columns === 1 ? 100 : 24 })) })
  }
  return writeExcelFile(sheets).toBuffer()
}

async function powerpoint(parser, pages, texts, title) {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const presentation = new PptxGenJS()
  const first = pages[0], longest = Math.max(first.width, first.height)
  const width = first.width / longest * 10, height = first.height / longest * 10
  presentation.defineLayout({ name: 'PDF_PAGE', width, height }); presentation.layout = 'PDF_PAGE'
  presentation.author = 'EchoAI'; presentation.title = title; presentation.subject = 'PDF pages preserved as slide images'
  for (const page of pages) {
    const image = await screenshot(parser, page)
    const factor = Math.min(width / image.width, height / image.height)
    const w = image.width * factor, h = image.height * factor
    const slide = presentation.addSlide()
    slide.background = { color: 'FFFFFF' }
    slide.addImage({ data: `image/png;base64,${Buffer.from(image.data).toString('base64')}`, x: (width - w) / 2, y: (height - h) / 2, w, h, altText: `PDF page ${page.pageNumber}` })
    slide.addNotes(texts.get(page.pageNumber) || `PDF page ${page.pageNumber}; preserved as an image.`)
  }
  return presentation.write({ outputType: 'nodebuffer', compression: true })
}

const formats = {
  'pdf-to-word': { extension: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', convert: word },
  'pdf-to-excel': { extension: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', convert: excel },
  'pdf-to-powerpoint': { extension: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', convert: powerpoint },
}
async function convertPDF(workerData) {
 let parser
 try {
  if (workerData.toolId === 'extract-office') {
    const { officeText } = await import('../shared/office-text.js')
    return { ok: true, pages: null, bytes: Buffer.from(officeText(workerData.bytes)) }
  }
  const format = formats[workerData.toolId]
  if (!format && workerData.toolId !== 'extract-text') fail(400, 'Choose a supported PDF conversion.')
  parser = new PDFParse({ data: workerData.bytes, verbosity: 0, isEvalSupported: false, useSystemFonts: false, maxImageSize: 16_000_000, canvasMaxAreaInBytes: 16_000_000, standardFontDataUrl: factoryPath('standard_fonts'), cMapUrl: factoryPath('cmaps'), wasmUrl: factoryPath('wasm') })
  const info = await parser.getInfo()
  if (!info.total || info.total > MAX_PAGES) fail(413, `Local PDF conversions support up to ${MAX_PAGES} pages. Split a larger PDF first.`)
  const details = await parser.getInfo({ parsePageInfo: true })
  const pages = details.pages
  if (pages.some(page => !Number.isFinite(page.width) || !Number.isFinite(page.height) || Math.min(page.width, page.height) < 10 || Math.max(page.width / page.height, page.height / page.width) > 20)) fail(422, 'This PDF has unsupported page dimensions.')
  const result = await parser.getText({ pageJoiner: '', lineEnforce: true })
  if (result.text.length > MAX_TEXT) fail(413, 'This PDF contains too much text. Split it into smaller PDFs first.')
  if (workerData.toolId === 'extract-text') return { ok: true, pages: info.total, bytes: Buffer.from(clean(result.text).slice(0, 100000)) }
  const texts = new Map(result.pages.map(page => [page.num, clean(page.text)]))
  const bytes = Uint8Array.from(await format.convert(parser, pages, texts, workerData.filename))
  if (!bytes.length || bytes.length > MAX_OUTPUT) fail(413, 'The converted download is too large. Try a smaller PDF.')
  return { ok: true, bytes, mime: format.mime, filename: `${workerData.filename.replace(/\.[^.]+$/, '')}.${format.extension}` }
} catch (error) {
  const message = error.status ? error.message : /password/i.test(error.name || '') ? 'This PDF is password protected. Unlock it before converting.' : 'This PDF could not be read or converted. Check that it opens correctly and try another file.'
  return { ok: false, status: error.status || 422, message }
} finally {
  await parser?.destroy().catch(() => {})
 }
}
process.once('message', async input => {
  const result = await convertPDF(input)
  if (process.connected) process.send(result, () => { if (process.connected) process.disconnect() })
})
