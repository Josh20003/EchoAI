import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './icons'
import { Avatar, BrandLogo, GlobalModals, IconButton } from './ui'
import { useWorkspace } from './store'
import { useSession } from './Session'
import { Link, useRouter } from './router'
import WorkspaceBackground from './WorkspaceBackground'
import MagicBento from '../components/MagicBento'
import useSystemReducedMotion from './useSystemReducedMotion'
import BranchedMenu from '../components/BranchedMenu'
import ConversationMenu from './ConversationMenu'
import '../styles/SidebarBranches.css'

const nav = [['/files', 'file', 'My Files'], ['/recent', 'clock', 'Recent'], ['/favorites', 'star', 'Favorites'], ['/categories', 'layers', 'Categories']]
export default function AppLayout({ children }) {
  const { pathname, search, navigate } = useRouter()
  const { user, newGuestChat } = useSession()
  const { preferences, conversations, createConversation, toggleConversationPin, deleteConversation, toast, setToast, savingError } = useWorkspace()
  const systemReducedMotion = useSystemReducedMotion()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [contextMenu, setContextMenu] = useState(null)
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 700px)').matches)
  const sidebarRef = useRef(null)
  const menuTrigger = useRef(null)
  const openConversationMenu = useCallback((event, id) => {
    event.preventDefault()
    menuTrigger.current = event.currentTarget
    const bounds = event.currentTarget.getBoundingClientRect()
    const anchored = event.type === 'keydown' || event.type === 'click'
    setContextMenu({ id, x: anchored ? bounds.left : event.clientX, y: anchored ? bounds.bottom + 5 : event.clientY })
  }, [])
  const closeConversationMenu = useCallback((restoreFocus = false) => {
    setContextMenu(null)
    if (restoreFocus && menuTrigger.current?.isConnected) menuTrigger.current.focus()
  }, [])
  useEffect(() => { closeConversationMenu() }, [pathname, search.toString(), collapsed, mobileOpen, closeConversationMenu])
  useEffect(() => {
    if (contextMenu && !conversations.some(conversation => conversation.id === contextMenu.id)) closeConversationMenu()
  }, [conversations, contextMenu, closeConversationMenu])
  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)')
    const update = event => { setIsMobile(event.matches); if (!event.matches) setMobileOpen(false) }
    media.addEventListener('change', update); return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => { setMobileOpen(false) }, [pathname, search.toString()])
  useEffect(() => {
    if (!mobileOpen) return
    const previous = document.activeElement
    sidebarRef.current?.querySelector('.mobile-close')?.focus()
    const close = event => {
      if (event.key === 'Escape') { setMobileOpen(false); return }
      if (event.key === 'Tab') {
        const elements = Array.from(sidebarRef.current?.querySelectorAll('a,button,[tabindex="0"]') || []).filter(element => element.offsetParent !== null && !element.closest('[inert],[hidden],[aria-hidden="true"]'))
        if (event.shiftKey && document.activeElement === elements[0]) { event.preventDefault(); elements.at(-1)?.focus() }
        else if (!event.shiftKey && document.activeElement === elements.at(-1)) { event.preventDefault(); elements[0]?.focus() }
      }
    }
    document.addEventListener('keydown', close); return () => { document.removeEventListener('keydown', close); previous?.focus() }
  }, [mobileOpen])
  const newChat = () => {
    if (!user) return newGuestChat()
    const id = createConversation()
    navigate(`/chat?conversation=${id}`)
    setMobileOpen(false)
  }
  const matchedNav = nav.findIndex(([to]) => pathname.startsWith(to))
  const conversationId = pathname === '/chat' ? search.get('conversation') : null
  const activeValue = pathname === '/chat' || pathname === '/' ? conversationId ? `conversation:${conversationId}` : 'new-chat' : matchedNav >= 0 ? nav[matchedNav][0] : ''
  const menuItems = useMemo(() => {
    const recent = user ? conversations.filter(conversation => !conversation.pinned) : []
    const visible = [...conversations.filter(conversation => conversation.pinned), ...recent.slice(0, showAll ? undefined : 3)]
    const current = conversations.find(conversation => conversation.id === conversationId)
    if (current && !visible.some(conversation => conversation.id === current.id)) visible.push(current)
    return [
      { value: 'workspace', label: 'Workspace', icon: <Icon name="layers" size={16} />, children: [
        { value: 'new-chat', label: 'New Chat', icon: <Icon name="chat" size={16} /> },
        ...nav.map(([href, icon, label]) => ({ value: href, href, label, icon: <Icon name={icon} size={16} /> })),
      ] },
      { value: 'conversations', label: 'Recent Conversations', icon: <Icon name="clock" size={16} />, emptyLabel: user ? 'Your conversations will appear here.' : 'Sign in to keep your conversations.', children: [
        ...visible.map(conversation => ({
          value: `conversation:${conversation.id}`, href: `/chat?conversation=${encodeURIComponent(conversation.id)}`, label: conversation.title,
          icon: <Icon name="chat" size={14} />, live: conversation.mode === 'live', pinned: conversation.pinned,
          onContextMenu: event => openConversationMenu(event, conversation.id), menuOpen: contextMenu?.id === conversation.id,
          actions: <>
            <button type="button" className="conversation-pin" aria-label={`${conversation.pinned ? 'Unpin' : 'Pin'} ${conversation.title}`} title={conversation.pinned ? 'Unpin conversation' : 'Pin conversation'} aria-pressed={Boolean(conversation.pinned)} onClick={() => toggleConversationPin(conversation.id)}><Icon name="pin" size={13} /></button>
            <button type="button" className="conversation-more" aria-label={`Options for ${conversation.title}`} title="Conversation options" aria-haspopup="menu" aria-expanded={contextMenu?.id === conversation.id} aria-controls={contextMenu?.id === conversation.id ? 'conversation-actions-menu' : undefined} onClick={event => openConversationMenu(event, conversation.id)}><Icon name="more" size={14} /></button>
          </>,
        })),
        ...(recent.length > 3 ? [{ value: 'history-more', label: showAll ? 'Show less' : 'More', icon: <Icon name="more" size={16} /> }] : []),
      ] },
    ]
  }, [user, conversations, conversationId, showAll, openConversationMenu, contextMenu?.id])
  const menuConversation = contextMenu && conversations.find(conversation => conversation.id === contextMenu.id)
  const selectMenuItem = (value, item) => {
    if (value === 'new-chat') newChat()
    else if (value === 'history-more') setShowAll(previous => !previous)
    else if (item.href) { navigate(item.href); setMobileOpen(false) }
  }
  return <MagicBento glowColor="#F4F8FF" disableAnimations={preferences.reduceMotion || systemReducedMotion}><WorkspaceBackground reduceMotion={preferences.reduceMotion} /><div className={`workspace-shell ${collapsed ? 'sidebar-collapsed' : ''} ${preferences.reduceMotion ? 'reduce-motion' : ''}`} data-accent={preferences.accent}>
    <a className="skip-link" href="#workspace-main">Skip to workspace</a>
    <header className="mobile-header"><IconButton icon="menu" id="sidebar-toggle" label="Open navigation" aria-expanded={mobileOpen} aria-controls="workspace-sidebar" onClick={() => setMobileOpen(!mobileOpen)} /><Link to="/chat" className="brand" aria-label="EchoAI home"><BrandLogo />EchoAI</Link>{!user && <Link className="mobile-auth" to="/login">Sign in</Link>}</header>
    {mobileOpen && <button className="sidebar-scrim" aria-label="Dismiss navigation overlay" onClick={() => setMobileOpen(false)} />}
    <aside ref={sidebarRef} className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`} id="workspace-sidebar" aria-label="Workspace navigation" inert={isMobile && !mobileOpen ? '' : undefined} aria-hidden={isMobile && !mobileOpen ? true : undefined}>
      <div className="sidebar-brand">
        <Link to="/chat" className="brand" aria-label="EchoAI home"><BrandLogo /><span className="sidebar-label">EchoAI</span></Link>
        <IconButton icon="chevronsRight" aria-controls="workspace-sidebar" label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="desktop-collapse" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)} />
        <IconButton icon="close" label="Close navigation" className="mobile-close" onClick={() => setMobileOpen(false)} />
      </div>
      <BranchedMenu items={menuItems} defaultOpen={[0, 1]} defaultActive={activeValue} activeValue={activeValue} onSelect={selectMenuItem} compact={collapsed && !isMobile} ariaLabel="Workspace pages and conversations" width={260} rowHeight={isMobile ? 40 : 36} indent={31} trunk={10} radius={8} fontSize={12} lineColor="#606875" color="#e3e9f2" accentColor="#ffffff" drawDuration={systemReducedMotion || preferences.reduceMotion ? 0 : 400} foldDuration={systemReducedMotion || preferences.reduceMotion ? 0 : 300} className="workspace-branched" />
      <div className="sidebar-bottom">
        {user ? <Link to="/settings/account" className="profile-link" title="Account settings"><Avatar /><div className="sidebar-label"><strong>{preferences.name}</strong><span>{preferences.email}</span></div><Icon name="settings" size={17} className="sidebar-label" /></Link> :
          <div className="sidebar-auth">
            <Link to="/login" aria-label="Sign in" title="Sign in"><Icon name="user" size={17} /><span className="sidebar-label">Sign in</span></Link>
            <Link to="/signup" aria-label="Create account" title="Create account"><Icon name="plus" size={17} /><span className="sidebar-label">Create account</span></Link>
          </div>}
      </div>
    </aside>
    <main className="workspace-main" id="workspace-main" tabIndex={-1}><div className="route-view" key={pathname}>{children}</div></main>
    <GlobalModals />
    {savingError && <div className="toast toast-error" role="alert">Changes not saved. {savingError}</div>}
    {menuConversation && <ConversationMenu target={contextMenu} conversation={menuConversation} onClose={closeConversationMenu} reduceMotion={preferences.reduceMotion || systemReducedMotion} onPin={() => { toggleConversationPin(menuConversation.id); closeConversationMenu(true) }} onDelete={() => { deleteConversation(menuConversation.id); closeConversationMenu(); if (menuConversation.id === conversationId) navigate('/chat', true); document.getElementById('workspace-main')?.focus() }} />}
    {toast && <div className={`toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'}><Icon name={toast.kind === 'error' ? 'info' : 'check'} size={18} /><span>{toast.message}</span><IconButton icon="close" label="Dismiss notification" onClick={() => setToast(null)} /></div>}
  </div></MagicBento>
}
