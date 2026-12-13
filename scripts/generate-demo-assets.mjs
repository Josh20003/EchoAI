import { mkdirSync, writeFileSync } from 'node:fs'
import { createDemoFiles, documentSections } from './test-fixtures/library.js'

const directory = new URL('./test-fixtures/data/', import.meta.url)
mkdirSync(directory, { recursive: true })
const xml = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const relationships = body => `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`
const rel = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`
const types = overrides => `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.map(([path, type]) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join('')}</Types>`

// Small uncompressed ZIP writer for valid, locally authored OOXML demo fixtures.
function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)) }
  return (crc ^ 0xffffffff) >>> 0
}
function zip(entries) {
  const localParts = [], centralParts = []
  let offset = 0
  for (const [path, value] of Object.entries(entries)) {
    const name = Buffer.from(path), data = Buffer.from(value), checksum = crc32(data)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt32LE(checksum, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26)
    localParts.push(header, name, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt32LE(checksum, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42)
    centralParts.push(central, name); offset += header.length + name.length + data.length
  }
  const central = Buffer.concat(centralParts), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(entries).length, 8); end.writeUInt16LE(Object.keys(entries).length, 10); end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...localParts, central, end])
}
function pdf(file) {
  const safe = text => text.replace(/[^\x20-\x7e]/g, '-').replace(/[\\()]/g, '\\$&')
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R] /Count 3 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  for (let page = 1; page <= 3; page++) {
    const lines = [file.name, page === 1 ? 'System Development' : page === 2 ? 'Implementation Plan' : 'Milestones and Next Steps', '', 'EchoAI - Sample document', '', file.description, '', ...documentSections.flatMap((section, i) => [`${i + 1}. ${section.title}`, section.text, ''])]
      .flatMap(line => safe(line).match(/.{1,80}(?:\s|$)|.{1,80}/g) || [''])
    const stream = `BT /F1 12 Tf 50 780 Td 17 TL ${lines.map((line, i) => `${i ? 'T* ' : ''}(${line.trim()}) Tj`).join('\n')} ET`
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`)
    objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`)
  }
  let output = '%PDF-1.4\n', offsets = [0]
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(output)); output += `${index + 1} 0 obj\n${object}\nendobj\n` })
  const start = Buffer.byteLength(output)
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(value => String(value).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
  return Buffer.from(output)
}
function docx(file) {
  return zip({ '[Content_Types].xml': types([['word/document.xml', 'wordprocessingml.document.main']]), '_rels/.rels': relationships(rel('rId1', 'officeDocument', 'word/document.xml')), 'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${file.text.split('\n').map(line => `<w:p><w:r><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>` })
}
function xlsx() {
  const rows = [['Category', 'Estimated Cost', 'Actual Cost'], ['Design', '1200', '1100'], ['Development', '4000', '3800'], ['Testing', '800', '750']]
  return zip({ '[Content_Types].xml': types([['xl/workbook.xml', 'spreadsheetml.sheet.main'], ['xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet']]), '_rels/.rels': relationships(rel('rId1', 'officeDocument', 'xl/workbook.xml')), 'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Financial Report" sheetId="1" r:id="rId1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': relationships(rel('rId1', 'worksheet', 'worksheets/sheet1.xml')), 'xl/worksheets/sheet1.xml': `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((row, index) => `<row r="${index + 1}">${row.map((value, column) => `<c r="${String.fromCharCode(65 + column)}${index + 1}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>` })
}
function pptx(file) {
  const group = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
  const ns = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  return zip({ '[Content_Types].xml': types([['ppt/presentation.xml', 'presentationml.presentation.main'], ['ppt/slides/slide1.xml', 'presentationml.slide'], ['ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster'], ['ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout']]), '_rels/.rels': relationships(rel('rId1', 'officeDocument', 'ppt/presentation.xml')), 'ppt/presentation.xml': `<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`, 'ppt/_rels/presentation.xml.rels': relationships(rel('rId1', 'slideMaster', 'slideMasters/slideMaster1.xml') + rel('rId2', 'slide', 'slides/slide1.xml')), 'ppt/slides/slide1.xml': `<p:sld ${ns}><p:cSld><p:spTree>${group}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="700000" y="1200000"/><a:ext cx="7600000" cy="4400000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${[file.name, 'EchoAI - Sample presentation', file.description].map(text => `<a:p><a:r><a:rPr lang="en-US" sz="2400"/><a:t>${xml(text)}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`, 'ppt/slides/_rels/slide1.xml.rels': relationships(rel('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml')), 'ppt/slideMasters/slideMaster1.xml': `<p:sldMaster ${ns}><p:cSld><p:spTree>${group}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`, 'ppt/slideMasters/_rels/slideMaster1.xml.rels': relationships(rel('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml')), 'ppt/slideLayouts/slideLayout1.xml': `<p:sldLayout ${ns} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${group}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`, 'ppt/slideLayouts/_rels/slideLayout1.xml.rels': relationships(rel('rId1', 'slideMaster', '../slideMasters/slideMaster1.xml')) })
}

for (const file of createDemoFiles()) {
  let content = file.text
  if (file.type === 'PDF') content = pdf(file)
  if (file.type === 'DOCX') content = docx(file)
  if (file.type === 'XLSX') content = xlsx()
  if (file.type === 'PPTX') content = pptx(file)
  if (file.type === 'CSV') content = 'Category,Estimated Cost,Actual Cost\nDesign,1200,1100\nDevelopment,4000,3800\nTesting,800,750\n'
  if (file.type === 'SVG') content = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640" viewBox="0 0 960 640"><defs><linearGradient id="g"><stop stop-color="#9b48e5"/><stop offset="1" stop-color="#412a89"/></linearGradient></defs><rect width="960" height="640" rx="25" fill="#0c0e1b"/><rect x="20" y="20" width="185" height="600" rx="15" fill="#171326"/><text x="50" y="66" fill="#e4ccff" font-family="sans-serif" font-size="24">EchoAI</text><rect x="40" y="100" width="145" height="35" rx="8" fill="url(#g)"/><text x="68" y="123" fill="white" font-family="sans-serif" font-size="13">New Chat</text><circle cx="575" cy="170" r="40" fill="url(#g)"/><text x="415" y="265" fill="#f4edff" font-family="sans-serif" font-size="32">Welcome to EchoAI</text><text x="428" y="299" fill="#a59ab7" font-family="sans-serif" font-size="14">A quieter space for your ideas.</text><g fill="#24203b" stroke="#765a96"><rect x="275" y="350" width="180" height="130" rx="16"/><rect x="475" y="350" width="180" height="130" rx="16"/><rect x="675" y="350" width="180" height="130" rx="16"/></g><g fill="#dfc6f6" font-family="sans-serif" font-size="16"><text x="304" y="416">Find a File</text><text x="497" y="416">Search by Topic</text><text x="699" y="416">Explore My Files</text></g><rect x="275" y="530" width="580" height="65" rx="16" fill="#242238"/><text x="300" y="569" fill="#afa1c4" font-family="sans-serif" font-size="14">Ask EchoAI to find a file...</text></svg>'
  writeFileSync(new URL(file.asset.split('/').pop(), directory), content)
}
console.log('Generated 16 locally authored demonstration files in scripts/test-fixtures/data.')
