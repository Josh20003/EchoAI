import { test, guestTest, expect } from './fixtures.js'
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'

const pdf = 'scripts/test-fixtures/data/proposal.pdf'
const field = page => page.getByLabel('Your message')
async function message(page, text) {
  await field(page).fill(text)
  await field(page).press('Enter')
}
const attach = async (page, file) => {
  await page.getByLabel('Attach files', { exact: true }).setInputFiles(file)
  await expect(page.locator('.attachment-question')).toContainText('What should I do with this file?')
}
function watch(page) {
  const requests = []
  page.on('request', req => {
    if (req.method() === 'POST') requests.push(new URL(req.url()).pathname)
  })
  return requests
}

for (const [role, run] of [['guest', guestTest], ['signed-in user', test]]) {
  run(`${role} can change a PowerPoint to Word request to “okay to pdf” without reattaching`, async ({ page }) => {
    const requests = watch(page)
    const original = readFileSync('scripts/test-fixtures/data/presentation.pptx')
    const output = readFileSync(pdf)
    const name = 'Faculty Workload Planner.pptx'
    let sent
    await page.route('**/api/conversions/powerpoint-to-word?*', route => route.fulfill({
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      body: readFileSync('scripts/test-fixtures/data/resume.docx')
    }))
    await page.route('**/api/conversions/powerpoint-to-pdf?*', route => {
      sent = route.request().postDataBuffer()
      return route.fulfill({ contentType: 'application/pdf', body: output })
    })
    await page.goto('/chat')
    await attach(page, { name, mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: original })
    await field(page).press('Enter')
    await expect(page.getByRole('log')).toContainText('What should I do with this file?')
    await message(page, 'convert it to docx')
    await expect(page.getByRole('log')).toContainText('Faculty Workload Planner.docx')
    expect(requests).toEqual(['/api/conversions/powerpoint-to-word'])
    await message(page, 'okay to pdf')
    const result = page.locator('.conversion-result').last()
    await expect(result).toContainText('Faculty Workload Planner.pdf')
    const chat = page.url()
    await result.getByRole('button', { name: 'View file' }).click()
    const preview = result.getByRole('region', { name: 'Preview of Faculty Workload Planner.pdf' })
    const canvas = preview.locator('canvas')
    await expect(canvas).toBeVisible()
    await expect(preview).toContainText('Page 1 of 3')
    const rendered = () => canvas.evaluate(el => el.toDataURL())
    const firstPage = await rendered()
    await expect(result.getByRole('button', { name: 'Hide preview' })).toBeInViewport()
    await expect(preview).toBeInViewport({ ratio: .95 })
    if (role === 'signed-in user') await page.screenshot({ path: 'artifacts/ui/converted-pdf.png', animations: 'disabled' })
    await preview.getByRole('button', { name: 'Next page' }).click()
    await expect(preview).toContainText('Page 2 of 3')
    await expect(canvas).toBeVisible()
    expect(await rendered() !== firstPage).toBe(true)
    await preview.getByRole('button', { name: 'Zoom in' }).click()
    await expect(preview.getByRole('button', { name: 'Fit to width' })).toHaveText('125%')
    await preview.getByRole('button', { name: 'Zoom in' }).press('Escape')
    await expect(preview).toHaveCount(0)
    await expect(result.getByRole('button', { name: 'View file' })).toBeFocused()
    await expect(page).toHaveURL(chat)
    expect(requests).toEqual(['/api/conversions/powerpoint-to-word', '/api/conversions/powerpoint-to-pdf'])
    expect(sent.equals(original)).toBe(true)
    const saving = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download PDF' }).click()
    const download = await saving
    expect(download.suggestedFilename()).toBe('Faculty Workload Planner.pdf')
    expect(readFileSync(await download.path()).equals(output)).toBe(true)
  })
}

guestTest('format corrections work after a mismatch and after a successful conversion from the same attachment', async ({ page }) => {
  const requests = watch(page)
  await page.goto('/chat')
  await attach(page, pdf)
  await message(page, 'convert it to PDF')
  await expect(page.getByRole('log')).toContainText('Choose JPG, Word, Excel or PowerPoint')
  expect(requests).toEqual([])
  for (const [reply, type] of [['okay to Word', 'DOCX'], ['Excel instead', 'XLSX'], ['Yes, as a PowerPoint presentation', 'PPTX']]) {
    await message(page, reply)
    await expect(page.getByRole('button', { name: 'Download ' + type })).toBeVisible({ timeout: 10000 })
  }
  expect(requests).toEqual(['/api/conversions/pdf-to-word', '/api/conversions/pdf-to-excel', '/api/conversions/pdf-to-powerpoint'])
  await message(page, 'okay to PDF')
  await expect(page.locator('.turn-assistant').last()).toContainText('Choose JPG, Word, Excel or PowerPoint')
  await expect(page.getByRole('button', { name: 'Convert to Excel' })).toBeVisible()
  await message(page, 'to Excel instead')
  await expect(page.getByRole('button', { name: 'Download XLSX' })).toHaveCount(2, { timeout: 10000 })
  expect(requests.at(-1)).toEqual('/api/conversions/pdf-to-excel')
})

