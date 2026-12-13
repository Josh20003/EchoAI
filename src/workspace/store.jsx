import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { categories as initialCategories, defaultPreferences, STORAGE_KEY } from './library'
import { request, upload } from '../services/account'
import { loadBlob } from './blobStore'

const WorkspaceContext = createContext(null)
const makeId = () => crypto.randomUUID()

function legacyUploads() {
  try {
    if (localStorage.getItem('echoai.imported')) return []
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return data?.files?.filter(file => !file.sample && file.id && file.name) || []
  } catch { return [] }
}

export function WorkspaceProvider({ children, user, initial }) {
  const [files, setFiles] = useState(initial?.files || [])
  const [categories, setCategories] = useState(initial?.categories || initialCategories)
  const [preferences, setPreferences] = useState(() => ({ ...defaultPreferences, ...initial?.preferences, name: user?.name || '', email: user?.email || '' }))
  const [conversations, setConversations] = useState(initial?.conversations || [])
  const [folder, setFolder] = useState(null)
  const [uploads, setUploads] = useState([])
  const [toast, setToast] = useState(null)
  const [modal, setModal] = useState(null)
  const [legacy, setLegacy] = useState(() => initial?.canImport ? legacyUploads() : [])
  const [savingError, setSavingError] = useState('')
  const running = useRef(new Map())
  const convertedMemory = useRef(new Map())
  const revision = useRef(initial?.revision || 0)
  const queue = useRef(Promise.resolve())
  const lastState = useRef({ categories, preferences, conversations })
  const notify = (message, kind = 'success') => setToast({ message, kind, id: makeId() })
  const flush = () => queue.current

  useEffect(() => {
    const prior = lastState.current
    if (!user || (prior.categories === categories && prior.preferences === preferences && prior.conversations === conversations)) return
    lastState.current = { categories, preferences, conversations }
    const remembered = preferences.rememberChats ? conversations.filter(c => c.mode !== 'live').map(c => ({ ...c, messages: c.messages.filter(m => !m.deviceOnly) })).filter(c => !c.deviceOnly || c.messages.length) : []
    queue.current = queue.current.catch(() => {}).then(async () => {
      const saved = await request('workspace', { user, method: 'PUT', data: { revision: revision.current, categories, preferences, conversations: remembered } })
      revision.current = saved.revision
      setSavingError('')
    })
    queue.current.catch(error => setSavingError(error.message))
  }, [user, categories, preferences, conversations])
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(null), 5200); return () => clearTimeout(timer) } }, [toast])
  useEffect(() => () => running.current.forEach(job => job.abort()), [])

  const changeFile = async (id, data) => {
    const { file } = await request('files/' + encodeURIComponent(id), { method: 'PATCH', user, data })
    setFiles(previous => previous.map(item => item.id === id ? file : item))
    return file
  }
  const favoriteFile = id => changeFile(id, { favorite: !files.find(file => file.id === id)?.favorite }).catch(error => notify(error.message, 'error'))
  const touchFile = id => {
    if (preferences.trackActivity && files.some(file => file.id === id)) changeFile(id, { opened: true }).catch(error => notify(error.message, 'error'))
  }
  const renameFile = async (id, name) => {
    const file = files.find(f => f.id === id)
    const stem = name.trim().replace(/[<>:"/\\|?*]/g, '')
    if (!stem || !file) throw new Error('Enter a valid filename.')
    const nextName = stem.toLowerCase().endsWith('.' + file.type.toLowerCase()) ? stem : stem + '.' + file.type.toLowerCase()
    if (files.some(f => f.id !== id && f.name.toLowerCase() === nextName.toLowerCase())) throw new Error('A file with that name already exists.')
    await changeFile(id, { name: nextName })
    notify('File renamed.'); setModal(null)
  }
  const deleteFile = async id => {
    await request('files/' + encodeURIComponent(id), { method: 'DELETE', user })
    setFiles(previous => previous.filter(f => f.id !== id))
    setModal(null); notify('File deleted.')
  }
  const getFileBlob = async file => {
    if (!file) throw new Error('Choose a file.')
    const local = convertedMemory.current.get(file.id)
    if (local) return local
    if (!user) throw new Error('This download has expired. Convert the original file again.')
    return request('files/' + encodeURIComponent(file.id), { user, binary: true })
  }
  const downloadFile = async file => {
    try {
      const blob = await getFileBlob(file)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a'); link.href = url; link.download = file.name; link.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
      touchFile(file.id)
    } catch (error) { notify(error.message, 'error') }
  }
  const createCategory = name => {
    const cleaned = name.trim()
    if (!cleaned || cleaned.length > 40) throw new Error('Use a category name between 1 and 40 characters.')
    if (categories.some(c => c.name.toLowerCase() === cleaned.toLowerCase())) throw new Error('That category already exists.')
    setCategories(previous => [...previous, { id: makeId(), name: cleaned, icon: 'folder', color: '#bd85ff' }]); setModal(null); notify('Category created.')
  }
  const updatePreferences = values => { setPreferences(previous => ({ ...previous, ...values })); notify('Preferences updated.') }
  const createConversation = (mode = preferences.chatMode) => {
    const conversation = { id: makeId(), title: 'New conversation', messages: [], mode }
    setConversations(previous => [conversation, ...previous]); return conversation.id
  }
  const updateConversation = (id, updater) => setConversations(previous => previous.map(c => c.id === id ? updater(c) : c))
  const toggleConversationPin = id => setConversations(previous => previous.map(conversation => conversation.id === id ? { ...conversation, pinned: !conversation.pinned } : conversation))
  const deleteConversation = id => { setConversations(previous => previous.filter(conversation => conversation.id !== id)); notify('Conversation deleted.') }
  const saveConversionResult = async (output, sourceName, { persist = true, provider = 'iLovePDF', note = '' } = {}) => {
    const temporary = () => {
      const id = makeId()
      convertedMemory.current.set(id, output)
      return { id, name: output.name, type: output.name.split('.').pop().toUpperCase(), size: output.size, convertedFrom: sourceName, conversionProvider: provider, conversionNote: note, temporary: true, sessionOnly: !persist, tags: [] }
    }
    if (!user || !persist) return temporary()
    try { return await upload(user, output, { from: sourceName, provider, note, category: preferences.defaultCategory }) }
    catch { return temporary() }
  }
  const saveConversionToLibrary = async file => {
    if (files.some(item => item.id === file.id)) return
    let name = file.name, count = 1
    while (files.some(item => item.name.toLowerCase() === name.toLowerCase())) name = file.name.replace(/(\.[^.]+)$/, ' (' + count++ + ')$1')
    const result = file.temporary
      ? await upload(user, new File([await getFileBlob(file)], name), { from: file.convertedFrom, provider: file.conversionProvider, note: file.conversionNote, save: 'true', category: preferences.defaultCategory })
      : await changeFile(file.id, { name, save: true })
    setFiles(previous => [result, ...previous.filter(item => item.id !== result.id)])
    if (file.temporary) {
      setConversations(previous => previous.map(chat => ({
        ...chat, messages: chat.messages.map(message => {
          if (!message.convertedFiles?.some(item => item.id === file.id)) return message
          return { ...message, deviceOnly: false, convertedFiles: message.convertedFiles.map(item => item.id === file.id ? result : item) }
        })
      })))
      convertedMemory.current.delete(file.id)
    }
    notify('Converted file saved to My Files.')
  }

  const selectFiles = (selected, chatAttachment = false) => {
    const accepted = ['PDF', 'DOC', 'DOCX', 'XLS', 'XLSX', 'PPT', 'PPTX', 'TXT', 'MD', 'CSV', 'JPG', 'JPEG', 'PNG', 'WEBP', 'SVG']
    const next = Array.from(selected).map(file => {
      const type = file.name.split('.').pop().toUpperCase()
      const expectedMime = { PDF: ['application/pdf'], DOC: ['application/msword'], XLS: ['application/vnd.ms-excel'], PPT: ['application/vnd.ms-powerpoint'], PNG: ['image/png'], JPG: ['image/jpeg'], JPEG: ['image/jpeg'], WEBP: ['image/webp'], SVG: ['image/svg+xml'], DOCX: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], XLSX: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], PPTX: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'], TXT: ['text/plain'], MD: ['text/plain', 'text/markdown'], CSV: ['text/csv', 'application/vnd.ms-excel', 'text/plain'] }
      const error = !accepted.includes(type) ? 'This file format is not supported.' : !file.size ? 'This file is empty.' : file.size > 100 * 1024 ** 2 ? 'Maximum file size is 100 MB.' : file.type && expectedMime[type] && !expectedMime[type].includes(file.type) ? 'The file type does not match its extension.' : null
      return { id: `local-${makeId()}`, chatAttachment, file, name: file.name, type, size: file.size, progress: 0, status: error ? 'failed' : 'selected', error, validationError: error }
    })
    setUploads(previous => [...previous, ...next])
    if (!chatAttachment && next.length) notify(`${next.length} file${next.length === 1 ? '' : 's'} selected.`)
    return next
  }
  const cancelUpload = id => {
    running.current.get(id)?.abort()
    running.current.delete(id)
    setUploads(previous => previous.map(item => item.id === id && item.status !== 'ready' ? { ...item, status: 'cancelled', progress: 0 } : item))
  }
  const removeUpload = id => { cancelUpload(id); setUploads(previous => previous.filter(item => item.id !== id)) }
  const startUploads = async (ids = null) => {
    const selected = uploads.filter(item => (ids ? ids.includes(item.id) : !item.chatAttachment) && !item.validationError && ['selected', 'failed', 'cancelled'].includes(item.status) && !running.current.has(item.id))
    const jobs = selected.map(item => {
      const controller = new AbortController()
      running.current.set(item.id, controller)
      return { item, controller }
    })
    const added = []
    for (const { item, controller } of jobs) {
      const { signal } = controller
      if (signal.aborted) continue
      const update = values => { if (!signal.aborted) setUploads(previous => previous.map(upload => upload.id === item.id ? { ...upload, ...values } : upload)) }
      const category = preferences.autoOrganize ? (/budget|financial|invoice/i.test(item.name) ? 'financial' : /code|database|system/i.test(item.name) ? 'programming' : /proposal|project/i.test(item.name) ? 'projects' : preferences.defaultCategory) : preferences.defaultCategory
      try {
        update({ chatAttachment: false, status: 'uploading', progress: 0, error: null })
        const file = await upload(user, item.file, { category }, { signal, progress: progress => update({ progress, status: progress === 100 ? 'saving' : 'uploading' }) })
        if (signal.aborted) continue
        added.push(file)
        setFiles(previous => [file, ...previous])
        update({ status: 'ready', progress: 100, file: null })
        notify(item.name + ' saved to My Files.')
      } catch (error) { update({ status: 'failed', error: error.message }) }
      finally { if (running.current.get(item.id) === controller) running.current.delete(item.id) }
    }
    return added
  }
  const saveDeviceFile = async original => {
    const file = await upload(user, original, { category: preferences.defaultCategory })
    setFiles(previous => [file, ...previous])
    notify(file.name + ' saved to My Files.')
    return file
  }
  const importLegacy = async () => {
    const remaining = []
    for (const file of legacy) {
      try {
        const blob = await loadBlob(file.id)
        if (!blob) throw new Error()
        const saved = await upload(user, new File([blob], file.name), { category: categories.some(c => c.id === file.categoryId) ? file.categoryId : 'others' })
        setFiles(previous => [saved, ...previous])
      } catch { remaining.push(file) }
    }
    setLegacy(remaining)
    if (!remaining.length) localStorage.setItem('echoai.imported', 'true')
    notify(remaining.length ? 'Some files could not be imported. The originals are unchanged.' : 'Previous files imported.', remaining.length ? 'error' : 'success')
  }
  const used = files.reduce((sum, file) => sum + file.size, 0)
  const capacity = (initial?.freeBytes || 0) + (initial?.files || []).reduce((sum, file) => sum + file.size, 0)
  return <WorkspaceContext.Provider value={{ folder, setFolder, saveDeviceFile, storage: initial?.storage, flush, savingError, legacy, importLegacy, capacity, files, categories, preferences, conversations, uploads, toast, setToast, modal, setModal, used, notify, favoriteFile, touchFile, renameFile, deleteFile, downloadFile, createCategory, updatePreferences, createConversation, updateConversation, toggleConversationPin, deleteConversation, selectFiles, cancelUpload, removeUpload, startUploads, getFileBlob, saveConversionResult, saveConversionToLibrary,
    clearChats: () => { setConversations(previous => previous.filter(c => c.mode === 'live')); notify('File conversation history cleared.'); setModal(null) },
  }}>{children}</WorkspaceContext.Provider>
}
export const useWorkspace = () => useContext(WorkspaceContext)
