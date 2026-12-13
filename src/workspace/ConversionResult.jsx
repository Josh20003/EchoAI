import React, { useId, useState } from 'react'
import ConversionPreview from './ConversionPreview'
import { Button, FileBadge } from './ui'
import { formatSize } from './library'
import { useWorkspace } from './store'
import { useSession } from './Session'

export default function ConversionResult({ file }) {
  const { user } = useSession()
  const { downloadFile, getFileBlob, saveConversionToLibrary, files, notify } = useWorkspace()
  const previewId = useId()
  const [preview, setPreview] = useState(null)
  const togglePreview = () => setPreview(preview ? null : getFileBlob(file).catch(() => null))
  const handleEscape = event => {
    if (event.key !== 'Escape' || !preview) return
    event.currentTarget.querySelector('.view-file').focus()
    setPreview(null)
  }
  const [saving, setSaving] = useState(false)
  const saved = files.some(item => item.id === file.id)
  const save = async () => {
    setSaving(true)
    try { await saveConversionToLibrary(file) } catch (error) { notify(error.message, 'error') }
    finally { setSaving(false) }
  }
  return <article className="file-result conversion-result" onKeyDown={handleEscape}>
    <div className="result-top">
      <FileBadge file={file} small />
      <div><h3 title={file.name}>{file.name}</h3><p>{file.type} · {formatSize(file.size)}</p></div>
      <span className="match-badge">Converted</span>
    </div>
    <p className="result-description">
      Converted from {file.convertedFrom} with {file.conversionProvider || 'iLovePDF'}.
      {file.conversionNote && ` ${file.conversionNote}`}
      {file.type === 'ZIP' && ' This ZIP contains the converted files.'}
      {!user ? ' Download before leaving this chat. Guest files are temporary.' : file.temporary && (file.sessionOnly ? ' Download or save this file before refreshing or signing out.' : ' EchoAI could not store a copy. Download it before closing this tab.')}
    </p>
    <div className="result-actions">
      <Button className="view-file" variant="soft" icon={preview ? 'eyeOff' : 'eye'} aria-expanded={Boolean(preview)}
        aria-controls={preview ? previewId : undefined} onClick={togglePreview}>
        {preview ? 'Hide preview' : 'View file'}
      </Button>
      <Button variant="soft" icon="download" onClick={() => downloadFile(file)}>Download {file.type}</Button>
      {user && <Button variant="soft" icon={saved ? 'check' : 'folder'} disabled={saving || saved} onClick={save}>
        {saved ? 'Saved to My Files' : saving ? 'Saving…' : 'Save to My Files'}
      </Button>}
    </div>
    {preview && <ConversionPreview id={previewId} source={preview} file={file} />}
  </article>
}
