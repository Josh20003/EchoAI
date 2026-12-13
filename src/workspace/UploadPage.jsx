import React, { useRef, useState } from 'react'
import Icon from './icons'
import { useWorkspace } from './store'
import { Link, useRouter } from './router'
import { formatSize } from './library'
import { Button, FileBadge, IconButton, PageHeading } from './ui'

export function UploadDropzone({ onSelect }) {
  const input = useRef(null)
  const [dragging, setDragging] = useState(false)
  return <div className={`upload-dropzone ${dragging ? 'dragging' : ''}`} onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }} onDrop={event => { event.preventDefault(); setDragging(false); onSelect(event.dataTransfer.files) }}><span className="upload-cloud"><Icon name="cloud" size={55} /></span><h2>Upload Files</h2><p>Drag and drop your files here, or click to browse</p><Button onClick={() => input.current?.click()}>Browse Files</Button><span className="supported-formats">PDF, DOCX, XLSX, PPTX, TXT, MD, CSV, and images · Max 100 MB per file</span><input ref={input} type="file" multiple hidden aria-label="Choose files to upload" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.jpg,.jpeg,.png,.webp,.svg" onChange={event => { onSelect(event.target.files); event.target.value = '' }} /></div>
}

export default function UploadPage() {
  const { uploads: allUploads, selectFiles, startUploads, removeUpload, cancelUpload } = useWorkspace()
  const { navigate } = useRouter()
  const uploads = allUploads.filter(item => !item.chatAttachment)
  const ready = uploads.filter(item => item.status === 'ready').length
  const waiting = uploads.filter(item => ['selected', 'cancelled'].includes(item.status) && !item.validationError)
  const active = uploads.some(item => ['uploading', 'saving'].includes(item.status))
  const labels = { selected: 'Selected', uploading: 'Uploading', saving: 'Saving', ready: 'Ready', failed: 'Failed', cancelled: 'Cancelled' }
  return <section className="page-content upload-page"><PageHeading back="/files" title="Upload Files" subtitle="Bring your documents into your workspace." /><div className="upload-content"><UploadDropzone onSelect={selectFiles} />
    <div className="upload-list-heading"><h2>{uploads.length ? `Your files (${uploads.length})` : 'Ready when you are'}</h2>{ready > 0 && <Link to="/files">View added files <Icon name="arrow" size={14} /></Link>}</div>
    {!uploads.length ? <div className="upload-empty"><Icon name="paperclip" size={20} /><p>Choose files to add to your account.</p></div> : <div className="upload-list">{uploads.map(item => <article className={`upload-row upload-${item.status}`} key={item.id}><FileBadge file={item} small /><div className="upload-file-info"><strong>{item.name}</strong><small>{formatSize(item.size)}<span className={`upload-status status-${item.status}`}>{labels[item.status]}</span></small>{item.error && <p className="upload-error">{item.error}</p>}{['uploading', 'saving', 'ready'].includes(item.status) && <div className="progress-track" role="progressbar" aria-label={`Progress for ${item.name}`} aria-valuenow={item.progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: item.progress + '%' }} /></div>}</div><span className="upload-percentage">{item.status === 'ready' ? <Icon name="check" size={18} /> : ['uploading', 'saving'].includes(item.status) ? `${item.progress}%` : ''}</span>{item.status === 'failed' && !item.validationError && <IconButton icon="retry" label={`Retry ${item.name}`} onClick={() => startUploads([item.id])} />}{['uploading', 'saving'].includes(item.status) ? <IconButton icon="close" label={`Cancel ${item.name}`} onClick={() => cancelUpload(item.id)} /> : <IconButton icon="close" label={`Remove ${item.name} from upload list`} onClick={() => removeUpload(item.id)} />}</article>)}</div>}
    <div className="upload-actions"><p><Icon name="shield" size={15} />Your original files are preserved.</p><Button variant="secondary" onClick={() => { if (active) uploads.forEach(item => cancelUpload(item.id)); else navigate('/files') }}>{active ? 'Cancel uploads' : 'Back to files'}</Button><Button icon="upload" disabled={!waiting.length} onClick={() => startUploads(waiting.map(item => item.id))}>{waiting.length ? `Add ${waiting.length} file${waiting.length === 1 ? '' : 's'}` : active ? 'Processing…' : 'Add files'}</Button></div>
    </div></section>
}
