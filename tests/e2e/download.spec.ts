import { expect, test } from '@playwright/test'

test('shows the Download page and safe platform-specific options', async ({ page }) => {
  await page.route('**/release-manifest.json', route => route.fulfill({ json: [] }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  await page.getByLabel('Download platform').selectOption('windows')
  await expect(page.getByText('Coming Soon · Windows')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Download exe' })).toHaveCount(0)
  await page.getByLabel('Download platform').selectOption('ios')
  await expect(page.getByText(/tap Share, then Add to Home Screen/)).toBeVisible()
})

test('shows verified release metadata for each desktop platform', async ({ page }) => {
  const packages = [
    { platform: 'windows', architecture: 'x64', packageType: 'exe' },
    { platform: 'macos', architecture: 'arm64', packageType: 'dmg' },
    { platform: 'linux', architecture: 'x64', packageType: 'deb' },
  ]
  const version = '1.1.0-preview.1'
  const sha256 = '1'.repeat(64)
  const assets = packages.map(asset => ({
    ...asset, version, sha256, bytes: 1024, status: 'published',
    releaseDate: '2026-12-10', minimumOS: 'Desktop preview',
    url: `https://github.com/Krishu04rajput/-WebFusion/releases/download/v${version}/webcore-${asset.platform}-${asset.architecture}.${asset.packageType}`,
  }))
  await page.route('**/release-manifest.json', route => route.fulfill({ json: assets }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  for (const asset of assets) {
    await page.getByLabel('Download platform').selectOption(asset.platform)
    await expect(page.getByRole('link', { name: `Download ${asset.packageType}` })).toHaveAttribute('href', asset.url)
    await expect(page.getByText(sha256)).toBeVisible()
  }
})
