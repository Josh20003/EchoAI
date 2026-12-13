import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { request } from '../services/account'
import { useRouter } from './router'
import { WorkspaceProvider } from './store'
const AccountPage = React.lazy(() => import('./AccountPage'))

const SessionContext = createContext(null)
export const useSession = () => useContext(SessionContext)
const broadcast = () => {
  try { localStorage.setItem('echoai.sessionEvent', crypto.randomUUID()) } catch { /* Focus checks also refresh the session. */ }
}
function destination(value) {
  return /^\/(?:chat|files|favorites|recent|categories|settings|upload|storage)(?:[/?]|$)/.test(value) && !value.includes('\\') ? value : '/chat'
}

export default function Session({ children }) {
  const { pathname, search, navigate } = useRouter()
  const [session, setSession] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const pendingDraft = useRef('')
  const [guestSession, setGuestSession] = useState(0)
  const newGuestChat = () => setGuestSession(previous => previous + 1)
  const user = session?.user
  const publicHome = (pathname === '/' || pathname === '/chat') && !search.has('conversation')
  const accountPage = ['/login', '/signup', '/signin'].includes(pathname)
  const loginPath = '/login?next=' + encodeURIComponent(pathname + window.location.search)

  const expire = () => {
    pendingDraft.current = ''
    setSession({ user: null })
    navigate('/chat', true)
  }
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const { user } = await request('auth/session', { signal })
        const initial = user ? await request('workspace', { user, signal }) : null
        if (!signal.aborted) { setError(''); setSession({ user, initial }) }
      } catch (cause) {
        if (!signal.aborted) { setSession({ user: null }); setError(cause.message) }
      }
    }
    load()
    return () => controller.abort()
  }, [retry])
  useEffect(() => {
    if (!session) return
    if (!user && !accountPage && !publicHome) navigate(loginPath, true)
    else if (user && accountPage) navigate(destination(search.get('next')), true)
  }, [session, pathname, search.toString()])
  useEffect(() => {
    if (!session) return
    const timer = user ? setTimeout(expire, Math.max(0, user.expires - Date.now())) : null
    const changed = event => {
      if (event.key === 'echoai.sessionEvent') window.location.reload()
    }
    const verify = async () => {
      try {
        const status = await request('auth/session')
        if (status.user?.id !== user?.id) window.location.reload()
      } catch { /* An unavailable server will surface on the next request. */ }
    }
    window.addEventListener('storage', changed)
    window.addEventListener('echoai:expire', expire)
    window.addEventListener('focus', verify)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('storage', changed)
      window.removeEventListener('echoai:expire', expire)
      window.removeEventListener('focus', verify)
    }
  }, [session])
  const signIn = async (mode, data) => {
    const { user } = await request('auth/' + mode, { method: 'POST', data })
    const initial = await request('workspace', { user })
    setError('')
    setSession({ user, initial })
    navigate(destination(search.get('next')), true)
    broadcast()
  }
  const signOut = async () => {
    await request('auth/logout', { method: 'POST' })
    expire()
    broadcast()
  }
  const requireAccount = (draft = '') => {
    pendingDraft.current = draft
    navigate('/login')
  }
  if (!session) return <div className="session-loading" role="status">Opening EchoAI…</div>
  if (!user && (accountPage || !publicHome)) return <React.Suspense fallback={<div className="session-loading" role="status">Opening EchoAI...</div>}><AccountPage key={pathname} signup={pathname === '/signup'} signIn={signIn} connectionError={error} retry={() => setRetry(value => value + 1)} /></React.Suspense>
  return <SessionContext.Provider value={{ user, signOut, requireAccount, pendingDraft, newGuestChat }}>
    <WorkspaceProvider key={user?.id || 'guest-' + guestSession} user={user} initial={session.initial}>{children}</WorkspaceProvider>
  </SessionContext.Provider>
}
