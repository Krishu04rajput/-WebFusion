import { expect, test } from 'vitest'
import { parseManifest, releaseRepository } from '../../src/releases/manifest'

test('permits only published artifacts with complete metadata from official versioned releases', () => {
  const asset = {
    version: '1.0.0', status: 'published', platform: 'linux', packageType: 'deb', architecture: 'x64',
    url: `${releaseRepository}/releases/download/v1.0.0/webcore-x64.deb`,
    bytes: 512, sha256: 'a'.repeat(64), releaseDate: '2026-12-10', minimumOS: 'Debian 12',
  }
  expect(parseManifest([asset, { ...asset, status: 'draft' }, { ...asset, url: 'https://example.org/file.deb' },
    { ...asset, sha256: '123' }, { ...asset, platform: 'ios' }])).toEqual([asset])
})
