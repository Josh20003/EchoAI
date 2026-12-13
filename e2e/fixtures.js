import { test as base, expect } from '@playwright/test'
import express from 'express'
import { once } from 'node:events'
import { basename, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'
import { createApp, readAIConfig } from '../server/app.js'
import { readConversionConfig } from '../server/conversions.js'
import { createDemoFiles, createConversations } from '../scripts/test-fixtures/library.js'

export { expect }

export const guestTest = base.extend({
  site: [async ({ baseURL }, use) => {
    const directory = mkdtempSync(join(tmpdir(), 'echoai-site-'))
    const api = createApp({ directory, storage: null, config: readAIConfig({}), conversionConfig: readConversionConfig({}), origins: [baseURL] })
    const { db } = api.locals
    const app = express()
    app.use((req, res, next) => req.path.startsWith('/api/') ? api(req, res) : next())
    app.use(express.static(resolve('dist')))
    app.get('*', (_req, res) => res.sendFile(resolve('dist/index.html')))
    const server = app.listen(Number(new URL(baseURL).port), '127.0.0.1')
    await once(server, 'listening')
    try {
      await use({ directory, db })
    } finally {
      server.closeAllConnections()
      await new Promise(resolve => server.close(resolve))
      db.close()
      rmSync(directory, { recursive: true, force: true, maxRetries: 3 })
    }
  }, { auto: true }]
})

export const test = guestTest.extend({
  page: async ({ page, site }, use) => {
    const response = await page.request.post('/api/auth/signup', { data: { name: 'Josh', email: 'fixture@example.test', password: 'a test account password' } })
    expect(response.status()).toBe(201)
    const { user } = await response.json()
    site.db.prepare('UPDATE users SET state=? WHERE id=?').run(JSON.stringify({ conversations: createConversations() }), user.id)
    const dir = join(site.directory, 'files', user.id)
    mkdirSync(dir, { recursive: true })
    for (const file of createDemoFiles()) {
      copyFileSync(join('scripts/test-fixtures/data', basename(file.asset)), join(dir, file.id + '.bin'))
      site.db.prepare('INSERT INTO files(id,owner,metadata,saved,created) VALUES(?,?,?,1,?)').run(file.id, user.id, JSON.stringify(file), Date.parse(file.uploadedAt))
    }
    await use(page)
  }
})
