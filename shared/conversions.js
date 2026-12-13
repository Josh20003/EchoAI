export const MAX_CONVERSION_BYTES = 30 * 1024 * 1024
const directTools = [
  { id: 'word-to-pdf', label: 'Word to PDF', description: 'Convert Word documents into a PDF.', input: ['DOC', 'DOCX'], output: 'PDF', icon: 'file', apiTool: 'officepdf' },
  { id: 'excel-to-pdf', label: 'Excel to PDF', description: 'Turn spreadsheets into a PDF.', input: ['XLS', 'XLSX'], output: 'PDF', icon: 'grid', apiTool: 'officepdf' },
  { id: 'powerpoint-to-pdf', label: 'PowerPoint to PDF', description: 'Export presentation slides as a PDF.', input: ['PPT', 'PPTX'], output: 'PDF', icon: 'layers', apiTool: 'officepdf' },
  { id: 'image-to-pdf', label: 'Image to PDF', description: 'Create a PDF from a JPG or PNG image.', input: ['JPG', 'JPEG', 'PNG'], output: 'PDF', icon: 'image', apiTool: 'imagepdf' },
  { id: 'pdf-to-jpg', label: 'PDF to JPG', description: 'Convert pages to JPG images. Multiple pages download as a ZIP.', input: ['PDF'], output: 'JPG', icon: 'image', apiTool: 'pdfjpg' },
  { id: 'pdf-to-word', label: 'PDF to Word', description: 'Extract editable text and images into a Word document.', input: ['PDF'], output: 'DOCX', icon: 'file', engine: 'local', resultNote: 'Extracted text is editable; complex layouts may differ. Scanned pages remain images, without OCR.' },
  { id: 'pdf-to-excel', label: 'PDF to Excel', description: 'Extract PDF tables or text rows into Excel worksheets.', input: ['PDF'], output: 'XLSX', icon: 'grid', engine: 'local', resultNote: 'Detected tables become cells; pages without tables use text rows. Formulas are not recovered. Scanned pages need OCR for editable cells.' },
  { id: 'pdf-to-powerpoint', label: 'PDF to PowerPoint', description: 'Preserve each PDF page as a slide image.', input: ['PDF'], output: 'PPTX', icon: 'layers', engine: 'local', resultNote: 'Each PDF page is a slide image. Text inside those images is not editable.' },
]
export const formatNames = { DOCX: 'Word', XLSX: 'Excel', PPTX: 'PowerPoint', JPG: 'JPG', PDF: 'PDF' }
const officeExports = directTools.filter(tool => tool.apiTool === 'officepdf')
const officeImports = directTools.filter(tool => tool.engine === 'local')
// Cross-Office tools use one remote export and one local conversion.
const officePairs = officeExports.flatMap(from => officeImports
  .filter(to => !from.input.includes(to.output))
  .map(to => ({
    id: from.id.replace(/pdf$/, to.id.slice('pdf-to-'.length)),
    label: formatNames[from.input.at(-1)] + ' to ' + formatNames[to.output],
    input: from.input, output: to.output, icon: to.icon, engine: 'via-pdf',
    exportId: from.id, importId: to.id,
    description: 'Export with iLovePDF and convert the temporary PDF on the EchoAI server.',
    resultNote: 'Converted through a temporary PDF. ' + to.resultNote,
  })))
export const CONVERSION_TOOLS = [...directTools, ...officePairs]
export const fileExtension = name => String(name || '').split('.').pop().toUpperCase()
export const conversionTool = id => CONVERSION_TOOLS.find(tool => tool.id === id)
export const toolsForFile = name => CONVERSION_TOOLS.filter(tool => tool.input.includes(fileExtension(name)))

// Only accept a conversational reply when a file or conversion is pending.
// Acknowledgment alone never sends a document to a conversion provider.
const aliases = {
  DOCX: ['word', 'doc', 'docx', 'word document', 'ms word', 'microsoft word'],
  XLSX: ['excel', 'xls', 'xlsx', 'spreadsheet', 'excel spreadsheet', 'ms excel', 'microsoft excel'],
  PPTX: ['powerpoint', 'power point', 'ppt', 'pptx', 'slides', 'presentation', 'powerpoint presentation', 'microsoft powerpoint'],
  JPG: ['jpg', 'jpeg', 'image', 'images', 'picture', 'pictures', 'photo', 'photos'],
  PDF: ['pdf'],
}
const outputByAlias = new Map(Object.entries(aliases).flatMap(([output, names]) => names.map(name => [name, output])))
const formatPattern = [...outputByAlias.keys()].sort((a, b) => b.length - a.length).join('|')
const targetPattern = new RegExp(String.raw`\b(?:to|into|as|in)\s+(?:an?\s+)?\.?(${formatPattern})\b`, 'i')
const replyPattern = new RegExp(String.raw`^(?:(?:to|into|as|in)\s+)?(?:an?\s+)?\.?(${formatPattern})(?:\s+(?:format|file))?$`, 'i')

