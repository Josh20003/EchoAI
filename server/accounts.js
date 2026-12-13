import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'

const stretch = promisify(scrypt)
const derive = (password, salt) => stretch(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
const digest = value => createHash('sha256').update(value).digest('hex')
const SESSION_MS = 7 * 86400000
const cookieName = 'echoai_session'
const sessionHash = req => digest(req.headers.cookie?.match(/(?:^|;\s*)echoai_session=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
const cookieOptions = req => ({ httpOnly: true, sameSite: 'strict', secure: req.secure || process.env.NODE_ENV === 'production', path: '/api' })

export function openDatabase(directory) {
  if (directory) mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(directory ? join(directory, 'echoai.sqlite') : ':memory:')
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
  db.exec([
    'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt BLOB NOT NULL, hash BLOB NOT NULL, created INTEGER NOT NULL, state TEXT, revision INTEGER NOT NULL DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)',
    'CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, metadata TEXT NOT NULL, saved INTEGER NOT NULL, created INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS file_owner ON files(owner, saved, created)'
  ].join(';'))
  return db
}

export function accounts(db) {
  const router = express.Router()
  const failures = new Map()
  const dummySalt = randomBytes(16)
  const lookup = db.prepare('SELECT u.id, u.name, u.email, s.expires FROM sessions s JOIN users u ON s.owner=u.id WHERE s.hash=? AND s.expires>?')
  const revoke = db.prepare('DELETE FROM sessions WHERE hash=? OR expires<=?')
  let busy = 0
  function read(req) {
    return lookup.get(sessionHash(req), Date.now()) || null
  }
  function authenticate(req, res, next) {
    const user = read(req)
    if (!user || (req.get('X-Echo-Account') && req.get('X-Echo-Account') !== user.id)) {
      return res.status(401).json({ error: 'Please sign in again.' })
    }
    req.user = user
    next()
  }

  router.use(express.json({ limit: '8kb' }))
  router.get('/session', (req, res) => res.json({ user: read(req) }))
  router.post('/logout', (req, res) => {
    revoke.run(sessionHash(req), Date.now())
    res.clearCookie(cookieName, cookieOptions(req)).status(204).end()
  })
  router.post(['/signup', '/login'], async (req, res) => {
    const registration = req.path === '/signup'
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const password = req.body?.password
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' })
    if (registration && (!name || name.length > 50)) return res.status(400).json({ error: 'Enter a display name of up to 50 characters.' })
    if (typeof password !== 'string' || !password.trim() || password.length > 256 || (registration && [...password].length < 15)) {
      return res.status(400).json({ error: registration ? 'Use a password with 15 to 256 characters.' : 'Enter your password.' })
    }

    const time = Date.now()
    for (const [key, value] of failures) if (value.until <= time) failures.delete(key)
    const keys = ['ip:' + req.ip, 'account:' + email]
    if (busy >= 4 || keys.some((key, i) => (failures.get(key)?.count || 0) >= (i ? 8 : 40))) {
      return res.status(429).set('Retry-After', '60').json({ error: 'Too many attempts. Wait a minute and try again.' })
    }
    busy++
    try {
      const existing = db.prepare('SELECT id, name, email, salt, hash FROM users WHERE email=?').get(email)
      const salt = registration ? randomBytes(16) : existing?.salt || dummySalt
      const hash = await derive(password, salt)
      let id = existing?.id
      if (registration && !existing) {
        id = randomUUID()
        if (!db.prepare('INSERT OR IGNORE INTO users(id,email,name,salt,hash,created) VALUES(?,?,?,?,?,?)').run(id, email, name, salt, hash, time).changes) id = null
      }
      if (registration ? existing || !id : !existing || !timingSafeEqual(hash, existing.hash)) {
        for (const key of keys) {
          const counter = failures.get(key) || { count: 0, until: time + 60000 }
          counter.count++
          failures.set(key, counter)
        }
        return res.status(registration ? 409 : 401).json({ error: registration ? 'Unable to create this account. If you already have one, sign in.' : 'Email or password is incorrect.' })
      }
      failures.delete(keys[1])
      const token = randomBytes(32).toString('hex')
      const expires = Date.now() + SESSION_MS
      revoke.run(sessionHash(req), Date.now())
      db.prepare('INSERT INTO sessions(hash,owner,expires) VALUES(?,?,?)').run(digest(token), id, expires)
      res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: SESSION_MS })
      res.status(registration ? 201 : 200).json({ user: { id, email, name: existing?.name ?? name, expires } })
    } catch {
      res.status(500).json({ error: 'Account service unavailable. Please try again.' })
    } finally { busy-- }
  })
  return { router, authenticate, read }
}
