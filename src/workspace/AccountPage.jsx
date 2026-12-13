import React, { useState } from 'react'
import { Link, useRouter } from './router'
import Icon from './icons'
import { BrandLogo } from './ui'
import WorkspaceBackground from './WorkspaceBackground'
import CrystalizedBall from '../components/CrystalizedBall'
import useSystemReducedMotion from './useSystemReducedMotion'

export default function AccountPage({ signup, signIn, connectionError, retry }) {
  const { search } = useRouter()
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reduced = useSystemReducedMotion()
  const next = search.has('next') ? '?next=' + encodeURIComponent(search.get('next')) : ''
  const submit = async event => {
    event.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(event.currentTarget))
    if (signup && !data.name.trim()) return setError('Enter your display name.')
    if (signup && [...data.password].length < 15) return setError('Use at least 15 characters for your password.')
    setBusy(true)
    setError('')
    try { await signIn(signup ? 'signup' : 'login', data) }
    catch (cause) { setError(cause.message); setBusy(false) }
  }
  return <div className="account-page">
    <WorkspaceBackground />
    <header className="account-header">
      <Link className="brand" to="/chat" aria-label="EchoAI home"><BrandLogo />EchoAI</Link>
      <Link className="account-back" to="/chat"><Icon name="back" size={16} />Back to home</Link>
    </header>
    <main className="account-main">
      <section className="account-glass" aria-labelledby="account-title">
        <div className="account-orb" aria-hidden="true">
          <CrystalizedBall preset="nebula" color="#A8C5FF" size={0.7} particleCount={1100} speed={0.6} maxFps={30} interactive={false} paused={reduced} intro={false} />
        </div>
        <h1 id="account-title">{signup ? 'Create your account' : 'Welcome back'}</h1>
        <p>{signup ? 'Get started with your own EchoAI workspace.' : 'Sign in to your EchoAI workspace.'}</p>
        <form onSubmit={submit} aria-label={signup ? 'Create account' : 'Sign in'}>
          {signup && <div><label htmlFor="account-name">Display name</label><div className="account-input">
            <Icon name="user" size={18} /><input id="account-name" required name="name" maxLength={50} autoComplete="nickname" placeholder="Your name" />
          </div></div>}
          <div><label htmlFor="account-email">Email address</label><div className="account-input">
            <Icon name="mail" size={18} /><input id="account-email" type="email" name="email" required maxLength={254} autoComplete="username" placeholder="you@example.com" />
          </div></div>
          <div><label htmlFor="account-password">Password</label><div className="account-input">
            <Icon name="lock" size={18} /><input id="account-password" name="password" type={visible ? 'text' : 'password'} required maxLength={256} autoComplete={signup ? 'new-password' : 'current-password'} placeholder={signup ? 'Choose a password' : 'Enter your password'} aria-describedby={signup ? 'password-help' : undefined} />
            <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(value => !value)}><Icon name={visible ? 'eyeOff' : 'eye'} size={18} /></button>
          </div>{signup && <small id="password-help">Use at least 15 characters. A short phrase works well.</small>}</div>
          {(error || connectionError) && <div role="alert" className="account-error">{error || connectionError} {connectionError && <button type="button" onClick={retry}>Reconnect</button>}</div>}
          <button type="submit" className="account-submit" disabled={busy}>{busy ? signup ? 'Creating account…' : 'Signing in…' : signup ? 'Create account' : 'Sign in'}<Icon name="arrow" size={17} /></button>
        </form>
        <footer>{signup ? 'Already have an account?' : 'New to EchoAI?'} <Link to={(signup ? '/login' : '/signup') + next}>{signup ? 'Sign in' : 'Create account'}</Link></footer>
      </section>
    </main>
  </div>
}
