import React, { memo, useEffect, useId, useRef, useState } from 'react'
import Icon, { GlassIcon } from './icons'
import FileTypeIcon from './FileTypeIcon'
import CrystalizedBall from '../components/CrystalizedBall'
import GlideSelect from '../components/GlideSelect'
import useSystemReducedMotion from './useSystemReducedMotion'
import { fileFamily, formatDate, formatSize } from './library'
import { useWorkspace } from './store'
import { Link, useRouter } from './router'

export function IconButton({ icon, label, className = '', ...props }) {
  return <button className={`icon-button ${className}`} type="button" aria-label={label} title={label} {...props}><Icon name={icon} /></button>
}
export function Button({ icon, children, variant = 'primary', className = '', ...props }) {
  return <button type="button" className={`button button-${variant} ${className}`} {...props}>{icon && <Icon name={icon} size={17} />}{children}</button>
}
const CRYSTAL_VISUAL = {
  preset: 'nebula', strands: 5, crackle: .55, flares: .5, glow: .95, sparks: .3,
  fill: .55, motion: 'orbit', particleShape: 'round', depth: .7, haze: .8,
  speed: .65, dustSpeed: .6, hoverStrength: .7,
}
export const BrandLogo = memo(function BrandLogo() {
  return <span className="brand-mark" aria-hidden="true" />
})
export const Orb = memo(function Orb({ small = false }) {
  if (small) return <span className="assistant-avatar" aria-hidden="true" />
  return <CrystalOrb />
})
function CrystalOrb() {
  const { preferences } = useWorkspace()
  const systemReducedMotion = useSystemReducedMotion()
  const reducedMotion = Boolean(systemReducedMotion || preferences.reduceMotion)
  return <div className="crystal-orb" role="img" aria-label="EchoAI crystal ball">
    <span className="crystal-orb-fallback" aria-hidden="true" />
    <CrystalizedBall {...CRYSTAL_VISUAL} color={preferences.accent === 'blue' ? '#8DAAFF' : '#BE83FF'} size={0.66} particleCount={1600} maxFps={60} interactive={!reducedMotion} intro={!reducedMotion} paused={reducedMotion} />
  </div>
}
export function Avatar({ className = '' }) {
  const { preferences } = useWorkspace()
  return <span className={`avatar ${className}`}>{preferences.avatar ? <img src={preferences.avatar} alt="Profile" /> : <Icon name="user" size={25} />}</span>
}
export function PageHeading({ title, subtitle, children, back }) {
  const { navigate } = useRouter()
  return <header className="page-heading"><div className="heading-text">{back && <IconButton icon="back" label="Back to files" onClick={() => navigate(back)} />}<div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div></div>{children && <div className="heading-actions">{children}</div>}</header>
}
export function EmptyState({ title = 'No files found', description = 'Try a different search or add a file to your workspace.', action }) {
  return <div className="empty-state"><span className="empty-icon"><GlassIcon name="folder" edgeColor="#efefef" /></span><h2>{title}</h2><p>{description}</p>{action}</div>
}
export function SearchBox({ value, onChange, placeholder = 'Search files...', label = 'Search files' }) {
  return <label className="search-box"><Icon name="search" size={17} /><input aria-label={label} placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />{value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}><Icon name="close" size={15} /></button>}</label>
}
export function SortSelect({ value, onChange, recent = false }) {
  const { preferences } = useWorkspace()
  const systemReducedMotion = useSystemReducedMotion()
  const reduced = preferences.reduceMotion || systemReducedMotion
  const [touchLayout, setTouchLayout] = useState(() => window.matchMedia('(max-width: 700px), (pointer: coarse)').matches)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px), (pointer: coarse)')
    const update = event => setTouchLayout(event.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return <div className="sort-select"><span aria-hidden="true">Sort:</span><GlideSelect options={[
    { value: 'newest', label: recent ? 'Most recent' : 'Newest' },
    { value: 'oldest', label: 'Oldest' },
    { value: 'name', label: 'Name A–Z' },
    { value: 'largest', label: 'Largest first' },
  ]} value={value} onChange={onChange} ariaLabel="Sort files" showTags={false} size={touchLayout ? 'lg' : 'sm'} align="right" menuWidth={184} radius={12} surfaceColor="#151d29ed" highlightColor="#ffffff17" textColor="#eff4fc" accentColor="#ffffff" popDuration={reduced ? 0 : 180} glideDuration={reduced ? 0 : 220} className="workspace-sort-select" /></div>
}
export function ViewToggle({ view, onChange }) {
  return <div className="view-toggle" aria-label="File layout"><IconButton icon="grid" label="Grid view" aria-pressed={view === 'grid'} className={view === 'grid' ? 'active' : ''} onClick={() => onChange('grid')} /><IconButton icon="list" label="List view" aria-pressed={view === 'list'} className={view === 'list' ? 'active' : ''} onClick={() => onChange('list')} /></div>
}
export function FileBadge({ file, small = false }) {
  const family = fileFamily(file.type)
  return <span className={`file-badge file-type-icon badge-${family.toLowerCase()} ${small ? 'badge-small' : ''}`} role="img" aria-label={`${file.type} file`}><FileTypeIcon type={file.type} /></span>
}
export function Dropdown({ label = 'More options', children }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const id = useId()
  const upwards = open && ref.current && ref.current.getBoundingClientRect().bottom > window.innerHeight - 240
  useEffect(() => {
    if (!open) return
    const close = event => { if (!ref.current?.contains(event.target)) setOpen(false) }
    const key = event => { if (event.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus() } }
    const timer = setTimeout(() => ref.current?.querySelector('.dropdown-panel button, .dropdown-panel a')?.focus(), 0)
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', key)
    return () => { clearTimeout(timer); document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key) }
  }, [open])
  return <div className="dropdown" ref={ref}><IconButton icon="more" label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} />{open && <div className={`dropdown-panel ${upwards ? 'dropdown-upwards' : ''}`} id={id} onClick={() => setOpen(false)}>{children}</div>}</div>
}
export function FileActions({ file }) {
  const { setModal, favoriteFile, downloadFile } = useWorkspace()
  return <Dropdown label={`Actions for ${file.name}`}><Link to={`/files/${file.id}`}><Icon name="external" />Open file</Link><button onClick={() => downloadFile(file)}><Icon name="download" />Download</button><button onClick={() => favoriteFile(file.id)}><Icon name="star" />{file.favorite ? 'Remove favorite' : 'Add to favorites'}</button><button onClick={() => setModal({ type: 'rename', fileId: file.id })}><Icon name="edit" />Rename</button><button className="danger-text" onClick={() => setModal({ type: 'delete', fileId: file.id })}><Icon name="trash" />Delete</button></Dropdown>
}
export function FavoriteButton({ file }) {
  const { favoriteFile } = useWorkspace()
  return <IconButton icon="star" className={`favorite-button ${file.favorite ? 'is-favorite' : ''}`} label={`${file.favorite ? 'Remove' : 'Add'} ${file.name} ${file.favorite ? 'from' : 'to'} favorites`} aria-pressed={file.favorite} onClick={() => favoriteFile(file.id)} />
}
export function FileCard({ file, list = false }) {
  const { categories } = useWorkspace()
  const category = categories.find(c => c.id === file.categoryId)
  return <article className={`file-card ${list ? 'file-row' : ''}`}>
    <Link to={`/files/${file.id}`} className="file-card-link" aria-label={`Open ${file.name}`}><FileBadge file={file} small={list} /><div className="file-card-copy"><h3 title={file.name}>{file.name}</h3><p>{file.type} <span>·</span> {formatSize(file.size)}</p>{!list && <time dateTime={file.uploadedAt}>{formatDate(file.uploadedAt)}</time>}</div></Link>
    {list && <span className="file-row-category">{category?.name}</span>}{list && <time className="file-row-date" dateTime={file.accessedAt || file.uploadedAt}>{formatDate(file.accessedAt || file.uploadedAt)}</time>}
    <div className="file-card-actions"><FavoriteButton file={file} /><FileActions file={file} /></div>
    {!list && <span className="file-card-category"><span style={{ background: category?.color }} />{category?.name}</span>}
  </article>
}
export function FileCollection({ files, view = 'grid' }) { return <div className={view === 'grid' ? 'file-grid' : 'file-list'}>{files.map(file => <FileCard key={file.id} file={file} list={view === 'list'} />)}</div> }
export function FileResultCard({ file, best = false }) {
  const { downloadFile } = useWorkspace()
  return <article className="file-result"><div className="result-top"><FileBadge file={file} small /><div><h3 title={file.name}>{file.name}</h3><p>{file.type} · {formatDate(file.uploadedAt)} · {formatSize(file.size)}</p></div>{best && <span className="match-badge">Best match</span>}</div><p className="result-description">{file.description}</p><div className="result-actions"><Link className="button button-soft" to={`/files/${file.id}`}>Open <Icon name="external" size={14} /></Link><Button variant="soft" onClick={() => downloadFile(file)}>Download <Icon name="download" size={14} /></Button></div></article>
}

