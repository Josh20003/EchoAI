import { unzipSync, strFromU8 } from 'fflate'

// Read the visible document parts only. Ignore embedded objects, macros and links.
export function officeText(bytes) {
  let remaining = 4 * 1024 ** 2
  let count = 0
  const parts = unzipSync(bytes, { filter: part => {
    if (!/^(word\/document|ppt\/slides\/slide\d+|xl\/sharedStrings|xl\/worksheets\/sheet\d+)\.xml$/.test(part.name)) return false
    if (++count > 256 || !part.originalSize || part.originalSize > remaining) return false
    remaining -= part.originalSize
    return true
  } })
  const text = []
  let length = 0
  for (const data of Object.values(parts)) {
    // Extract text nodes, never render or resolve external XML content.
    const nodes = strFromU8(data).matchAll(/<(?:w:t|a:t|t|v)(?:\s[^>]*)?>([^<]+)</g)
    for (const [, value] of nodes) {
      text.push(value)
      length += value.length + 1
      if (length >= 100000) break
    }
    if (length >= 100000) break
  }
  return text.join(' ').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'").replaceAll('&amp;', '&').slice(0, 100000)
}
