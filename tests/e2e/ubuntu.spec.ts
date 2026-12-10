import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('runs Ubuntu Base 26.04.1 userspace in the x64 guest', async ({ page }) => {
  test.skip(!existsSync('public/emulator/ubuntu-shell-26.04.1-amd64.bin'), 'Prepare the Ubuntu fixture')
  test.setTimeout(950_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Run x64 Linux', exact: true }).click()
  await page.getByLabel('Linux distribution').selectOption('Ubuntu')
  await page.getByRole('button', { name: 'Boot Ubuntu x64' }).click()
  await expect(page.getByText('Ubuntu 26.04.1 LTS shell ready', { exact: true })).toBeVisible({ timeout: 920_000 })
  const output = page.getByLabel('Debian serial output')
  await expect(output).toContainText('PRETTY_NAME="Ubuntu 26.04.1 LTS"')
  await page.getByLabel('Debian shell command').fill('dpkg --print-architecture')
  await page.getByRole('button', { name: 'Send command' }).click()
  await expect(output).toContainText(/\namd64\s*\n/)
  await page.getByRole('button', { name: 'Stop Ubuntu' }).click()
})
