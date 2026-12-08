import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'

for (const preset of [
  { file: 'TinyCore-11.0.iso', name: 'Tiny Core Linux 11.0', ram: '256', order: 'auto' },
  { file: 'Android-x86-4.4.iso', name: 'Android-x86 4.4', ram: '512', order: 'cdrom' },
]) {
  const path = `tests/fixtures/${preset.file}`
  test(`recognizes and applies the ${preset.name} live ISO preset`, async ({ page }) => {
    test.skip(!existsSync(path), 'Compatibility ISO is supplied locally')
    await page.goto('/')
    await page.getByRole('button', { name: 'New machine' }).click()
    await page.getByLabel('Machine name').fill(preset.name)
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(path)
    await page.getByRole('button', { name: 'Use suggested preset' }).click({ timeout: 75_000 })
    await expect(page.getByLabel('Operating system')).toHaveValue(preset.name)
    await expect(page.getByLabel('Memory', { exact: true })).toHaveValue(preset.ram)
    await expect(page.getByLabel('Guest networking')).toHaveValue('off')
    await expect(page.getByLabel('Boot order')).toHaveValue(preset.order)
    await page.getByRole('button', { name: 'Create profile' }).click()
    await expect(page.getByRole('row').filter({ hasText: preset.name })).toContainText(`${preset.ram} MiB`)
  })
}

test('starts the Tiny Core kernel from the hybrid IDE image', async ({ page }) => {
  const path = 'tests/fixtures/TinyCore-11.0.iso'
  test.skip(!existsSync(path), 'Compatibility ISO is supplied locally')
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Tiny Core VGA')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(path)
  await page.getByRole('button', { name: 'Use suggested preset' }).click({ timeout: 75_000 })
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  const display = page.getByLabel('Guest display')
  await expect(display).toContainText('Booting the kernel', { timeout: 75_000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(display).toBeHidden()
})
