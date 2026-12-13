import { test, expect } from './fixtures.js'
import { readFileSync } from 'node:fs'
import { zipSync } from 'fflate'

const pdf = readFileSync('scripts/test-fixtures/data/proposal.pdf')
const docx = 'scripts/test-fixtures/data/resume.docx'
test.beforeEach(async ({ page }) => {
  page.uiErrors = []
  page.on('pageerror', error => page.uiErrors.push(error.message))
})
test.afterEach(async ({ page }) => { expect(page.uiErrors).toEqual([]) })
async function attach(page) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Files', exact: true }).click()
  await (await chooser).setFiles(docx)
}
async function fakeConversion(page, handler) {
  await page.route('**/api/conversions/word-to-pdf?*', handler || (route => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'X-Output-Filename': 'Resume.pdf' }, body: pdf })))
}

test('an attached conversion request delivers a real downloadable result directly in chat', async ({ page }) => {
  let posts = 0, aiCalls = 0
  await fakeConversion(page, async route => {
    posts++
    expect(route.request().postDataBuffer().subarray(0, 4).toString('hex')).toBe('504b0304')
    expect(route.request().url()).toContain('filename=resume.docx')
    await route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'X-Output-Filename': 'Resume.pdf' }, body: pdf })
  })
  await page.route('**/api/chat', route => { aiCalls++; return route.fulfill({ status: 500, json: { error: 'Conversion should use its own tool.' } }) })
  await page.goto('/chat')
  await attach(page)
  await page.getByLabel('Your message').fill('Convert this Word file to PDF')
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  await expect(page.locator('.conversion-result')).toContainText('Resume.pdf')
  expect(posts).toBe(1)
  expect(aiCalls).toBe(0)
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('Resume.pdf')
  expect(readFileSync(await download.path())).toEqual(pdf)
  await page.getByRole('button', { name: 'Save to My Files', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved to My Files', exact: true })).toBeDisabled()
  await page.reload()
  await expect(page.locator('.conversion-result')).toContainText('Resume.pdf')
  await page.getByRole('button', { name: 'View file' }).click()
  await expect(page.locator('.conversion-preview canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Hide preview' }).click()
  await page.getByRole('link', { name: 'My Files', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Resume.pdf', exact: true })).toBeVisible()
  expect(posts).toBe(1)
})

test('the user can name a library file and receive the conversion without leaving chat', async ({ page }) => {
  let posts = 0
  await fakeConversion(page, route => { posts++; return route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'X-Output-Filename': 'Resume.pdf' }, body: pdf }) })
  await page.goto('/chat')
  await page.getByLabel('Your message').fill('Convert Resume.docx to PDF')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.locator('.conversion-result')).toContainText('Resume.pdf')
  expect(posts).toBe(1)
  await expect(page).toHaveURL(/\/chat\?conversation=/)
})

test('conversion asks for a missing format and accepts the short follow-up answer', async ({ page }) => {
  let posts = 0
  await fakeConversion(page, route => { posts++; return route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'X-Output-Filename': 'Resume.pdf' }, body: pdf }) })
  await page.goto('/chat')
  await attach(page)
  await page.getByLabel('Your message').fill('convert this file')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.getByRole('log')).toContainText('What format should I convert it to?')
  expect(posts).toBe(0)
  await page.getByLabel('Your message').fill('PDF')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.locator('.conversion-result')).toContainText('Resume.pdf')
  expect(posts).toBe(1)
})

test('missing provider credentials and mismatched formats do not create fake downloads', async ({ page }) => {
  let posts = 0
  await fakeConversion(page, route => { posts++; return route.fulfill({ status: 503, json: { error: 'iLovePDF is not connected yet.' } }) })
  await page.goto('/chat')
  await page.getByLabel('Your message').fill('Convert Resume.docx to PDF')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.getByRole('log')).toContainText('File conversion is not connected yet')
  await expect(page.locator('.conversion-result')).toHaveCount(0)
  await page.getByLabel('Your message').fill('Convert Resume.docx to JPG')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.getByRole('log')).toContainText('convert Resume.docx directly to JPG')
  expect(posts).toBe(1)
  await expect(page.locator('.conversion-result')).toHaveCount(0)
})

