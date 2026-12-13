import { test, expect } from './fixtures.js'

test('GooeyNav filters files across the library, favorites and categories with keyboard selection', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/files')
  const group = page.getByRole('radiogroup', { name: 'Filter by file type' })
  await expect(group.getByRole('radio')).toHaveCount(8)
  await expect(group).toHaveCSS('height', '28px')
  await expect(group).toHaveCSS('font-size', '11px')
  await group.getByRole('radio', { name: 'PDF', exact: true }).click()
  await expect(group.getByRole('radio', { name: 'PDF', exact: true })).toBeChecked()
  await expect(page.locator('.file-card')).toHaveCount(6)
  expect(await page.locator('.file-card h3').allTextContents()).toEqual(expect.arrayContaining(['Project Proposal.pdf']))
  expect((await page.locator('.file-card h3').allTextContents()).every(name => name.endsWith('.pdf'))).toBeTruthy()
  await page.keyboard.press('ArrowRight')
  await expect(group.getByRole('radio', { name: 'DOCX', exact: true })).toBeChecked()
  await expect(page.locator('.file-card')).toHaveCount(2)
  await page.keyboard.press('End')
  await expect(group.getByRole('radio', { name: 'Other', exact: true })).toBeChecked()
  await expect(page.getByRole('heading', { name: 'No matching files' })).toBeVisible()
  await page.keyboard.press('Home')
  await expect(group.getByRole('radio', { name: 'All Files', exact: true })).toBeFocused()
  await expect(page.locator('.file-card')).toHaveCount(8)
  await page.goto('/favorites')
  await group.getByRole('radio', { name: 'PDF', exact: true }).click()
  expect((await page.locator('.file-card h3').allTextContents()).every(name => name.endsWith('.pdf'))).toBeTruthy()
  await page.screenshot({ path: 'artifacts/ui/gooey-file-filters.png', animations: 'disabled' })
  await page.goto('/categories/projects')
  await group.getByRole('radio', { name: 'Images', exact: true }).click()
  await expect(page.locator('.file-card h3')).toHaveText('UI Mockups.svg')
  expect(errors).toEqual([])
})

test('the gooey animation settles, stops drawing and respects a changed motion preference', async ({ page }) => {
  await page.addInitScript(() => {
    window.gooeyDraws = 0
    const draw = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      if (this.canvas.classList.contains('gooey-nav__canvas')) window.gooeyDraws++
      return draw.apply(this, args)
    }
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/files')
  const stage = page.locator('.workspace-file-types .gooey-nav__stage')
  await expect(stage).toHaveAttribute('data-renderer', 'webgl')
  await expect(stage.locator('.gooey-nav__list--active')).toHaveCount(0)
  expect(await stage.locator('canvas').evaluate(canvas => canvas.width * canvas.height)).toBeLessThan(60000)
  await page.getByRole('radio', { name: 'PDF', exact: true }).click()
  await expect(stage).toHaveAttribute('data-animating', 'true')
  await expect(stage).toHaveAttribute('data-animating', 'false')
  // Change direction while the droplets are in flight. Results should update
  // before the animation settles and track the last click.
  await stage.evaluate(async element => {
    const filters = element.querySelectorAll('[role="radio"]')
    for (const index of [5, 1, 4, 0, 2]) {
      filters[index].click()
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
  })
  await expect(page.getByRole('radio', { name: 'DOCX', exact: true })).toBeChecked()
  await expect(page.locator('.file-card')).toHaveCount(2)
  await expect(stage).toHaveAttribute('data-animating', 'false')
  const count = await page.evaluate(() => gooeyDraws)
  await page.waitForTimeout(150)
  expect(await page.evaluate(() => gooeyDraws)).toBe(count)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.workspace-file-types')).toHaveAttribute('data-reduced-motion', '')
  await page.getByRole('radio', { name: 'XLSX', exact: true }).click()
  await expect(page.locator('.file-card h3')).toHaveText('Financial Report.xlsx')
  await expect(stage).toHaveAttribute('data-animating', 'false')
})

test.describe('GooeyNav on touch screens', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('file filters wrap, respond to taps and do not overflow the page', async ({ page }) => {
    await page.goto('/files')
    await page.getByRole('radio', { name: 'Images', exact: true }).tap()
    await expect(page.getByRole('radio', { name: 'Images', exact: true })).toBeChecked()
    await expect(page.getByRole('radio', { name: 'Images', exact: true })).toHaveCSS('height', '36px')
    await expect(page.locator('.file-card h3')).toHaveText('UI Mockups.svg')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    expect(await page.locator('.workspace-main').evaluate(element => element.scrollWidth <= element.clientWidth)).toBeTruthy()
    expect(await page.locator('.library-page').evaluate(element => element.scrollWidth <= element.clientWidth)).toBeTruthy()
    await page.screenshot({ path: 'artifacts/ui/gooey-file-filters-mobile.png', animations: 'disabled' })
    await page.getByRole('radio', { name: 'All Files', exact: true }).tap()
    await expect(page.locator('.file-card')).toHaveCount(8)
  })
})
