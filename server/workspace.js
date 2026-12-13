import express from 'express'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, statfs, unlink } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import { convertPDFLocally } from './local-conversions.js'

const MAX_BYTES = 100 * 1024 ** 2
const types = new Set('PDF DOC DOCX XLS XLSX PPT PPTX TXT MD CSV JPG JPEG PNG WEBP SVG ZIP'.split(' '))
const cleanName = name => typeof name === 'string' && name.trim().length <= 255 && !/[<>:"/\\|?*\x00-\x1f]/.test(name) ? name.trim() : ''
const load = row => JSON.parse(row.metadata)

export function workspaceRoutes(db, directory, storage) {
  const router = express.Router()
  const metadata = db.prepare('SELECT metadata FROM files WHERE owner=? AND id=?')
  const lookup = req => metadata.get(req.user.id, req.params.id)
  const pathFor = (owner, id) => join(directory, 'files', owner, id + '.bin')
  const saved = db.prepare('SELECT metadata FROM files WHERE owner=? AND saved=1 ORDER BY created DESC, rowid DESC')
  let activeUploads = 0

  router.get('/workspace', async (req, res, next) => {
    try {
      const stats = await statfs(directory)
      const row = db.prepare('SELECT state, revision FROM users WHERE id=?').get(req.user.id)
      const files = saved.all(req.user.id).map(load)
      const canImport = db.prepare('SELECT id FROM users ORDER BY created, rowid LIMIT 1').get()?.id === req.user.id
      res.json({ ...JSON.parse(row.state), revision: row.revision, canImport, files, freeBytes: stats.bavail * stats.bsize, storage: storage ? 'r2' : 'local' })
    } catch (error) { next(error) }
  })

  router.put('/workspace', express.json({ limit: '12mb' }), (req, res) => {
    const { categories, conversations, preferences, revision } = req.body || {}
    const name = preferences?.name?.trim?.()
    if (!Number.isSafeInteger(revision) || !Array.isArray(categories) || !Array.isArray(conversations) || !name || name.length > 50) {
      return res.status(400).json({ error: 'Invalid workspace data.' })
    }
    const state = JSON.stringify({ categories, conversations, preferences: { ...preferences, name, email: req.user.email } })
    const result = db.prepare('UPDATE users SET state=?, name=?, revision=revision+1 WHERE id=? AND revision=?').run(state, name, req.user.id, revision)
    if (!result.changes) return res.status(409).json({ error: 'This workspace was updated in another tab. Reload before editing again.' })
    res.json({ revision: revision + 1 })
  })

  router.post('/files', async (req, res) => {
    const name = cleanName(req.query.name)
    const type = name.split('.').pop().toUpperCase()
    const convertedFrom = cleanName(req.query.from)
    if (!name.includes('.') || !types.has(type) || (!convertedFrom && type === 'ZIP') || !req.is('application/octet-stream')) {
      return res.status(400).json({ error: 'Choose a supported file with a valid filename.' })
    }
    if (Number(req.get('content-length')) > MAX_BYTES) return res.status(413).json({ error: 'Maximum file size is 100 MB.' })
    if (activeUploads >= 6) return res.status(429).json({ error: 'Several uploads are in progress. Retry this file shortly.' })
    activeUploads++
    const owner = req.user.id
    const id = randomUUID()
    const path = pathFor(owner, id)
    let size = 0, stored = false, remote = false
    try {
      await mkdir(join(directory, 'files', owner), { recursive: true, mode: 0o700 })
      const limit = new Transform({ transform(chunk, _encoding, done) {
        size += chunk.length
        done(size > MAX_BYTES ? new Error('File too large') : null, chunk)
      } })
      await pipeline(req, limit, createWriteStream(path, { flags: 'wx', mode: 0o600 }))
      if (!size) return res.status(400).json({ error: 'This file is empty.' })
      let text = '', pages = null
      if (['TXT','MD','CSV'].includes(type)) text = (await readFile(path, 'utf8')).slice(0, 100000)
      const office = ['DOCX', 'XLSX', 'PPTX'].includes(type)
      if ((type === 'PDF' && size <= 30 * 1024 ** 2) || (office && size <= 12 * 1024 ** 2)) {
        try {
          const result = await convertPDFLocally({ bytes: await readFile(path), filename: name, toolId: office ? 'extract-office' : 'extract-text' }, { timeoutMs: 30000 })
          text = result.bytes.toString('utf8')
          pages = result.pages
        } catch { /* Keep unreadable, scanned and protected documents available to download. */ }
      }
      if (res.destroyed) return
      const file = {
        id, name, type, size, storage: storage ? 'r2' : 'local', uploadedAt: new Date().toISOString(), accessedAt: null, status: 'ready',
        categoryId: typeof req.query.category === 'string' ? req.query.category.slice(0, 64) : 'others',
        text, pages, favorite: false, tags: convertedFrom ? ['Converted'] : [],
        description: convertedFrom ? 'Converted from ' + convertedFrom : text.replace(/\s+/g, ' ').slice(0, 145),
        ...(convertedFrom && { convertedFrom, conversionProvider: String(req.query.provider || '').slice(0, 64), conversionNote: String(req.query.note || '').slice(0, 500) })
      }
      if (storage) {
        await storage.put(owner, id, path, size)
        remote = true
        if (res.destroyed) return
      }
      db.prepare('INSERT INTO files(id, owner, metadata, saved, created) VALUES(?,?,?,?,?)').run(id, owner, JSON.stringify(file), convertedFrom && req.query.save !== 'true' ? 0 : 1, Date.now())
      stored = true
      res.status(201).json({ file })
    } catch {
      if (!res.destroyed) res.status(size > MAX_BYTES ? 413 : 500).json({ error: storage ? 'Unable to store the file. Check the R2 connection and server disk space.' : 'Unable to store the file. Check available disk space and retry.' })
    } finally {
      if (remote && !stored) await storage.remove(owner, id).catch(() => {})
      if (!stored || remote) await unlink(path).catch(() => {})
      activeUploads--
    }
  })

  router.get('/files/:id', async (req, res) => {
    const row = lookup(req)
    if (!row) return res.status(404).json({ error: 'File not found.' })
    res.set({ 'Content-Disposition': 'attachment', 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/octet-stream' })
    if (load(row).storage === 'r2') {
      try { await storage.send(req.user.id, req.params.id, res) }
      catch { if (!res.headersSent) res.status(503).json({ error: 'Unable to retrieve this file from R2.' }) }
      return
    }
    res.sendFile(pathFor(req.user.id, req.params.id), { dotfiles: 'allow', cacheControl: false }, error => {
      if (error && !res.headersSent) res.status(404).json({ error: 'File unavailable.' })
    })
  })

  router.patch('/files/:id', express.json({ limit: '4kb' }), (req, res) => {
    const row = lookup(req)
    if (!row) return res.status(404).json({ error: 'File not found.' })
    const file = load(row)
    const { name, favorite, opened, save } = req.body || {}
    if (name !== undefined) {
      if (!cleanName(name) || !name.toUpperCase().endsWith('.' + file.type)) return res.status(400).json({ error: 'Invalid filename.' })
      file.name = cleanName(name)
    }
    if (typeof favorite === 'boolean') file.favorite = favorite
    if (opened === true) file.accessedAt = new Date().toISOString()
    db.prepare('UPDATE files SET metadata=?, saved=MAX(saved,?) WHERE owner=? AND id=?').run(JSON.stringify(file), save === true ? 1 : 0, req.user.id, file.id)
    res.json({ file })
  })

  router.delete('/files/:id', async (req, res, next) => {
    const row = lookup(req)
    if (!row) return res.status(404).json({ error: 'File not found.' })
    try {
      if (load(row).storage === 'r2') await storage.remove(req.user.id, req.params.id)
      else await unlink(pathFor(req.user.id, req.params.id)).catch(error => { if (error.code !== 'ENOENT') throw error })
      db.prepare('DELETE FROM files WHERE owner=? AND id=?').run(req.user.id, req.params.id)
      res.status(204).end()
    } catch (error) { next(error) }
  })
  return router
}