test('conversion results and attachments fit the mobile chat', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await fakeConversion(page)
  await page.goto('/chat')
  await attach(page)
  await page.getByLabel('Your message').fill('convert this to PDF')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.getByRole('button', { name: 'Download PDF', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'View file' }).click()
  await expect(page.locator('.conversion-preview canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.locator('.conversion-preview')).toBeInViewport({ ratio: .95 })
  await page.screenshot({ path: 'artifacts/ui/converted-pdf-mobile.png', animations: 'disabled' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await expect(page).toHaveURL(/\/chat\?conversation=/)
})

test('a converted PDF can be converted again directly from the chat result', async ({ page }) => {
  await fakeConversion(page)
  const jpeg = await (async () => {
    await page.goto('/chat')
    return Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 10; canvas.height = 10
      const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0, 0, 10, 10)
      return canvas.toDataURL('image/jpeg').split(',')[1]
    }), 'base64')
  })()
  let secondRequest = 0
  await page.route('**/api/conversions/pdf-to-jpg?*', route => {
    secondRequest++
    expect(route.request().postDataBuffer().subarray(0, 5).toString()).toBe('%PDF-')
    return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'X-Output-Filename': 'Resume.jpg' }, body: jpeg })
  })
  await page.getByLabel('Your message').fill('Convert Resume.docx to PDF')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.locator('.conversion-result')).toHaveCount(1)
  await page.getByLabel('Your message').fill('Now convert it to JPG')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.locator('.conversion-result')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Download JPG', exact: true })).toBeVisible()
  const result = page.locator('.conversion-result').last()
  await result.getByRole('button', { name: 'View file' }).click()
  await expect.poll(() => result.locator('.conversion-preview img').evaluate(img => img.naturalWidth)).toBe(10)
  expect(secondRequest).toBe(1)
})

test('image archives can be paged through in chat without extracting unrelated files', async ({ page }) => {
  const image = readFileSync('public/crystal-ball-logo.png')
  const zip = zipSync({ 'page-1.png': image, 'page-2.png': image, 'info.txt': Buffer.from('Ignored') })
  await page.route('**/api/conversions/pdf-to-jpg?*', route => route.fulfill({
    contentType: 'application/zip', headers: { 'X-Output-Filename': 'pages.zip' }, body: Buffer.from(zip)
  }))
  await page.goto('/chat')
  await page.getByLabel('Attach files', { exact: true }).setInputFiles('scripts/test-fixtures/data/proposal.pdf')
  await page.getByLabel('Your message').fill('Convert this PDF to JPG')
  await page.getByLabel('Your message').press('Enter')
  await page.getByRole('button', { name: 'View file' }).click()
  const preview = page.locator('.conversion-preview')
  await expect(preview).toContainText('Image 1 of 2')
  await preview.getByRole('button', { name: 'Next page' }).click()
  await expect(preview).toContainText('Image 2 of 2')
  await expect.poll(() => preview.getByRole('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Download ZIP' })).toBeEnabled()
})

test('an unreadable conversion keeps the original download action and chat usable', async ({ page }) => {
  await fakeConversion(page, route => route.fulfill({ contentType: 'application/pdf', body: 'invalid' }))
  await page.goto('/chat')
  await attach(page)
  await page.getByLabel('Your message').fill('Convert this Word file to PDF')
  await page.getByLabel('Your message').press('Enter')
  await page.getByRole('button', { name: 'View file' }).click()
  await expect(page.locator('.conversion-preview')).toContainText('Preview unavailable')
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeEnabled()
  await page.getByRole('button', { name: 'Hide preview' }).click()
  await expect(page.getByLabel('Your message')).toBeEditable()
})
