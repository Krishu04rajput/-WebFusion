import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('boots prepared Debian and runs a command inside the x64 guest', async ({ page }) => {
  test.skip(!existsSync('public/emulator/x64-debian.wasm'), 'Run scripts/x64-linux-fixture.sh')
  test.setTimeout(240_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Engines', exact: true }).click()
  await page.getByRole('button', { name: 'Boot Debian x64' }).click()
  const output = page.getByLabel('Debian serial output')
  await expect(output).toContainText(/root@[^\n]*[#$]/, { timeout: 200_000 })
  await page.getByLabel('Debian shell command').fill('uname -m')
  await page.getByRole('button', { name: 'Send command' }).click()
  await expect(output).toContainText(/\nx86_64\s*\n/, { timeout: 20_000 })
  await page.getByRole('button', { name: 'Stop Debian' }).click()
  await expect(page.getByRole('button', { name: 'Boot Debian x64' })).toBeEnabled()
})

test('reports a missing optional runtime image and releases the slot', async ({ page }) => {
  await page.route(/x64-debian(?:-[0-9]+)?[.]wasm$/, route => route.fulfill({ status: 404 }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Engines', exact: true }).click()
  await page.getByRole('button', { name: 'Boot Debian x64' }).click()
  await expect(page.getByRole('region', { name: 'Experimental x64 Linux' }).getByRole('status')).toContainText('runtime asset is unavailable')
  await expect(page.getByRole('button', { name: 'Boot Debian x64' })).toBeEnabled()
})
