import { expect, test } from 'vitest'
import { isLiveGuest, liveGuestPresets } from '../../src/core/guest-presets'
import { validateProfile } from '../../src/core/profiles'

test('validates the Android RAM preset and keeps older profiles readable', () => {
  const legacy = { id: 'a', name: 'Guest', os: 'FreeDOS' as const, ram: 32, isoId: '' }
  expect(validateProfile(legacy)).toEqual(legacy)
  const android = { ...legacy, os: 'Android-x86 4.4' as const, ram: liveGuestPresets['Android-x86 4.4'].ram }
  expect(validateProfile(android).ram).toBe(512)
  expect(isLiveGuest('Tiny Core Linux 11.0')).toBe(true)
  expect(isLiveGuest('Windows 11')).toBe(false)
})

test('recognizes saved Iceberg metadata by checksum and preserves unrelated images', async () => {
  const { recognizeStoredIso } = await import('../../src/media/inspect-iso')
  const preset = liveGuestPresets['Project Iceberg N 0.11.4']
  const stored = { type: 'BIOS El Torito', sha256: preset.sha256 } as const
  expect(recognizeStoredIso(stored)).toMatchObject({
    guest: 'Project Iceberg N 0.11.4', detection: { architecture: 'x86', confidence: 'Verified' },
  })
  const different = { ...stored, sha256: 'different' }
  expect(recognizeStoredIso(different)).toBe(different)
})
