import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { validateProfile, type Profile } from '../../src/core/profiles'
import { Library } from '../../src/storage/library'

const profile: Profile = { id: 'test', name: ' FreeDOS ', os: 'FreeDOS', ram: 32, isoId: 'iso' }

test('normalizes names and rejects unsupported memory and empty names', () => {
  expect(validateProfile(profile).name).toBe('FreeDOS')
  expect(() => validateProfile({ ...profile, ram: 4096 })).toThrow('memory')
  expect(() => validateProfile({ ...profile, name: ' ' })).toThrow('name')
})

test('persists profiles and media and detaches removed ISOs transactionally', async () => {
  const storage = new Library('test-storage')
  await expect(storage.saveProfile(profile)).rejects.toThrow('cancelled')
  await storage.saveIso({ id: 'iso', name: 'boot.iso', size: 3, type: 'BIOS El Torito', file: new Blob(['abc']) })
  await storage.saveProfile(validateProfile(profile))
  const reopened = new Library('test-storage')
  expect((await reopened.profiles())[0].name).toBe('FreeDOS')
  expect(await (await reopened.file('iso'))?.file.text()).toBe('abc')
  expect((await reopened.media())[0]).not.toHaveProperty('file')
  await reopened.removeIso('iso')
  expect((await storage.profiles())[0].isoId).toBe('')
  expect(await storage.file('iso')).toBeUndefined()
  await storage.removeProfile('test')
  expect(await reopened.profiles()).toEqual([])
})
