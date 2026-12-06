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

test('reloads a committed IDE image and protects it from stale writers', async () => {
  const storage = new Library('test-disk')
  const owner = { ...profile, id: 'disk-vm', isoId: '', diskMiB: 64 }
  await storage.saveProfile(owner)
  const disk = (await storage.openDisk(owner))!
  const stale = (await new Library('test-disk').openDisk(owner))!
  new Uint8Array(disk.image)[510] = 0x55
  await disk.checkpoint()
  await expect(stale.checkpoint()).rejects.toThrow('Another tab changed')
  const reopened = (await new Library('test-disk').openDisk(owner))!
  expect(new Uint8Array(reopened.image)[510]).toBe(0x55)
  await storage.removeProfile(owner.id)
  await expect(reopened.checkpoint()).rejects.toThrow('Another tab changed')
  const recreated = (await storage.openDisk(owner))!
  expect(new Uint8Array(recreated.image)[510]).toBe(0)
})

test('upgrades an existing V0.1 database and retains its profiles', async () => {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('test-upgrade', 1)
    request.onupgradeneeded = () => {
      for (const store of ['profiles', 'media', 'files']) request.result.createObjectStore(store, { keyPath: 'id' })
      request.transaction!.objectStore('profiles').put({ ...profile, isoId: '' })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      request.result.close()
      resolve()
    }
  })
  const upgraded = new Library('test-upgrade')
  expect(await upgraded.profiles()).toEqual([{ ...profile, isoId: '' }])
  expect(await upgraded.openDisk(profile)).toBeUndefined()
})

test('duplicates the saved disk under independent ownership', async () => {
  const storage = new Library('test-duplicate')
  const owner: Profile = { ...profile, id: 'original', isoId: '', diskMiB: 64, bootOrder: 'disk' }
  await storage.saveProfile(owner)
  const original = (await storage.openDisk(owner))!
  new Uint8Array(original.image)[0] = 42
  await original.checkpoint()
  const copy = await storage.duplicateProfile(owner.id, 'copy')
  expect(copy).toMatchObject({ id: 'copy', diskMiB: 64, bootOrder: 'disk' })
  const duplicate = (await storage.openDisk(copy))!
  expect(new Uint8Array(duplicate.image)[0]).toBe(42)
  new Uint8Array(duplicate.image)[0] = 7
  await duplicate.checkpoint()
  expect(new Uint8Array((await storage.openDisk(owner))!.image)[0]).toBe(42)
  await storage.removeProfile(owner.id)
  expect(new Uint8Array((await storage.openDisk(copy))!.image)[0]).toBe(7)
})
