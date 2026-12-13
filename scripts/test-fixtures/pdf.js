import { deflateSync } from 'node:zlib'

// Locally authored test PDFs with visible table geometry or an image-only page.
export function makePDF({ count = 2, imageOnly = false } = {}) {
  const pageIds = Array.from({ length: count }, (_, index) => 4 + index * 2)
  const imageId = 4 + count * 2
  const objects = [Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'), Buffer.from(`<< /Type /Pages /Count ${count} /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] >>`), Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')]
  const text = (x, y, value) => `BT /F1 12 Tf 1 0 0 1 ${x} ${y} Tm (${value.replace(/[()\\]/g, '\\$&')}) Tj ET`
  for (const [index, id] of pageIds.entries()) {
    const content = imageOnly ? 'q 300 0 0 300 40 200 cm /Im1 Do Q' : [
      text(40, 780, `EchoAI conversion page ${index + 1}`),
      '0.5 w 40 670 310 90 re S 200 670 m 200 760 l S 40 730 m 350 730 l S 40 700 m 350 700 l S',
      text(50, 740, 'Item'), text(210, 740, 'Amount'), text(50, 710, 'Design'), text(210, 710, '1200'), text(50, 680, '=1+1'), text(210, 680, '00123'),
    ].join('\n')
    objects.push(Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 820] /Resources << /Font << /F1 3 0 R >> ${imageOnly ? `/XObject << /Im1 ${imageId} 0 R >>` : ''} >> /Contents ${id + 1} 0 R >>`))
    objects.push(Buffer.from(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`))
  }
  if (imageOnly) {
    const pixels = Buffer.alloc(40 * 40 * 3)
    for (let i = 0; i < pixels.length; i += 3) { pixels[i] = 80; pixels[i + 1] = 100; pixels[i + 2] = 200 }
    const compressed = deflateSync(pixels)
    objects.push(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 40 /Height 40 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`), compressed, Buffer.from('\nendstream')]))
  }
  const parts = [Buffer.from('%PDF-1.4\n')], offsets = [0]
  let length = parts[0].length
  objects.forEach((object, index) => { offsets.push(length); const part = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from('\nendobj\n')]); parts.push(part); length += part.length })
  parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF`))
  return Buffer.concat(parts)
}
