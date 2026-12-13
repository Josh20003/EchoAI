import React, { createContext, useContext, useEffect, useState } from 'react'
const RouterContext = createContext(null)

export function Router({ children }) {
  const [location, setLocation] = useState(() => window.location.pathname + window.location.search)
  useEffect(() => {
    if (window.location.pathname === '/') { window.history.replaceState({}, '', '/chat'); setLocation('/chat') }
    const update = () => setLocation(window.location.pathname + window.location.search)
    window.addEventListener('popstate', update)
    return () => window.removeEventListener('popstate', update)
  }, [])
  const navigate = (to, replace = false) => {
    window.history[replace ? 'replaceState' : 'pushState']({}, '', to)
    setLocation(window.location.pathname + window.location.search)
  }
  return <RouterContext.Provider value={{ pathname: location.split('?')[0], search: new URLSearchParams(location.split('?')[1] || ''), navigate }}>{children}</RouterContext.Provider>
}
export const useRouter = () => useContext(RouterContext)
export function Link({ to, children, onClick, ...props }) {
  const { navigate } = useRouter()
  return <a href={to} onClick={event => { onClick?.(event); if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(to) } }} {...props}>{children}</a>
}
