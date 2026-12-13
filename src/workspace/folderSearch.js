const tokenize = value => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
const ignored = new Set('a an the i me my you can could please help find search looking for look get show give provide locate send open list have where from about that it remember inside includes contains containing mentions named called file files document documents with this in on of and is was to pc computer explorer local folder saved downloaded'.split(' '))
const searchable = /\.(txt|md|csv|docx|pptx|xlsx|pdf)$/i
const extension = name => name.split('.').pop().toUpperCase()
export const fromPC = text => /\b(?:file explorer|my pc|this pc|computer|local folder|connected folder)\b/i.test(text)
export const asksForFile = text => fromPC(text) || /\b(find|search|looking for|locate|retrieve|where is|show my|give me|open my)\b/i.test(text)

async function readText(file) {
  if (/\.(txt|md|csv)$/i.test(file.name)) return file.slice(0, 150000).text()
  if (file.size > 12 * 1024 ** 2) return ''
  if (/\.pdf$/i.test(file.name)) {
    const [pdf, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
    pdf.GlobalWorkerOptions.workerSrc = worker.default
    const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, useSystemFonts: false, maxImageSize: 0 })
    try {
      const doc = await task.promise
      let text = ''
      for (let i = 1; i <= Math.min(doc.numPages, 30) && text.length < 100000; i++) {
        const page = await doc.getPage(i)
        text += ' ' + (await page.getTextContent()).items.map(item => item.str).join(' ')
        page.cleanup()
      }
      return text
    } finally { await task.destroy() }
  }
  const { officeText } = await import('../../shared/office-text.js')
  return officeText(new Uint8Array(await file.arrayBuffer()))
}

export function selectFolder(files) {
  const items = Array.from(files).filter(file => !file.webkitRelativePath.split('/').some(part => part.startsWith('.') || part === 'node_modules'))
  return { id: crypto.randomUUID(), name: items[0]?.webkitRelativePath.split('/')[0] || 'Folder', items, text: new Map() }
}

export async function searchFolder(folder, query, signal) {
  const words = [...new Set(tokenize(query).filter(word => !ignored.has(word)))]
  const ext = words.find(word => /^(pdfs?|docx|xlsx|pptx|txt|csv|png|jpg|jpeg)$/.test(word))
  const terms = words.filter(word => word !== ext)
  const rank = value => terms.reduce((n, word) => n + (value.includes(word) ? 1 : 0), 0)
  const results = []
  const candidates = []
  folder.items.forEach((file, index) => {
    if (ext && extension(file.name) !== ext.replace(/s$/, '').toUpperCase()) return
    const score = rank(file.name.toLowerCase())
    if (!terms.length || score) results.push({ index, score: 2 * score, time: file.lastModified })
    if (terms.length && searchable.test(file.name)) candidates.push(index)
  })
  let partial = false
  if (terms.length && !results.some(item => item.score === 2 * terms.length)) {
    partial = candidates.length > 80
    for (const index of candidates.slice(0, 80)) {
      signal.throwIfAborted()
      if (!folder.text.has(index)) {
        try {
          const content = await readText(folder.items[index])
          signal.throwIfAborted()
          folder.text.set(index, content.slice(0, 100000).toLowerCase())
        } catch { signal.throwIfAborted(); partial = true; continue }
      }
      if (!folder.text.get(index).trim()) partial = true
      const score = rank(folder.text.get(index))
      if (!score) continue
      const match = results.find(item => item.index === index)
      if (match) match.score += score
      else results.push({ index, score, time: folder.items[index].lastModified })
    }
  }
  return { indexes: results.sort((a,b) => b.score - a.score || b.time - a.time).slice(0, 5).map(item => item.index), partial }
}
