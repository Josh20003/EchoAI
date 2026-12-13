import React, { useEffect, useRef, useState } from 'react'
import { GlassIcon as Icon } from '../workspace/icons'
import '../styles/ChatInput.css'

function AttachmentPreview({ item }) {
  const [thumbnail, setThumbnail] = useState(null)
  useEffect(() => {
    if (!item.file?.type.startsWith('image/')) return
    const url = URL.createObjectURL(item.file); setThumbnail(url)
    return () => URL.revokeObjectURL(url)
  }, [item.file])
  return thumbnail ? <span className="attachment-thumbnail"><img src={thumbnail} alt={`Preview of ${item.name}`} /></span> : <Icon name="file" size={16} />
}

const ChatInput = ({ onSendMessage, disabled, value, onChange, attachments = [], onAttach, onSearch, onFolder, onRemoveAttachment, mode = 'files' }) => {
  const [localInput, setLocalInput] = useState('')
  const input = value === undefined ? localInput : value
  const setInput = onChange || setLocalInput
  const ref = useRef(null)
  const submit = event => {
    event.preventDefault()
    if ((input.trim() || attachments.length) && !disabled) { onSendMessage(input.trim()); setInput('') }
  }
  return <form className="chat-input-form" onSubmit={submit}>
    {attachments.length > 0 && <div className="composer-attachments">{attachments.map(item => <div className="attachment-chip" key={item.id}><AttachmentPreview item={item} /><span>{item.name}</span><button type="button" aria-label={`Remove attachment ${item.name}`} onClick={() => onRemoveAttachment?.(item.id)}><Icon name="close" size={14} /></button></div>)}</div>}
    <div className="composer-text-row"><Icon name="paperclip" size={20} /><textarea ref={ref} className="chat-input" aria-label="Your message" placeholder={attachments.length ? 'Choose an action above or type your instructions...' : mode === 'guest' ? 'Attach a file and ask EchoAI to convert it...' : mode === 'live' ? 'Ask EchoAI a question...' : 'Ask EchoAI to find a file or search your documents...'} value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event) }} disabled={disabled} rows={2} maxLength={12000} /></div>
    <div className="composer-toolbar"><div className="composer-shortcuts">{onAttach && <><button type="button" onClick={() => onAttach('files')}><Icon name="paperclip" size={15} />Files</button><button type="button" onClick={() => onAttach('images')}><Icon name="image" size={15} />Images</button></>}{onSearch && <button type="button" onClick={() => { onSearch(); ref.current?.focus() }}><Icon name="search" size={15} />Search</button>}{onFolder && <button type="button" title="Search a folder on this PC without uploading it" aria-label="Connect folder" onClick={onFolder}><Icon name="folder" size={15} /><span className="folder-label">Folder</span></button>}</div><span className="composer-enter-hint">Enter to send</span><button type="submit" className="send-button" aria-label="Send message" disabled={disabled || (!input.trim() && !attachments.length)}><Icon name="send" size={19} /></button></div>
  </form>
}
export default ChatInput
