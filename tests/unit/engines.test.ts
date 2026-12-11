import { expect, test } from 'vitest'
import { analyzeEngine, EngineManager } from '../../src/engines/registry'
import { validateProfile } from '../../src/core/profiles'

test('resolves recognized x86 media and retains the legacy BIOS policy', () => {
  expect(analyzeEngine('auto', { type: 'BIOS El Torito', architecture: 'x86' })).toMatchObject({ engine: 'x86', reason: undefined })
  const unknown = { type: 'BIOS El Torito' } as const
  expect(analyzeEngine('auto', unknown)).toMatchObject({ engine: 'x86', reason: undefined, advisory: expect.stringContaining('unverified') })
  expect(analyzeEngine('auto', { type: 'Hybrid El Torito' }).reason).toContain('ambiguous')
  expect(analyzeEngine('auto', { ...unknown, detection: { architecture: 'Mixed', confidence: 'Probable', evidence: 'multiple binaries' } }).reason).toContain('ambiguous')
  expect(analyzeEngine('x86', unknown).reason).toBeUndefined()
  expect(analyzeEngine(undefined, unknown).reason).toBeUndefined()
})

test('blocks unavailable and incompatible architectures before starting an engine', () => {
  const media = { type: 'Hybrid El Torito', detection: { architecture: 'x86-64', confidence: 'Probable', evidence: 'PE' } } as const
  expect(analyzeEngine('auto', media)).toMatchObject({ engine: 'x64', reason: expect.stringContaining('unsupported') })
  expect(analyzeEngine('x86', media).reason).toContain('x86-64')
  expect(analyzeEngine('auto', { type: 'UEFI El Torito', architecture: 'ARM64 EFI' }).reason).toContain('ARM')
  expect(() => new EngineManager({}).resolve('x64')).toThrow('unavailable')
})

test('profile validation retains engine metadata and rejects unsupported firmware', () => {
  const profile = { id: 'vm', name: 'Example', isoId: '', os: 'FreeDOS', ram: 32, engine: 'x86', firmware: 'BIOS' } as const
  expect(validateProfile(profile)).toEqual(profile)
  expect(() => validateProfile({ ...profile, firmware: 'UEFI' as 'BIOS' })).toThrow('firmware')
})
