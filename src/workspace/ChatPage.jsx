import React, { useEffect, useRef, useState } from 'react'
import { selectFolder, searchFolder, fromPC, asksForFile } from './folderSearch'
import FolderResults from './FolderResults'
import ChatInput from '../components/ChatInput'
import ChatMessage from '../components/ChatMessage'
import TypingIndicator from '../components/TypingIndicator'
import { sendMessage } from '../services/api'
import { convertFile } from '../services/conversions'
import { conversionIntent, conversionTool, toolsForFile, formatNames, replyFormat, MAX_CONVERSION_BYTES } from '../../shared/conversions'
import ConversionResult from './ConversionResult'
import { useSession } from './Session'
import { useWorkspace } from './store'
import { Link, useRouter } from './router'
import { workspaceReply } from './assistant'
import { FileResultCard, Orb } from './ui'
import Icon, { GlassIcon } from './icons'

const officeTypes = '.doc,.docx,.xls,.xlsx,.ppt,.pptx'
const imageTypes = '.jpg,.jpeg,.png'
const conversionTypes = `.pdf,${officeTypes},${imageTypes}`
function formatChoices(source) {
  const names = toolsForFile(source.name).map(tool => formatNames[tool.output])
  if (!names.length) return 'Please attach a PDF, Office file, JPG or PNG.'
  if (names.length === 1) return `Reply “${names[0]}” to convert this file to ${names[0]}.`
  return `Choose ${names.slice(0, -1).join(', ')} or ${names.at(-1)}.`
}
function conversionNotice(tools) {
  if (tools.some(tool => tool.engine === 'via-pdf')) return 'iLovePDF processes this file. Office-to-Office conversions use a temporary PDF and may change the layout.'
  if (tools.some(tool => tool.engine === 'local')) return 'JPG conversion sends the file to iLovePDF. Office conversions run on the EchoAI server.'
  return 'PDF conversion sends the file to iLovePDF.'
}
const saveRequest = /^(?:please\s+)?(?:save|upload|store|add)(?:\s+(?:it|this|these|them|the|my))?(?:\s+(?:original\s+)?(?:files?|attachments?|documents?))?(?:\s+(?:to|in|into)\s+(?:my\s+)?(?:files|storage|workspace|library))?(?:\s+please)?[.!]?$/i

