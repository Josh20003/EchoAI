export const STORAGE_KEY = 'echoai.workspace.v1'
export const categories = [
  { id: 'academic', name: 'Academic', icon: 'academic', color: '#bd85ff' },
  { id: 'programming', name: 'Programming', icon: 'code', color: '#bc7cf5' },
  { id: 'financial', name: 'Financial', icon: 'database', color: '#55d9a7' },
  { id: 'personal', name: 'Personal', icon: 'user', color: '#e486f5' },
  { id: 'projects', name: 'Projects', icon: 'folder', color: '#54c9f0' },
  { id: 'work', name: 'Work', icon: 'briefcase', color: '#bd6bfa' },
  { id: 'business', name: 'Business', icon: 'chart', color: '#f2c360' },
  { id: 'others', name: 'Others', icon: 'more', color: '#a8a4c3' },
]

export const defaultPreferences = {
  name: '', email: '', avatar: '', accent: 'blue', reduceMotion: false,
  defaultCategory: 'others', autoOrganize: true, responseLength: 'balanced', chatMode: 'files', rememberChats: true, trackActivity: true,
}

export function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
export function formatDate(value, options = {}) { return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...options }) }
export function fileFamily(type) {
  if (['PNG', 'JPG', 'JPEG', 'WEBP', 'SVG', 'GIF'].includes(type)) return 'Images'
  if (['TXT', 'MD', 'CSV'].includes(type)) return 'TXT'
  return ['PDF', 'DOCX', 'XLSX', 'PPTX'].includes(type) ? type : 'Other'
}
export function sortFiles(files, sort, byActivity = false) {
  const date = file => new Date(byActivity ? file.accessedAt || file.uploadedAt : file.uploadedAt)
  return [...files].sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'largest' ? b.size - a.size : sort === 'oldest' ? date(a) - date(b) : date(b) - date(a))
}
export function recentGroup(file, now = new Date()) {
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0)
  const diff = (midnight - new Date(file.accessedAt || file.uploadedAt)) / 86_400_000
  return diff < 0 ? 'Today' : diff < 1 ? 'Yesterday' : diff < 7 ? 'This Week' : 'Earlier'
}

export function searchFiles(query, files) {
  const q = query.toLowerCase()
  const type = q.match(/\b(pdf|docx|xlsx|pptx|txt|csv)s?\b/)?.[1]?.toUpperCase()
  let pool = files.filter(file => !type || file.type === type)
  if (/yesterday/.test(q)) pool = pool.filter(file => recentGroup({ ...file, accessedAt: null }) === 'Yesterday')
  if (/today/.test(q)) pool = pool.filter(file => recentGroup({ ...file, accessedAt: null }) === 'Today')
  if (/three months/.test(q)) pool = pool.filter(file => {
    const age = (Date.now() - new Date(file.uploadedAt)) / 86_400_000
    return age >= 60 && age <= 120
  })
  const words = q.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['the', 'find', 'file', 'files', 'uploaded', 'about', 'three', 'months', 'ago', 'show', 'all', 'can', 'you', 'please', 'documents', 'document', 'yesterday', 'today', 'pdf', 'pdfs', 'related', 'containing', 'search', 'where', 'saved', 'for', 'with', 'and'].includes(w))
  return pool.map(file => ({ file, score: words.reduce((sum, word) => sum + (`${file.name} ${file.description} ${file.tags.join(' ')} ${file.text || ''}`.toLowerCase().includes(word) ? 1 : 0), 0) }))
    .filter(item => !words.length || item.score > 0).sort((a, b) => b.score - a.score).slice(0, 4).map(item => item.file)
}
