import React, { useEffect, useRef, useState } from 'react'
import Icon from './icons'
import { useWorkspace } from './store'
import { Link, useRouter } from './router'
import { useSession } from './Session'
import { formatSize } from './library'
import { Button, PageHeading } from './ui'

const sections = [['account', 'user', 'Account'], ['storage', 'database', 'Storage'], ['appearance', 'moon', 'Appearance'], ['privacy', 'shield', 'Privacy'], ['security', 'lock', 'Security']]
function Toggle({ label, description, value, onChange }) { return <label className="preference-row"><span><strong>{label}</strong><small>{description}</small></span><input className="switch-input" type="checkbox" checked={value} onChange={event => onChange(event.target.checked)} /><span className="switch" aria-hidden="true" /></label> }

export default function SettingsPage({ section = 'account' }) {
  const { signOut } = useSession()
  const { navigate } = useRouter()
  useEffect(() => { if (section === 'ai') navigate('/settings/account', true) }, [section])
  const [working, setWorking] = useState(false)
  const { preferences, categories, updatePreferences, used, capacity, storage, notify, setModal, flush, legacy, importLegacy } = useWorkspace()
  const [draft, setDraft] = useState(preferences)
  const photoInput = useRef(null)
  const current = sections.find(item => item[0] === section) || sections[0]
  useEffect(() => setDraft(preferences), [section, preferences])
  const set = (name, value) => setDraft(previous => ({ ...previous, [name]: value }))
  const submit = event => {
    event.preventDefault()
    if (!draft.name.trim()) return notify('Enter a display name.', 'error')
    updatePreferences({ ...draft, name: draft.name.trim() })
  }
  const run = async action => {
    setWorking(true)
    try { await action() } catch (error) { notify(error.message, 'error') }
    finally { setWorking(false) }
  }
  const logout = () => run(async () => {
    await flush().catch(() => {})
    await signOut()
  })
  const photo = event => {
    const file = event.target.files[0]; event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) { notify('Choose a JPG, PNG, or WebP image smaller than 1 MB.', 'error'); return }
    const reader = new FileReader(); reader.onload = () => set('avatar', reader.result); reader.onerror = () => notify('Unable to read this image.', 'error'); reader.readAsDataURL(file)
  }
  return <section className="page-content settings-page">
    <PageHeading title="Settings" subtitle="Manage your account, storage, and preferences." />
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        {sections.map(([id, icon, label]) => <Link to={`/settings/${id}`} key={id} className={current[0] === id ? 'active' : ''} aria-current={current[0] === id ? 'page' : undefined}><Icon name={icon} size={17} />{label}</Link>)}
        <button className="settings-signout" type="button" disabled={working} onClick={logout}>
          <Icon name="logout" size={17} />Sign out
        </button>
      </nav>
      <form className="settings-panel panel" onSubmit={submit}><div className="settings-section-heading"><h2>{current[2]}</h2></div>
    {current[0] === 'account' && <><h3>Profile Information</h3><div className="profile-photo-row">{draft.avatar ? <span className="avatar avatar-large"><img src={draft.avatar} alt="Selected profile" /></span> : <span className="avatar avatar-large"><Icon name="user" size={32} /></span>}<Button variant="secondary" onClick={() => photoInput.current?.click()}>Change Photo</Button>{draft.avatar && <button type="button" className="text-button" onClick={() => set('avatar', '')}>Remove</button>}<input type="file" hidden accept="image/png,image/jpeg,image/webp" ref={photoInput} aria-label="Choose profile photo" onChange={photo} /></div><label className="field-label">Display Name<input value={draft.name} onChange={event => set('name', event.target.value)} required maxLength={50} autoComplete="nickname" /></label><label className="field-label">Email<input type="email" value={draft.email} readOnly autoComplete="email" /></label>
    <p className="settings-help">Use this email to sign in to EchoAI.</p>
    {legacy.length > 0 && <div className="settings-danger-zone"><h3>Previous files on this device</h3><p>Only import if this was your browser workspace. A copy of your uploads will be saved to this account. The originals will stay in this browser.</p><Button variant="secondary" icon="upload" disabled={working} onClick={() => run(importLegacy)}>{working ? 'Working…' : 'Import previous files'}</Button></div>}</>}
    {current[0] === 'storage' && <><h3>Workspace Storage</h3><div className="settings-storage-summary"><strong>{formatSize(used)} <span>{storage === 'r2' ? 'saved in My Files' : 'of ' + formatSize(capacity)}</span></strong>{storage !== 'r2' && <div className="progress-track"><span style={{ width: `${Math.min(100, used / capacity * 100)}%` }} /></div>}<Link className="text-link" to="/storage">View storage overview <Icon name="arrow" size={14} /></Link></div><Toggle label="Automatic organization" description="Group newly added files using their filenames." value={draft.autoOrganize} onChange={value => set('autoOrganize', value)} /><label className="field-label">Default Category<select aria-label="Default Category" value={draft.defaultCategory} onChange={event => set('defaultCategory', event.target.value)}>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><p className="settings-help">{storage === 'r2' ? 'New uploads are stored in a private Cloudflare R2 bucket. Earlier local files remain on the server.' : 'Files are stored on the EchoAI server. Available space depends on the free space on its drive.'}</p></>}
    {current[0] === 'appearance' && <><h3>Make it feel like you.</h3><div className="theme-preview"><Icon name="moon" size={25} /><div><strong>EchoAI Dark</strong><span>A quieter space for your files and ideas.</span></div><span className="ready-status">Active</span></div><fieldset className="accent-options"><legend>Accent Color</legend>{['purple', 'blue'].map(accent => <label key={accent} className={draft.accent === accent ? 'selected' : ''}><input type="radio" name="accent" value={accent} checked={draft.accent === accent} onChange={() => set('accent', accent)} /><span className={`accent-swatch swatch-${accent}`} />{accent === 'purple' ? 'Purple' : 'Blue'}</label>)}</fieldset><Toggle label="Reduce motion" description="Use quieter transitions and stop decorative animations." value={draft.reduceMotion} onChange={value => set('reduceMotion', value)} /></>}
    {current[0] === 'privacy' && <><h3>Your workspace, your choices.</h3><Toggle label="Remember file conversations" description="Save file conversations and AI replies to your account between visits." value={draft.rememberChats} onChange={value => set('rememberChats', value)} /><Toggle label="Remember file activity" description="Use opened-file timestamps in your Recent Files view." value={draft.trackActivity} onChange={value => set('trackActivity', value)} /><div className="privacy-information"><Icon name="shield" size={24} /><h3>Your data in EchoAI</h3><p>{storage === 'r2' ? 'New uploads go to private Cloudflare R2 storage. Your account and extracted text stay on the EchoAI server.' : 'Your account and uploads are stored on the EchoAI server.'} Connected folders stay in this tab until you save a file to My Files. AI questions send conversation text and relevant document excerpts to the configured AI provider. Office exports, image to PDF and PDF to JPG use iLovePDF. Conversions between Office formats use a temporary iLovePDF export. PDF to Office runs on the EchoAI server.</p></div></>}
    {current[0] === 'security' && <><h3>Session Management</h3><div className="session-card"><Icon name="lock" size={22} /><div><strong>This browser</strong><p>Signed in as {preferences.email}</p></div><span className="ready-status">Current</span></div><p className="settings-help">Sign out when you finish using a shared device. Sessions expire after seven days.</p><div className="settings-danger-zone"><h3>File Conversation History</h3><p>Remove saved file conversations from your account.</p><Button variant="danger" icon="trash" onClick={() => setModal({ type: 'clear-chats' })}>Clear file conversations</Button></div></>}
    {current[0] !== 'security' && <div className="settings-save-row"><span><Icon name="shield" size={14} />Account preferences</span><Button type="submit" icon="check">Save Changes</Button></div>}</form></div></section>
}
