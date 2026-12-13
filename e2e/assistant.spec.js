import { test, expect } from './fixtures.js'
import { readFileSync } from 'node:fs'

test('the exact new-PDF question finds a real added PDF and survives reload in an existing conversation', async ({ page }) => {
  let aiCalls = 0
  await page.route('**/api/chat', route => { aiCalls++; return route.fulfill({ status: 500, json: { error: 'File inventory should be answered locally.' } }) })
  await page.goto('/upload')
  await page.getByLabel('Choose files to upload').setInputFiles({ name: 'My uploaded proposal.pdf', mimeType: 'application/pdf', buffer: readFileSync('scripts/test-fixtures/data/proposal.pdf') })
  await page.getByRole('button', { name: 'Add 1 file', exact: true }).click()
  await expect(page.locator('.upload-ready')).toHaveCount(1)
  await page.goto('/chat?conversation=demo-project')
  await page.getByLabel('Your message').fill('what are the new pdf provided to you')
  await page.getByLabel('Your message').press('Enter')
  const answer = page.locator('.turn-assistant').last()
  await expect(answer).toContainText('1 added PDF')
  await expect(answer.locator('.file-result')).toContainText('My uploaded proposal.pdf')
  await expect(answer).not.toContainText('couldn’t find')
  await page.reload()
  await expect(page.locator('.turn-assistant').last()).toContainText('1 added PDF')
  expect(aiCalls).toBe(0)
})

test('ordinary questions in an existing default file conversation call the AI and show honest failures', async ({ page }) => {
  const requests = []
  await page.route('**/api/chat', route => {
    requests.push(route.request().postDataJSON())
    return requests.length === 1 ? route.fulfill({ json: { choices: [{ message: { content: 'I can help you study. Which subject?' } }] } }) : route.fulfill({ status: 429, json: { error: 'The free AI service is at its usage limit. Please wait and try again.' } })
  })
  await page.goto('/chat?conversation=demo-project')
  await page.getByLabel('Your message').fill('Can you help me study?')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.getByRole('log')).toContainText('I can help you study. Which subject?')
  expect(requests[0].messages.at(-1)).toEqual({ role: 'user', content: 'Can you help me study?' })
  await page.getByLabel('Your message').fill('Mathematics please')
  await page.getByLabel('Your message').press('Enter')
  await expect(page.getByRole('log')).toContainText('The free AI service is at its usage limit.')
  expect(requests[1].messages).toContainEqual({ role: 'assistant', content: 'I can help you study. Which subject?' })
})
