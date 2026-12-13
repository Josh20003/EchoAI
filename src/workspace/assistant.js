import { searchFiles } from './library.js'

const fileWords = /\b(files?|documents?|pdfs?|docx?|xlsx?|pptx?|images?|spreadsheets?|presentations?)\b/i
const recentWords = /\b(new|newest|latest|recent|recently|last|today|yesterday)\b/i
const addedWords = /\b(upload(?:ed)?|provid(?:e|ed)|add(?:ed)?|receiv(?:e|ed)|attach(?:ed)?|sent|send)\b/i

function hasType(file, query) {
  const type = file.type?.toUpperCase()
  if (/\bpdfs?\b/i.test(query)) return type === 'PDF'
  if (/\b(word|docx?)\b/i.test(query)) return ['DOC', 'DOCX'].includes(type)
  if (/\b(excel|xlsx?|spreadsheets?)\b/i.test(query)) return ['XLS', 'XLSX', 'CSV'].includes(type)
  if (/\b(powerpoint|pptx?|presentations?)\b/i.test(query)) return ['PPT', 'PPTX'].includes(type)
  if (/\b(images?|photos?|pictures?)\b/i.test(query)) return ['PNG', 'JPG', 'JPEG', 'WEBP', 'SVG', 'GIF'].includes(type)
  return true
}

function resultCards(matches) {
  return {
    fileIds: matches.filter(file => !file.convertedFrom).map(file => file.id),
    convertedFiles: matches.filter(file => file.convertedFrom),
  }
}

// Answer from actual workspace metadata when possible. Return null for general
// conversation so the configured AI can answer instead of running a file search.
export function workspaceReply(query, history, files, preferences, now = new Date()) {
  const previousIds = [...history].reverse().find(message => message.fileIds?.length || message.convertedFiles?.length)
  const ids = previousIds?.fileIds?.length ? previousIds.fileIds : previousIds?.convertedFiles?.map(file => file.id) || []
  const named = files.find(file => query.toLowerCase().includes(file.name.toLowerCase()))
  if (/summari[sz]e|main points|what.*say/i.test(query) && (named || ids.length || fileWords.test(query))) {
    const file = named || files.find(file => ids.includes(file.id)) || searchFiles(query.replace(/summari[sz]e|main points/gi, ''), files)[0]
    if (!file) return { message: 'Which file should I summarize? Tell me its filename or find it in My Files first.' }
    if (!file.text) return { message: `I can see ${file.name}, but its contents have not been extracted yet. I can open, download, or convert it; I cannot summarize its contents yet.`, ...resultCards([file]) }
    return { message: file.sample ? `Here’s a preview summary of ${file.name}:\n\n${file.description}\n\n${preferences.responseLength === 'concise' ? '' : file.text.split('\n').filter(Boolean).slice(2, preferences.responseLength === 'detailed' ? 10 : 6).join('\n')}` : `Here’s the available text from ${file.name}:\n\n${file.text.slice(0, preferences.responseLength === 'detailed' ? 4000 : 1600)}`, ...resultCards([file]) }
  }
  if (/open the (second|first)|open it/i.test(query) && ids.length) {
    const file = files.find(file => file.id === ids[/second/i.test(query) ? 1 : 0])
    return file ? { message: file.convertedFrom ? 'Here’s that converted file. You can download it below.' : 'Here’s that file. Select Open to view it.', ...resultCards([file]) } : { message: 'That result is no longer available in this workspace.' }
  }
  if (/^(hi|hello|hey)[!. ]*$/i.test(query)) return { message: `Hi ${preferences.name}! I can help with your files, conversions, or other questions.` }
  if (/what.*(day|date).*today|today.*(date|day)/i.test(query)) return { message: `Today is ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Singapore', dateStyle: 'full' }).format(now)}.` }

  const recent = recentWords.test(query)
  const added = addedWords.test(query)
  const topicSearch = /\b(about|containing|named|called|mentions?|contains?)\b/i.test(query)
  const inventory = !named && !topicSearch && fileWords.test(query) && (
    /\b(list|show|how many)\b/i.test(query) ||
    (/\b(what|which)\b/i.test(query) && (recent || added || /\b(have|my|your|workspace|library)\b/i.test(query))) ||
    (recent && /^(?:the\s+|my\s+)?(?:new|newest|latest|recent|last)\b/i.test(query))
  )
  if (inventory) {
    const onlyAdded = (recent || added) && !/\bsample\b/i.test(query)
    let pool = files.filter(file => hasType(file, query) && (!onlyAdded || !file.sample))
    if (/\bsample\b/i.test(query)) pool = pool.filter(file => file.sample)
    const day = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value))
    if (/\b(today|yesterday)\b/i.test(query)) {
      const target = new Date(now.getTime() - (/\byesterday\b/i.test(query) ? 86_400_000 : 0))
      pool = pool.filter(file => file.uploadedAt && day(file.uploadedAt) === day(target))
    }
    pool.sort((a, b) => (Date.parse(b.uploadedAt) || 0) - (Date.parse(a.uploadedAt) || 0))
    const label = /\bpdfs?\b/i.test(query) ? 'PDF' : 'file'
    if (!pool.length) return { message: `There are no ${onlyAdded ? 'added ' : ''}${label === 'PDF' ? 'PDF ' : ''}files${/\btoday\b/i.test(query) ? ' from today' : /\byesterday\b/i.test(query) ? ' from yesterday' : ''} in this workspace yet. Attach a file here or add it in My Files.` }
    const shown = pool.slice(0, 5)
    return { message: `You have ${pool.length} ${onlyAdded ? 'added ' : ''}${label}${pool.length === 1 ? '' : 's'} in this workspace.${pool.length > shown.length ? ` Here are the ${shown.length} newest.` : recent ? ' Here are the newest first.' : ''}\n\n${shown.map(file => `• ${file.name}${file.sample ? ' (sample)' : ''}`).join('\n')}`, ...resultCards(shown) }
  }

  const search = named || (fileWords.test(query) && /\b(find|search|look|looking|locate|retrieve|where|show)\b/i.test(query)) || /^(find|search|look for)\b/i.test(query)
  if (!search) return null
  const matches = named ? [named] : searchFiles(query, files)
  return matches.length ? { message: `I found ${matches.length === 1 ? 'a document' : `${matches.length} documents`} that match your search.`, ...resultCards(matches) } : { message: 'I couldn’t find a matching file in this workspace. Try a filename, file type, or a topic from the file. You can search readable text, PDF and Office documents.' }
}
