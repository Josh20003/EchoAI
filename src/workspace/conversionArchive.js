import { strFromU8, unzipSync } from 'fflate'

// Only read the parts produced by EchoAI's converters. Never follow an external
// relationship, insert markup into the page, or run spreadsheet formulas.
const entries = {
  DOCX: /^word\/(document\.xml|_rels\/document\.xml\.rels|media\/[^/]+\.(png|jpe?g))$/i,
  XLSX: /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/,
  PPTX: /^ppt\/(slides\/(slide\d+\.xml|_rels\/slide\d+\.xml\.rels)|media\/[^/]+\.(png|jpe?g))$/i,
  ZIP: /\.(png|jpe?g)$/i,
}
const nodes = (element, name) => Array.from(element.getElementsByTagNameNS('*', name))
const text = element => nodes(element, 't').map(run => run.textContent).join('')

function xml(bytes) {
  const source = strFromU8(bytes)
  if (/<!DOCTYPE/i.test(source)) throw new Error('Unexpected document type')
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Invalid document')
  return doc
}

function documentPages(parts, path) {
  const root = path.split('/')[0]
  const rels = parts[path.replace(/([^/]+)$/, '_rels/$1.rels')]
  const media = new Map()
  for (const rel of rels ? nodes(xml(rels), 'Relationship') : []) {
    const target = rel.getAttribute('Target')?.match(/^(?:\.\.\/)?(media\/[^/]+)$/)
    if (target && rel.getAttribute('TargetMode') !== 'External') media.set(rel.getAttribute('Id'), root + '/' + target[1])
  }
  const pages = []
  let blocks = []
  const doc = xml(parts[path])
  // Each generated slide has one picture of the source page, outside any text run.
  for (const paragraph of root === 'ppt' ? [doc] : nodes(doc, 'p')) {
    const line = text(paragraph)
    if (line) blocks.push(line)
    for (const pic of nodes(paragraph, 'blip')) {
      const name = media.get(pic.getAttribute('r:embed'))
      if (name) blocks.push({ image: name })
    }
    if (blocks.length && nodes(paragraph, 'sectPr').length) {
      pages.push({ blocks })
      blocks = []
    }
  }
  if (blocks.length) pages.push({ blocks })
  return pages
}

function spreadsheet(bytes, strings) {
  const rows = nodes(xml(bytes), 'row')
  let limited = rows.length > 200
  const values = rows.slice(0, 200).map(row => {
    const cells = []
    for (const cell of nodes(row, 'c')) {
      const ref = cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
      const column = ref ? [...ref].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : cells.length
      if (column >= 30) { limited = true; continue }
      const value = nodes(cell, 'v')[0]?.textContent ?? text(cell)
      cells[column] = cell.getAttribute('t') === 's' ? strings[value] : value
    }
    return Array.from(cells)
  })
  return { rows: values, limited }
}

export function conversionArchive(data, type) {
  // Index images without inflating every slide or page into memory.
  const pictures = []
  let remaining = 8 * 1024 ** 2, count = 0
  const parts = unzipSync(data, { filter(part) {
    if (!entries[type].test(part.name)) return false
    if (++count > 1024) throw new Error('Too many parts')
    if (/\.(png|jpe?g)$/i.test(part.name)) {
      pictures.push(part.name)
      return false
    }
    remaining -= part.originalSize
    if (remaining < 0) throw new Error('Document too large')
    return true
  } })
  const byNumber = (a, b) => a.localeCompare(b, 'en', { numeric: true })
  const names = Object.keys(parts).sort(byNumber)
  let pages, unit
  if (type === 'XLSX') {
    unit = 'Sheet'
    const shared = parts['xl/sharedStrings.xml']
    const strings = shared ? nodes(xml(shared), 'si').map(text) : []
    pages = names.filter(name => name.startsWith('xl/worksheets/')).map(name => spreadsheet(parts[name], strings))
  } else if (type === 'DOCX') {
    unit = 'Page'
    pages = documentPages(parts, 'word/document.xml')
  } else if (type === 'PPTX') {
    unit = 'Slide'
    pages = names.filter(name => name.startsWith('ppt/slides/slide')).map(name => documentPages(parts, name)[0])
  } else {
    unit = 'Image'
    pages = pictures.sort(byNumber).map(image => ({ blocks: [{ image }] }))
  }
  if (!pages.length) throw new Error('No viewable content')
  return { unit, count: pages.length, page(index) {
    const page = pages[index]
    if (!page) throw new Error('Missing page')
    if (page.rows) return page
    const images = new Set(page.blocks.map(block => block.image).filter(Boolean))
    if (!images.size) return page
    let budget = 24 * 1024 ** 2
    const bytes = unzipSync(data, { filter(part) {
      if (!images.has(part.name)) return false
      budget -= part.originalSize
      if (budget < 0) throw new Error('Images too large')
      return true
    } })
    const blocks = page.blocks.map(block => {
      if (typeof block === 'string') return block
      if (!bytes[block.image]) throw new Error('Missing image')
      return new Blob([bytes[block.image]], { type: /\.png$/i.test(block.image) ? 'image/png' : 'image/jpeg' })
    })
    return { blocks }
  } }
}
