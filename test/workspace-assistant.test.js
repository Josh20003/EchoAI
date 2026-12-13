import assert from 'node:assert/strict'
import { test } from 'node:test'
import { workspaceReply } from '../src/workspace/assistant.js'
import { createDemoFiles } from '../scripts/test-fixtures/library.js'
import { defaultPreferences } from '../src/workspace/library.js'

const now = new Date('2026-12-12T10:00:00Z')
const local = { id: 'added', name: 'My new document.pdf', type: 'PDF', uploadedAt: '2026-12-12T09:00:00Z', sample: false, text: '', tags: [] }
const reply = (query, files, history = []) => workspaceReply(query, history, files, defaultPreferences, now)

test('the reported new-PDF question lists actual added files instead of searching its words', () => {
  const files = [...createDemoFiles(now), local, { ...local, id: 'earlier', name: 'Earlier.pdf', uploadedAt: '2026-12-11T09:00:00Z' }, { ...local, id: 'word', name: 'Notes.docx', type: 'DOCX' }]
  const answer = reply('what are the new pdf provided to you', files)
  assert.deepEqual(answer.fileIds, ['added', 'earlier'])
  assert.match(answer.message, /2 added PDFs/)
  assert.ok(answer.message.indexOf('My new document.pdf') < answer.message.indexOf('Earlier.pdf'))
  assert.ok(!answer.message.includes('(sample)'))
})

test('an empty added-file list does not substitute sample documents', () => {
  const answer = reply('Which PDFs did I upload?', createDemoFiles(now))
  assert.match(answer.message, /no added PDF files/)
  assert.equal(answer.fileIds, undefined)
})

test('inventory totals include all matches while cards are limited and date filters use Singapore time', () => {
  const files = Array.from({ length: 7 }, (_, index) => ({ ...local, id: `file-${index}`, name: `File ${index}.pdf` }))
  const all = reply('How many PDFs have I uploaded?', files)
  assert.match(all.message, /7 added PDFs/)
  assert.equal(all.fileIds.length, 5)
  const midnight = { ...local, id: 'midnight', uploadedAt: '2026-12-11T17:00:00Z' }
  assert.deepEqual(reply('show PDFs uploaded today', [midnight, { ...local, id: 'yesterday', uploadedAt: '2026-12-11T15:00:00Z' }]).fileIds, ['midnight'])
})

test('topic search and explicit filenames remain file queries while general questions reach AI', () => {
  const files = createDemoFiles(now)
  const matches = reply('Find documents about database architecture', files).fileIds
  assert.equal(matches[0], 'database-architecture')
  assert.ok(matches.includes('database-design'))
  assert.deepEqual(reply('Show Project Proposal.pdf', files).fileIds, ['proposal'])
  for (const query of ['Why is the sky blue?', 'Explain how a PDF works', 'Hello from the new UI', 'Can you help me study?']) assert.equal(reply(query, files), null)
})

test('a PDF whose contents have not been extracted never produces an invented summary', () => {
  const answer = reply('Summarize My new document.pdf', [local])
  assert.match(answer.message, /contents have not been extracted/)
  assert.deepEqual(answer.fileIds, ['added'])
})

test('new converted PDFs return their real download cards even before saving to My Files', () => {
  const converted = { ...local, id: 'converted', name: 'Resume.pdf', convertedFrom: 'Resume.docx' }
  const answer = reply('what are the latest PDFs', [converted])
  assert.deepEqual(answer.fileIds, [])
  assert.deepEqual(answer.convertedFiles, [converted])
})
