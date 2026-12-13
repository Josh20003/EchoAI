import React from 'react'
import { Router, useRouter } from './workspace/router'
import Session from './workspace/Session'
import AppLayout from './workspace/Layout'
import ChatPage from './workspace/ChatPage'
import { CategoriesPage, LibraryPage, RecentPage } from './workspace/LibraryPages'
import FilePage from './workspace/FilePage'
import UploadPage from './workspace/UploadPage'
import StoragePage from './workspace/StoragePage'
import SettingsPage from './workspace/SettingsPage'
import { Button, EmptyState } from './workspace/ui'
import './styles/Workspace.css'
import './styles/Glass.css'

function Application() {
  const { pathname, navigate } = useRouter()
  let page
  if (pathname === '/chat' || pathname === '/') page = <ChatPage />
  else if (pathname === '/files') page = <LibraryPage />
  else if (pathname.startsWith('/files/')) page = <FilePage fileId={pathname.split('/')[2]} />
  else if (pathname === '/recent') page = <RecentPage />
  else if (pathname === '/favorites') page = <LibraryPage favorites />
  else if (pathname === '/categories') page = <CategoriesPage />
  else if (pathname.startsWith('/categories/')) page = <LibraryPage categoryId={pathname.split('/')[2]} />
  else if (pathname === '/upload') page = <UploadPage />
  else if (pathname === '/storage') page = <StoragePage />
  else if (pathname === '/settings' || pathname.startsWith('/settings/')) page = <SettingsPage section={pathname.split('/')[2] || 'account'} />
  else page = <section className="page-content"><EmptyState title="This page wandered off." description="Let’s get you back to your workspace." action={<Button onClick={() => navigate('/chat')}>Back to EchoAI</Button>} /></section>
  return <AppLayout>{page}</AppLayout>
}
export default function App() { return <Router><Session><Application /></Session></Router> }