export default function ChatPage() {
  const { user: account, requireAccount, pendingDraft } = useSession()
  const { search, navigate } = useRouter()
  const { folder, setFolder, conversations, files, preferences, uploads, createConversation, updateConversation, selectFiles, removeUpload, startUploads, saveDeviceFile, notify, getFileBlob, saveConversionResult } = useWorkspace()
  const id = search.get('conversation')
  const conversation = account ? conversations.find(c => c.id === id) : conversations[0]
  const mode = conversation?.mode || preferences.chatMode
  const messages = conversation?.messages || []
  const [draft, setDraft] = useState(() => pendingDraft.current)
  const lastId = useRef(id)
  const [attachmentIds, setAttachmentIds] = useState([])
  const [pending, setPending] = useState(new Set())
  const [converting, setConverting] = useState(new Set())
  const conversionControllers = useRef(new Map())
  const lastConversion = useRef(null)
  const inFlight = useRef(new Set())
  const endRef = useRef(null)
  const picker = useRef(null)
  const folderPicker = useRef(null)
  const folderSearch = useRef(null)
  const chooseFolder = () => {
    if (!account) return requireAccount(draft)
    folderPicker.current.click()
  }
  useEffect(() => () => folderSearch.current?.abort(), [folder])
  const attachments = uploads.filter(item => attachmentIds.includes(item.id))
  const previousRequest = messages.at(-1)?.conversionRequest
  const followUpSource = lastConversion.current?.source
  const held = followUpSource && previousRequest?.sourceUploadIds?.includes(followUpSource.id) ? [followUpSource] : []
  const candidates = attachments.length ? attachments : [...held, ...uploads.filter(item => previousRequest?.sourceUploadIds?.includes(item.id))]
  const options = candidates.length === 1 && !candidates[0].validationError && candidates[0].size <= MAX_CONVERSION_BYTES ? toolsForFile(candidates[0].name) : []
  const chooseFiles = accept => {
    picker.current.accept = accept
    picker.current.click()
  }
  const selectAttachments = list => {
    if (!account) {
      if (list.length !== 1) return notify('Choose one file at a time to convert.', 'error')
      if (!toolsForFile(list[0].name).length) return notify('Choose a PDF, Word, Excel, PowerPoint, JPG or PNG file.', 'error')
      if (!list[0].size || list[0].size > MAX_CONVERSION_BYTES) return notify('Choose a nonempty file up to 30 MB.', 'error')
      uploads.forEach(item => removeUpload(item.id))
      setAttachmentIds(selectFiles(list, true).map(item => item.id))
      document.querySelector('.chat-input')?.focus()
      return
    }
    const next = selectFiles(list, true)
    setAttachmentIds(previous => [...previous, ...next.map(item => item.id)])
  }
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: preferences.reduceMotion ? 'instant' : 'smooth', block: 'end' }) }, [messages.length, pending, preferences.reduceMotion])
  useEffect(() => {
    pendingDraft.current = ''
    if (lastId.current === id) return
    lastId.current = id
    lastConversion.current = null
    setDraft('')
    setAttachmentIds([])
  }, [id])
  useEffect(() => () => { conversionControllers.current.forEach(controller => controller.abort()) }, [])
  useEffect(() => {
    const existing = new Set(conversations.map(item => item.id))
    conversionControllers.current.forEach((controller, conversationId) => { if (!existing.has(conversationId)) controller.abort() })
  }, [conversations])
  const send = async text => {
    const availableFiles = [...new Map([...messages.flatMap(message => message.convertedFiles || []), ...files].map(file => [file.id, file])).values()]
    const query = text || (previousRequest?.output ? 'Convert this file' : candidates.length > 1 ? 'Files attached' : 'File attached')
    const wantsSave = account && candidates.length > 0 && saveRequest.test(text)
    const cancel = candidates.length > 0 && /^(?:cancel|discard|remove|never mind|nevermind)[.!]?$/i.test(text)
    // "Excel instead" should reuse the original attachment. "Convert it to …"
    // can still use the last download as the source for a new conversion.
    const last = lastConversion.current
    const reuse = !candidates.length && last && messages.at(-1)?.convertedFiles?.[0]?.id === last.resultId && replyFormat(query)
    const inputs = reuse ? [last.source] : candidates
    const intent = wantsSave || cancel ? null : conversionIntent(query, availableFiles, messages, inputs)
    if (!account && !intent && !candidates.length) {
      if (!conversation) return requireAccount(text)
      notify('Guests can convert files here. Sign in to ask other questions or save files.', 'error')
      return
    }
    const conversationId = conversation?.id || createConversation(mode)
    if (inFlight.current.has(conversationId)) return
    inFlight.current.add(conversationId)
    const localAttachment = (inputs.length > 0 && !wantsSave) || availableFiles.some(file => file.temporary && intent?.sourceIds.includes(file.id))
    const deviceOnly = localAttachment || (!intent && !candidates.length && (fromPC(query) || (folder && asksForFile(query))))
    const user = { id: crypto.randomUUID(), message: query, deviceOnly: Boolean(deviceOnly), isUser: true, timestamp: Date.now(), attachmentNames: attachments.map(item => item.name) }
    updateConversation(conversationId, current => ({ ...current, deviceOnly: current.messages.length ? current.deviceOnly : Boolean(deviceOnly), title: current.messages.length ? current.title : localAttachment ? 'File attachment' : deviceOnly ? 'Folder search' : query.slice(0, 42), messages: [...current.messages, user] }))
    if (account && !conversation) navigate(`/chat?conversation=${conversationId}`)
    setPending(previous => new Set(previous).add(conversationId))
    const selected = attachments.length > 0
    if (selected) setAttachmentIds([])
    try {
      let answer
      if (intent) {
        const sourceUploads = inputs.filter(item => intent.sourceIds.includes(item.id))
        const sourceFiles = availableFiles.filter(file => intent.sourceIds.includes(file.id))
        const sources = [...sourceUploads, ...sourceFiles]
        const request = { output: intent.output, toolId: intent.toolId, sourceIds: sourceFiles.map(file => file.id), sourceUploadIds: sourceUploads.map(file => file.id) }
        if (intent.needsTarget) answer = { message: 'What format should I convert it to? ' + (sources.length === 1 ? formatChoices(sources[0]) : 'Choose a file to see available formats.'), conversionRequest: request }
        else if (intent.mismatch) {
          const source = sources[0]
          answer = { message: `I can’t convert ${source.name} directly to ${formatNames[intent.output]}. ${formatChoices(source)}`, conversionRequest: { sourceIds: request.sourceIds, sourceUploadIds: request.sourceUploadIds } }
        }
        else if (sources.length !== 1) answer = { message: sources.length > 1 ? 'Which file should I convert? Tell me its filename, or say “the first one” or “the second one”.' : account ? `Attach the file you want converted to ${intent.output}, or tell me its name in My Files.` : `Attach a file using Files or Images, then press Send to convert it to ${formatNames[intent.output]}.`, conversionRequest: request, fileIds: sourceFiles.map(file => file.id) }
        else {
          const source = sources[0]
          if (source.validationError) throw new Error(source.validationError)
          const tool = conversionTool(intent.toolId)
          if (!tool) throw new Error('I could not find a supported conversion for this file.')
          const controller = new AbortController()
          conversionControllers.current.set(conversationId, controller)
          setConverting(previous => new Set(previous).add(conversationId))
          const blob = source.file || await getFileBlob(source)
          const original = new File([blob], source.name, { type: blob.type })
          const converted = await convertFile(original, tool.id, { signal: controller.signal })
          const provider = tool.engine === 'local' ? 'EchoAI local converter' : tool.engine === 'via-pdf' ? 'iLovePDF and EchoAI' : 'iLovePDF'
          const result = await saveConversionResult(converted, source.name, { persist: Boolean(account) && !source.file && !source.temporary && mode !== 'live' && preferences.rememberChats, provider, note: tool.resultNote || '' })
          if (source.file) {
            lastConversion.current = { source, resultId: result.id }
            removeUpload(source.id)
          }
          answer = { message: `Converted ${source.name} to ${result.type === 'ZIP' ? `${tool.output} files, packaged in a ZIP` : result.type}. Your download is ready.`, convertedFiles: [result] }
        }
      }
      else if (wantsSave) {
        const added = held.length && !attachments.length
          ? [await saveDeviceFile(held[0].file)]
          : await startUploads(candidates.map(item => item.id))
        lastConversion.current = null
        answer = { message: added.length ? 'Saved ' + added.length + ' of ' + candidates.length + ' files to My Files.' : 'No files were saved. Check the upload details and retry.', uploadLink: added.length !== candidates.length, fileIds: added.map(file => file.id) }
      }
      else if (cancel) {
        lastConversion.current = null
        candidates.forEach(item => removeUpload(item.id))
        answer = { message: 'Attachment removed. Nothing was saved.' }
      }
      else if (candidates.length) {
        const question = candidates.length === 1 ? 'What should I do with this file?' : 'What should I do with these files?'
        const hint = !account ? 'Guests can convert files. Sign in to save them or use other chat features.' : options.length ? 'Choose a format to convert it, or save the original to My Files.' : 'You can save to My Files or remove the attachment.'
        answer = { message: question + ' ' + hint, conversionRequest: { sourceUploadIds: candidates.map(item => item.id) } }
      }
      else if (deviceOnly) {
        if (!folder) answer = { message: 'Select Folder below to give EchoAI access to one folder on your PC, then repeat your search.' }
        else {
          const controller = new AbortController()
          folderSearch.current = controller
          const { indexes, partial } = await searchFolder(folder, query, controller.signal)
          controller.signal.throwIfAborted()
          const accountMatches = fromPC(query) ? null : workspaceReply(query, messages, availableFiles, preferences)
          const matches = accountMatches?.fileIds || []
          answer = {
            message: (indexes.length ? 'Here are the closest matches from your selected folder.' : 'No matching files found in the selected folder.') + (partial ? ' Some document contents could not be searched.' : '') + (matches.length ? ' I also found matches in My Files.' : ''),
            deviceResults: { indexes, folderId: folder.id }, fileIds: matches
          }
        }
      }
      else answer = workspaceReply(query, messages, availableFiles, preferences) || { message: await sendMessage(query, messages) }
      updateConversation(conversationId, current => ({ ...current, messages: [...current.messages, { ...answer, deviceOnly: Boolean(deviceOnly), id: crypto.randomUUID(), isUser: false, timestamp: Date.now() }] }))
    } catch (error) {
      const retry = intent && inputs.length && error.name !== 'AbortError' ? { sourceUploadIds: inputs.map(item => item.id) } : undefined
      updateConversation(conversationId, current => ({ ...current, messages: [...current.messages, { id: crypto.randomUUID(), conversionRequest: retry, deviceOnly: Boolean(deviceOnly), message: error.name === 'AbortError' ? 'Folder search stopped.' : error.message || 'Unable to complete this message.', isError: true, timestamp: Date.now() }] }))
    } finally {
      inFlight.current.delete(conversationId)
      conversionControllers.current.delete(conversationId)
      setConverting(previous => { const next = new Set(previous); next.delete(conversationId); return next })
      setPending(previous => { const next = new Set(previous); next.delete(conversationId); return next })
    }
  }
  const suggestions = account ? [
    ['search', 'Find a File', 'Search documents by name, date, or description.', () => { setDraft('Find my file named '); document.querySelector('.chat-input')?.focus() }],
    ['folder', 'Search by Topic', 'Find files based on what they contain.', () => { setDraft('Find documents about '); document.querySelector('.chat-input')?.focus() }],
    ['layers', 'Explore My Files', 'Browse and organize your stored documents.', () => navigate('/files')],
  ] : [
    ['file', 'PDF to Office', 'Turn a PDF into Word, Excel or PowerPoint.', () => chooseFiles('.pdf')],
    ['layers', 'Office files', 'Convert between Word, Excel and PowerPoint, or export to PDF.', () => chooseFiles(officeTypes)],
    ['image', 'Images & PDF', 'Convert JPG or PNG to PDF, or PDF pages to JPG.', () => chooseFiles('.pdf,' + imageTypes)],
  ]
  const attach = kind => {
    if (pending.has(conversation?.id)) return
    if (kind === 'images') chooseFiles(account ? 'image/png,image/jpeg,image/webp,image/svg+xml' : imageTypes)
    else chooseFiles(account ? conversionTypes + ',.txt,.md,.csv,.webp,.svg' : conversionTypes)
  }
  const chooseAction = text => {
    setDraft('')
    send(text)
  }
  return <section className="chat-page" onDragOver={event => event.preventDefault()} onDrop={event => {
    event.preventDefault()
    if (event.dataTransfer.files.length && !pending.has(conversation?.id)) selectAttachments(event.dataTransfer.files)
  }}>
    <div className={`chat-scroll ${!messages.length ? 'welcome-scroll' : ''}`}>
      {!messages.length ? <div className="welcome-section"><Orb /><h1>Welcome to EchoAI</h1><p>{account ? 'Your personal file assistant. Find, organize, and access everything you\u2019ve saved.' : 'Convert files without an account. Sign in for AI chat and saved files.'}</p><div className="suggestion-grid">{suggestions.map(([icon, title, description, action]) => <button className="suggestion-card" key={title} onClick={action}><span className="welcome-glass-icon" aria-hidden="true"><GlassIcon name={icon} /></span><h2>{title}</h2><p>{description}</p><Icon className="suggestion-arrow" name="arrow" size={17} /></button>)}</div></div> : <div className="conversation-messages" role="log" aria-live="polite" aria-label="Conversation">{messages.map(message => <div className={`chat-turn ${message.isUser ? 'turn-user' : 'turn-assistant'}`} key={message.id}>{!message.isUser && <Orb small />}<div className="turn-content"><ChatMessage {...message}>{message.attachmentNames?.map(name => <span className="message-attachment" key={name}><Icon name="file" size={14} />{name}</span>)}</ChatMessage>{message.deviceResults && <FolderResults result={message.deviceResults} />}{message.fileIds?.filter(fileId => files.some(file => file.id === fileId)).map((fileId, index) => <FileResultCard key={fileId} file={files.find(file => file.id === fileId)} best={index === 0} />)}{message.convertedFiles?.map(file => <ConversionResult key={file.id} file={file} />)}{message.uploadLink && <Link className="text-link" to="/upload">View upload progress <Icon name="arrow" size={14} /></Link>}</div></div>)}{pending.has(conversation?.id) && <div className="chat-turn turn-assistant"><Orb small /><div className="thinking-status" role="status" aria-label="EchoAI is thinking"><TypingIndicator /><span>{converting.has(conversation?.id) ? 'Converting your file…' : 'EchoAI is thinking'}</span>{converting.has(conversation?.id) && <button type="button" className="text-button" onClick={() => conversionControllers.current.get(conversation.id)?.abort()}>Cancel conversion</button>}</div></div>}<div ref={endRef} /></div>}
    </div>
    <div className="chat-composer-wrap">
      {folder && <div className="folder-indicator"><Icon name="folder" size={15} /><span>{folder.name} · {folder.items.length} files · On this PC</span><button type="button" aria-label="Disconnect folder" onClick={() => setFolder(null)}><Icon name="close" size={15} /></button></div>}
      <input hidden ref={folderPicker} type="file" webkitdirectory="" multiple aria-label="Choose a folder to search" onChange={event => {
        const next = selectFolder(event.target.files)
        event.target.value = ''
        if (!next.items.length) return notify('No files found in this folder.', 'error')
        setFolder(next)
        setDraft(draft || 'Find on my PC ')
        document.querySelector('.chat-input')?.focus()
      }} />
      {candidates.length > 0 && !pending.has(conversation?.id) && <section className="attachment-actions" aria-label="File options">
        <div className="attachment-question">
          <Icon name="sparkles" size={16} />
          <strong>{candidates.length === 1 ? 'What should I do with this file?' : 'What should I do with these files?'}</strong>
          <span>{candidates.find(item => item.validationError)?.validationError || 'Nothing saved yet'}</span>
        </div>
        <div className="attachment-choices">
          {options.map(tool => <button type="button" key={tool.id} onClick={() => chooseAction('Convert this file to ' + formatNames[tool.output])}>Convert to {formatNames[tool.output]}</button>)}
          {account && <button type="button" onClick={() => chooseAction('Save to My Files')} disabled={candidates.some(item => item.validationError)}><Icon name="upload" size={14} /> Save to My Files</button>}
          <button type="button" onClick={() => chooseAction('Cancel')}>Cancel</button>
        </div>
        {options.length > 0 && <small>{conversionNotice(options)}</small>}
      </section>}
      <ChatInput onFolder={account ? chooseFolder : undefined} value={draft} onChange={setDraft} onSendMessage={send}
        disabled={pending.has(conversation?.id)} attachments={attachments} mode={account ? mode : 'guest'}
        onAttach={attach} onSearch={account ? () => setDraft(draft || 'Find my file about ') : undefined}
        onRemoveAttachment={fileId => { setAttachmentIds(previous => previous.filter(id => id !== fileId)); removeUpload(fileId) }} />
    </div>
    <input hidden ref={picker} type="file" aria-label="Attach files" multiple={Boolean(account)} onChange={event => {
      if (event.target.files.length) selectAttachments(event.target.files)
      event.target.value = ''
    }} />
  </section>
}
