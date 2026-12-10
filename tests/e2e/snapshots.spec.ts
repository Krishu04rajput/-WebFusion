import { expect, test } from '@playwright/test'

test('creates a disk snapshot and restores a separate VM after reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Source VM')
  await page.getByLabel('Virtual hard disk').selectOption('256')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Storage', exact: true }).click()
  page.on('dialog', async dialog => {
    await dialog.accept(dialog.message() === 'Disk snapshot name' ? 'Restore point' : 'Before adding packages')
  })
  await page.getByRole('button', { name: 'Create disk snapshot' }).click()
  await expect(page.getByText('Before adding packages')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Storage', exact: true }).click()
  await page.getByRole('button', { name: 'Restore as new machine' }).click()
  await expect(page.getByText('Restore point', { exact: true })).toHaveCount(2)
  await page.getByRole('button', { name: 'Virtual machines', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Source VM', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Restore point', exact: true })).toBeVisible()
})
