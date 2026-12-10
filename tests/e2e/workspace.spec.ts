import { expect, test } from '@playwright/test'

test('keeps mobile within viewport and reports detected capabilities', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByText('WebAssembly')).toBeVisible()
  await expect(page.getByText('Guest networking')).toBeVisible()
})

test('rejects invalid local ISO, then retains profile after reload', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Import ISO file').setInputFiles({
    name: 'broken.iso', mimeType: 'application/octet-stream', buffer: Buffer.from('bad'),
  })
  await expect(page.getByRole('alert')).toContainText('truncated')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Local DOS')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await expect(page.getByRole('cell', { name: 'Local DOS' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Local DOS')).toBeVisible()
})

test('boots FreeDOS, measures execution, and coordinates guest use across tabs', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('FreeDOS lab')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles('tests/fixtures/FD14LIVE.iso')
  await expect(page.getByLabel('Boot media').locator('option:checked')).toHaveText('FD14LIVE.iso', { timeout: 30_000 })
  await page.getByRole('button', { name: 'Create profile' }).click()
  await expect(page.getByRole('cell', { name: 'FreeDOS lab' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  const display = page.getByLabel('Guest display')
  await expect(display).toContainText(/FreeDOS/i, { timeout: 45000 })
  await display.focus()
  await expect(display).toContainText(/Live Environment/i, { timeout: 15000 })
  await page.keyboard.press('Enter')
  await expect(display).toContainText(/[A-Z]:\\[^>\n]*>/, { timeout: 25000 })
  await page.keyboard.type('echo webcore-boot-ok', { delay: 40 })
  await page.keyboard.press('Enter')
  await expect(display).toContainText(/webcore-boot-ok[^]*webcore-boot-ok/i)
  await page.getByRole('button', { name: 'Performance' }).click()
  await expect(page.getByLabel('Guest instruction rate')).toHaveText(/\d.*instructions\/s/)
  await page.getByRole('button', { name: 'Overview' }).click()
  await page.getByRole('button', { name: 'Console' }).click()
  let competingTab
  if (await page.evaluate(() => Boolean(navigator.locks))) {
    competingTab = await context.newPage()
    await competingTab.goto('/')
    await competingTab.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(competingTab.getByLabel('Machine console').getByRole('status')).toContainText('Another WEBCORE tab')
    await page.bringToFront()
  }
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible()
  await page.getByRole('button', { name: 'Resume' }).click()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(display).toContainText(/Welcome to FreeDOS 1.4/, { timeout: 45000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(display).toBeHidden()
  if (competingTab) {
    await competingTab.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(competingTab.getByLabel('Guest display')).toContainText(/Welcome to FreeDOS 1.4/, { timeout: 45000 })
  }
})