export function replyFormat(query) {
  const reply = query
    .replace(/^(?:ok(?:ay)?|yes|yeah|yep|sure|alright|please|actually)\b[\s,.!]+/i, '')
    .replace(/^(?:make it|let['\u2019]s (?:do|go with)|go with|i(?:'d like| want| prefer))\s+/i, '')
    .replace(/[.!]+$/, '')
    .replace(/(?:,?\s+(?:instead|then|please|too))+$/i, '')
    .trim()
  return replyPattern.exec(reply)?.[1]
}

// A constrained action recognizer: requests become real conversion controls,
// never an LLM's unverified claim that it has produced a file.
export function conversionIntent(text, files = [], history = [], attachments = []) {
  const query = String(text).trim().replace(/\s+/g, ' ')
  if (/\b(?:do not|don['\u2019]t|never|stop|cancel)\s+(?:please\s+)?(?:convert|converting|change|export|turn|save|upload)\b/i.test(query)) return null
  const pending = history.at(-1)?.conversionRequest
  const named = files.filter(file => query.toLowerCase().includes(file.name.toLowerCase()) || (file.name.replace(/\.[^.]+$/, '').length >= 5 && query.toLowerCase().includes(file.name.replace(/\.[^.]+$/, '').toLowerCase())))
  const requested = targetPattern.exec(query)?.[1]
  const explicit = /\b(convert|conversion|export)\b/i.test(query) || (requested && /\b(turn|change|save|make)\b/i.test(query)) || /\b(pdf|word|docx?|excel|xlsx?|power\s?point|pptx?|jpe?g|png)\s+to\s+\w+/i.test(query)
  const shortTarget = pending || attachments.length ? replyFormat(query) : undefined
  if (!explicit && !shortTarget && !(pending && (named.length || (!query && attachments.length) || /\b(first|second)\s+(?:one|file)\b/i.test(query)))) return null
  const target = requested || shortTarget
  const output = target ? outputByAlias.get(target.toLowerCase()) : pending?.output
  const lastResult = [...history].reverse().find(message => message.fileIds?.length || message.convertedFiles?.length)
  const previous = lastResult?.fileIds?.length ? lastResult.fileIds : lastResult?.convertedFiles?.map(file => file.id) || []
  let sources = attachments.length ? attachments : named.length ? named : pending?.sourceIds?.length ? files.filter(file => pending.sourceIds.includes(file.id)) : /\b(it|this|that|these|them)\b/i.test(query) ? files.filter(file => previous.includes(file.id)) : []
  const ordinal = /\b(first|second)\s+(?:one|file)\b/i.exec(query)?.[1]?.toLowerCase()
  if (ordinal && sources.length > 1) sources = sources[ordinal === 'second' ? 1 : 0] ? [sources[ordinal === 'second' ? 1 : 0]] : []
  const source = sources.length === 1 ? sources[0] : null
  const tool = source ? CONVERSION_TOOLS.find(tool => tool.input.includes(fileExtension(source.name)) && tool.output === output) : CONVERSION_TOOLS.find(tool => tool.output === output && (tool.id.startsWith('word') && /\b(word|docx?)\b/i.test(query) || tool.id.startsWith('excel') && /\b(excel|xlsx?)\b/i.test(query) || tool.id.startsWith('powerpoint') && /\b(powerpoint|pptx?|slides?)\b/i.test(query) || tool.id.startsWith('image') && /\b(jpe?g|png|images?|photos?)\b/i.test(query) || tool.id === 'pdf-to-jpg')) || conversionTool(pending?.toolId)
  return { output, needsTarget: !output, toolId: tool?.id, sourceIds: sources.map(source => source.id), unsupported: Boolean(output && !CONVERSION_TOOLS.some(tool => tool.output === output)), mismatch: Boolean(source && !tool && output) }
}
