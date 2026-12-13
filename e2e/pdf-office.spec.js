import { test, expect } from './fixtures.js'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'

for (const [format, extension, member, expected] of [
  ['Word', 'DOCX', 'word/document.xml', 'Project Proposal'],
  ['Excel', 'XLSX', 'xl/workbook.xml', 'Page 3'],
  ['PowerPoint', 'PPTX', 'ppt/slides/slide3.xml', '<p:pic>'],
]) test(`PDF to ${format} performs a real local conversion and downloads it directly in chat`, async ({ page }) => {
  const errors = []
  let remoteConversions = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (request.url().includes('/api/conversions/') && /word-to-pdf|pdf-to-jpg/.test(request.url())) remoteConversions++ })
  await page.goto('/chat')
  const selecting = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Files', exact: true }).click()
  await (await selecting).setFiles('scripts/test-fixtures/data/proposal.pdf')
  await page.getByLabel('Your message').fill(`Convert this PDF to ${format}`)
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  const result = page.locator('.conversion-result')
  await expect(result).toContainText(`proposal.${extension.toLowerCase()}`)
  await expect(result).toContainText('EchoAI local converter')
  await expect(result).not.toContainText('with iLovePDF')
  if (format === 'PowerPoint') await expect(result).toContainText('Text inside those images is not editable')
  await result.getByRole('button', { name: 'View file' }).click()
  const preview = result.locator('.conversion-preview')
  if (format === 'Word') await expect(preview).toContainText('Project Proposal')
  if (format === 'Excel') {
    await expect(preview.getByRole('table')).toContainText('Project Proposal')
    await preview.getByRole('button', { name: 'Next page' }).click()
    await expect(preview).toContainText('Sheet 2 of 3')
  }
  if (format === 'PowerPoint') {
    await expect(preview).toContainText('Slide 1 of 3')
    await expect.poll(() => preview.getByRole('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(100)
    await preview.getByRole('button', { name: 'Next page' }).click()
    await expect(preview).toContainText('Slide 2 of 3')
    await expect.poll(() => preview.getByRole('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(100)
  }
  await result.getByRole('button', { name: 'Hide preview' }).click()
  await expect(preview).toHaveCount(0)
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: `Download ${extension}`, exact: true }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe(`proposal.${extension.toLowerCase()}`)
  const files = unzipSync(readFileSync(await download.path()))
  expect(strFromU8(files[member])).toContain(expected)
  await page.getByRole('button', { name: 'Save to My Files', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved to My Files', exact: true })).toBeDisabled()
  await page.reload()
  await expect(result).toContainText('EchoAI local converter')
  expect(remoteConversions).toBe(0)
  expect(errors).toEqual([])
})
