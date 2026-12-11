import { expect, test } from '@playwright/test'
test('boots Iceberg to VGA with the original saved settings', async ({ page }) => {
  const fixture = process.env.WEBCORE_ICEBERG_ISO
  test.skip(!fixture, 'Supply the Iceberg compatibility ISO using WEBCORE_ICEBERG_ISO')
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Iceberg')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(fixture!)
  await expect(page.getByLabel('Boot media').locator('option:checked')).toHaveText(/iceberg/i)
  await page.getByLabel('Memory', { exact: true }).selectOption('32')
  await page.getByLabel('Virtual hard disk').selectOption('64')
  await expect(page.getByLabel('Execution engine')).toHaveValue('auto')
  await expect(page.getByLabel('Boot order')).toHaveValue('auto')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.reload()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText('Guest RAM · 64 MiB for this boot · 32 MiB saved in the profile')).toBeVisible()
  const display = page.getByLabel('Guest display')
  const canvas = display.locator('canvas')
  await expect(canvas).toBeVisible({ timeout: 12000 })
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const pixel = element.getContext('2d')?.getImageData(0, 0, 1, 1).data
    return Boolean(pixel && pixel[2] > pixel[1] && pixel[1] > pixel[0] && pixel[0] > 0)
  })).toBe(true)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})

test('Auto boots BIOS media that has no recognized checksum', async ({ page }) => {
  const fixture = process.env.WEBCORE_ICEBERG_ISO
  test.skip(!fixture, 'Supply the Iceberg compatibility ISO using WEBCORE_ICEBERG_ISO')
  const { readFile } = await import('node:fs/promises')
  const bytes = await readFile(fixture!)
  // The ISO system area precedes all descriptors and is unused by this El Torito boot.
  bytes[32767] ^= 1
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Generic BIOS guest')
  await page.getByLabel('Operating system').selectOption('Other 32-bit x86')
  await page.getByLabel('Memory', { exact: true }).selectOption('64')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({
    name: 'generic.iso', mimeType: 'application/x-iso9660-image', buffer: bytes,
  })
  await expect(page.getByText(/guest architecture is unknown and boot compatibility is unverified/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Use suggested preset' })).toHaveCount(0)
  await expect(page.getByLabel('Execution engine')).toHaveValue('auto')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByLabel('Guest display').locator('canvas')).toBeVisible({ timeout: 12000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})
