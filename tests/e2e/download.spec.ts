import { expect, test } from '@playwright/test'

test('shows the Download page and safe platform-specific options', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  await page.getByLabel('Download platform').selectOption('windows')
  await expect(page.getByText('Coming Soon · Windows')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Download exe' })).toHaveCount(0)
  await page.getByLabel('Download platform').selectOption('ios')
  await expect(page.getByText(/tap Share, then Add to Home Screen/)).toBeVisible()
})