guestTest('guests can convert and download without chat, accounts, file storage or history', async ({ page, site }) => {
  const requests = watch(page)
  await page.goto('/chat')
  await expect(page.getByRole('heading', { name: 'PDF to Office' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Connect folder' })).toHaveCount(0)
  await page.screenshot({ path: 'artifacts/ui/guest-home.png' })
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /PDF to Office/ }).click()
  await (await chooser).setFiles(pdf)
  await expect(page.locator('.attachment-question')).toContainText('What should I do')
  await expect(page.getByRole('button', { name: 'Save to My Files' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByRole('log')).toContainText('What should I do with this file?')
  expect(requests).toEqual([])
  await message(page, 'Word')
  await expect(page.getByRole('button', { name: 'Download DOCX' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save to My Files' })).toHaveCount(0)
  await expect(page).toHaveURL(/\/chat$/)
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download DOCX' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('proposal.docx')
  const archive = unzipSync(readFileSync(await download.path()))
  expect(strFromU8(archive['word/document.xml'])).toContain('Project Proposal')
  await message(page, 'What is the weather?')
  await expect(page.getByText(/Guests can convert files here/)).toBeVisible()
  await expect(page.locator('.conversion-result')).toHaveCount(1)
  expect(requests).toEqual(['/api/conversions/pdf-to-word'])
  expect(site.db.prepare('SELECT count(*) AS n FROM files').get().n).toBe(0)
  expect(site.db.prepare('SELECT count(*) AS n FROM users').get().n).toBe(0)
  await page.getByRole('button', { name: 'New Chat', exact: true }).click()
  await expect(page.locator('.conversion-result')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Welcome to EchoAI' })).toBeVisible()
})

guestTest('guests can start with a conversion request and finish it by attaching a PDF', async ({ page }) => {
  const requests = watch(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/chat')
  await message(page, 'convert a PDF to Excel')
  await expect(page.getByRole('log')).toContainText('Attach a file')
  await attach(page, pdf)
  await page.screenshot({ path: 'artifacts/ui/guest-options-mobile.png' })
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByRole('button', { name: 'Download XLSX' })).toBeVisible()
  expect(requests).toEqual(['/api/conversions/pdf-to-excel'])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome to EchoAI' })).toBeVisible()
  await expect(page.locator('.conversion-result')).toHaveCount(0)
})

test('attachment-only messages wait for an explicit save and accept the follow-up in chat', async ({ page }) => {
  const requests = watch(page)
  await page.goto('/chat')
  const file = { name: 'private-check.txt', mimeType: 'text/plain', buffer: Buffer.from('sensitive example') }
  await attach(page, file)
  await field(page).press('Enter')
  await expect(page.getByRole('log')).toContainText('What should I do with this file?')
  await message(page, "don't save it")
  await expect(page.locator('.turn-assistant')).toHaveCount(2)
  expect(requests).toEqual([])
  const initial = await (await page.request.get('/api/workspace')).json()
  expect(JSON.stringify(initial)).not.toContain(file.name)
  await message(page, 'save it to my files')
  await expect(page.getByRole('log')).toContainText('Saved 1 of 1 files to My Files.')
  expect(requests).toEqual(['/api/files'])
  const stored = await (await page.request.get('/api/workspace')).json()
  expect(stored.files.filter(item => item.name === file.name)).toHaveLength(1)
})

test('chat attachments can be discarded and are kept out of the upload queue', async ({ page }) => {
  const requests = watch(page)
  await page.goto('/chat')
  await attach(page, pdf)
  await page.screenshot({ path: 'artifacts/ui/attachment-choices.png' })
  await expect(page.getByRole('button', { name: 'Convert to Word' })).toBeVisible()
  await page.locator('.attachment-actions').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('log')).toContainText('Attachment removed')
  await attach(page, pdf)
  await page.getByRole('link', { name: 'My Files', exact: true }).click()
  await page.getByText('Upload Files', { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Add files', exact: true })).toBeDisabled()
  await expect(page.locator('.upload-row')).toHaveCount(0)
  expect(requests).toEqual([])
})

test('choosing conversion keeps both files out of storage until the result is explicitly saved', async ({ page }) => {
  const requests = watch(page)
  await page.goto('/chat')
  await attach(page, pdf)
  await page.getByRole('button', { name: 'Convert to Word' }).click()
  await expect(page.locator('.conversion-result')).toContainText('proposal.docx')
  expect(requests).toEqual(['/api/conversions/pdf-to-word'])
  await page.locator('.conversion-result').getByRole('button', { name: 'Save to My Files' }).click()
  await expect(page.getByRole('button', { name: 'Saved to My Files' })).toBeDisabled()
  expect(requests).toEqual(['/api/conversions/pdf-to-word', '/api/files'])
  const added = (await (await page.request.get('/api/workspace')).json()).files
  expect(added.filter(item => !item.sample).map(item => item.name)).toEqual(['proposal.docx'])
})