export function Modal({ title, children, onClose, className = '' }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close() }, [])
  return <dialog ref={ref} className={`modal ${className}`} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose() }} onClick={event => { if (event.target === ref.current) onClose() }}><div className="modal-heading"><h2 id={titleId}>{title}</h2><IconButton icon="close" label="Close dialog" onClick={onClose} /></div>{children}</dialog>
}
export function GlobalModals() {
  const { modal, setModal, files, renameFile, deleteFile, createCategory, clearChats } = useWorkspace()
  const { pathname, navigate } = useRouter()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { setError(''); setValue(modal?.type === 'rename' ? files.find(f => f.id === modal.fileId)?.name || '' : '') }, [modal])
  if (!modal) return null
  const file = files.find(f => f.id === modal.fileId)
  const submit = async event => {
    event.preventDefault()
    try {
      if (modal.type === 'rename') await renameFile(file.id, value)
      if (modal.type === 'category') createCategory(value)
      if (modal.type === 'delete') { await deleteFile(file.id); if (pathname === `/files/${file.id}`) navigate('/files') }
      if (modal.type === 'clear-chats') { clearChats(); navigate('/chat') }
    } catch (error) { setError(error.message) }
  }
  const title = { rename: 'Rename file', delete: 'Delete file?', category: 'Create category', 'clear-chats': 'Clear file conversations?' }[modal.type]
  return <Modal title={title} onClose={() => setModal(null)}><form onSubmit={submit}>{['rename', 'category'].includes(modal.type) ? <label className="field-label">{modal.type === 'rename' ? 'Filename' : 'Category name'}<input autoFocus required maxLength={modal.type === 'rename' ? 180 : 40} value={value} onChange={event => setValue(event.target.value)} /></label> : <p className="modal-description">{modal.type === 'delete' ? `Remove “${file?.name}” from your account? The source file on your device is unaffected.` : 'This removes saved file conversations and their AI replies from your account. Your files and live chats will stay available.'}</p>}{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button variant={['delete', 'clear-chats'].includes(modal.type) ? 'danger' : 'primary'} type="submit">{modal.type === 'rename' ? 'Save name' : modal.type === 'category' ? 'Create category' : modal.type === 'delete' ? 'Delete file' : 'Clear conversations'}</Button></div></form></Modal>
}
