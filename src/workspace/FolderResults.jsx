import React, { useState } from 'react'
import { Button, FileBadge } from './ui'
import { formatSize } from './library'
import { useWorkspace } from './store'

function DeviceFile({ file }) {
  const { saveDeviceFile, notify } = useWorkspace()
  const [status, setStatus] = useState('ready')
  const download = () => {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  async function save() {
    setStatus('saving')
    try { await saveDeviceFile(file); setStatus('saved') }
    catch (error) { setStatus('ready'); notify(error.message, 'error') }
  }
  return <article className="file-result device-result">
    <div className="result-top">
      <FileBadge small file={{type: file.name.split('.').pop().toUpperCase()}} />
      <div><h3 title={file.name}>{file.name}</h3><p>This PC · {formatSize(file.size)}</p></div>
    </div>
    <p className="result-description">{file.webkitRelativePath}</p>
    <div className="result-actions">
      <Button variant="soft" icon="download" onClick={download}>Download</Button>
      <Button variant="soft" icon={status === 'saved' ? 'check' : 'upload'} disabled={status !== 'ready'} onClick={save}>{status === 'saved' ? 'Saved to My Files' : status === 'saving' ? 'Saving…' : 'Save to My Files'}</Button>
    </div>
  </article>
}

export default function FolderResults({ result }) {
  const { folder } = useWorkspace()
  if (folder?.id !== result.folderId) return <p className="settings-help">Select the folder again to repeat this search.</p>
  return result.indexes.map(index => <DeviceFile key={index} file={folder.items[index]} />)
}
