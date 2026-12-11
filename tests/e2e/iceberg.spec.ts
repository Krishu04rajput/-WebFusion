import { expect, test } from '@playwright/test'
test('boots attached Iceberg to VGA', async ({ page }) => {
  const fixture = process.env.WEBCORE_ICEBERG_ISO
  test.skip(!fixture, 'Supply the Iceberg compatibility ISO using WEBCORE_ICEBERG_ISO')
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Iceberg')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(fixture!)
  await expect(page.getByLabel('Boot media').locator('option:checked')).toHaveText(/iceberg/i)
  await page.getByRole('button', { name: 'Use suggested preset' }).click()
  await expect(page.getByLabel('Execution engine')).toHaveValue('auto')
  await expect(page.getByLabel('Memory', { exact: true })).toHaveValue('64')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  const display = page.getByLabel('Guest display')
  const canvas = display.locator('canvas')
  await expect(canvas).toBeVisible({ timeout: 12000 })
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const pixel = element.getContext('2d')?.getImageData(0, 0, 1, 1).data
    return Boolean(pixel && pixel[2] > pixel[1] && pixel[1] > pixel[0] && pixel[0] > 0)
  })).toBe(true)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})
