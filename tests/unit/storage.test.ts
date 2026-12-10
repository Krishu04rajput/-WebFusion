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
  await disk.write(510, Uint8Array.of(0x55))
  await disk.checkpoint()
  await stale.write(510, Uint8Array.of(0x33))
  await expect(stale.checkpoint()).rejects.toThrow('Another tab changed')
  const reopened = (await new Library('test-disk').openDisk(owner))!
  expect((await reopened.read(510, 1))[0]).toBe(0x55)
  await storage.removeProfile(owner.id)
  await reopened.write(510, Uint8Array.of(0x99))
  await expect(reopened.checkpoint()).rejects.toThrow('Another tab changed')
  const recreated = (await storage.openDisk(owner))!
  expect((await recreated.read(510, 1))[0]).toBe(0)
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
  await original.write(0, Uint8Array.of(42))
  await original.checkpoint()
  const copy = await storage.duplicateProfile(owner.id, 'copy')
  expect(copy).toMatchObject({ id: 'copy', diskMiB: 64, bootOrder: 'disk' })
  const duplicate = (await storage.openDisk(copy))!
  expect((await duplicate.read(0, 1))[0]).toBe(42)
  await duplicate.write(0, Uint8Array.of(7))
  await duplicate.checkpoint()
  expect((await (await storage.openDisk(owner))!.read(0, 1))[0]).toBe(42)
  await storage.removeProfile(owner.id)
  expect((await (await storage.openDisk(copy))!.read(0, 1))[0]).toBe(7)
})

test('grows a saved disk sparsely to 128 GiB and preserves both old and new sectors', async () => {
  const storage = new Library('test-grow')
  const owner = { ...profile, isoId: '', diskMiB: 512 }
  await storage.saveProfile(owner)
  const original = (await storage.openDisk(owner))!
  await original.write(510, Uint8Array.of(0x55, 0xaa))
  await original.checkpoint()
  await storage.growDisk(owner, 131072)
  const [grown] = await storage.profiles()
  const disk = (await storage.openDisk(grown))!
  expect(disk.bytes).toBe(128 * 1024 ** 3)
  expect(await disk.read(510, 2)).toEqual(Uint8Array.of(0x55, 0xaa))
  expect(await disk.read(disk.bytes - 1, 1)).toEqual(Uint8Array.of(0))
  await disk.write(disk.bytes - 1, Uint8Array.of(43))
  await disk.checkpoint()
  expect((await storage.savedDisks()).get(owner.id)?.bytes).toBe(512 * 1024)
  await expect(storage.growDisk(grown, 1024)).rejects.toThrow('larger')
})

test('restores a complete machine into a new profile and rejects truncated backups', async () => {
  const storage = new Library('test-backup')
  const owner: Profile = { ...profile, isoId: '', diskMiB: 1, networkAdapter: 'virtio', bootOrder: 'disk', engine: 'x86', firmware: 'BIOS' }
  await storage.saveProfile(owner)
  const disk = (await storage.openDisk(owner))!
  await disk.write(0, Uint8Array.of(37))
  await disk.checkpoint()
  const backup = await storage.exportMachine(owner)
  await expect(storage.importMachine(backup.slice(0, -1), 'bad')).rejects.toThrow('incomplete')
  await storage.importMachine(backup, 'restored')
  const restored = (await storage.profiles()).find(item => item.id === 'restored')!
  expect(restored).toMatchObject({ diskMiB: 1, networkAdapter: 'virtio', bootOrder: 'disk', engine: 'x86', firmware: 'BIOS' })
  expect(await (await storage.openDisk(restored))!.read(0, 1)).toEqual(Uint8Array.of(37))
})

test('reuses a canonical record for duplicate ISO content', async () => {
  const storage = new Library('test-dedup')
  const iso = { id: 'one', name: 'boot.iso', size: 3, type: 'BIOS El Torito' as const, sha256: 'same', file: new Blob(['abc']) }
  await storage.saveIso(iso)
  const duplicate = await storage.saveIso({ ...iso, id: 'two', name: 'renamed.iso' })
  expect(duplicate.id).toBe('one')
  expect(await storage.media()).toHaveLength(1)
})

test('retains V0.7 raw disks and preexisting duplicate ISO digests during migration', async () => {
  const owner = { ...profile, isoId: 'second', diskMiB: 1 }
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('test-v2-migration', 2)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('profiles', { keyPath: 'id' }).add(owner)
      const media = db.createObjectStore('media', { keyPath: 'id' })
      const files = db.createObjectStore('files', { keyPath: 'id' })
      for (const id of ['first', 'second']) {
        media.add({ id, name: 'disk.iso', size: 3, type: 'BIOS El Torito', sha256: 'same' })
        files.add({ id, file: new Blob(['old']) })
      }
      const raw = new Uint8Array(1024 ** 2)
      raw[510] = 0x55
      db.createObjectStore('disks', { keyPath: 'id' }).add({ id: owner.id, image: new Blob([raw]), revision: 1 })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => { request.result.close(); resolve() }
  })
  const storage = new Library('test-v2-migration')
  expect(await storage.profiles()).toEqual([owner])
  expect(await storage.media()).toHaveLength(2)
  expect(await (await storage.file('second'))?.file.text()).toBe('old')
  expect(await (await storage.openDisk(owner))!.read(510, 1)).toEqual(Uint8Array.of(0x55))
})

test('restores immutable disk snapshots as independent machines and keeps the source disk', async () => {
  const storage = new Library('snapshot-history')
  const original: Profile = { ...profile, isoId: '', diskMiB: 1 }
  await storage.saveProfile(original)
  const disk = (await storage.openDisk(original))!
  await disk.write(0, Uint8Array.of(10))
  await disk.checkpoint()
  await storage.createSnapshot(original.id, 'snapshot', 'Before updates', 'Known-good state')
  await disk.write(0, Uint8Array.of(20))
  await disk.checkpoint()
  await storage.renameSnapshot('snapshot', 'Restore point')
  const reopened = new Library('snapshot-history')
  expect(await reopened.snapshots()).toMatchObject([{ name: 'Restore point', description: 'Known-good state' }])
  await reopened.restoreSnapshot('snapshot', 'restored-copy')
  const restored = (await reopened.profiles()).find(item => item.id === 'restored-copy')!
  expect(await (await reopened.openDisk(restored))!.read(0, 1)).toEqual(Uint8Array.of(10))
  expect(await disk.read(0, 1)).toEqual(Uint8Array.of(20))
  await expect(reopened.restoreSnapshot('snapshot', original.id)).rejects.toThrow()
  await reopened.removeSnapshot('snapshot')
  expect(await reopened.snapshots()).toEqual([])
  expect(await (await reopened.openDisk(restored))!.read(0, 1)).toEqual(Uint8Array.of(10))
})

test('adds snapshot stores to a v3 database without replacing existing data', async () => {
  const name = 'existing-v3'
  const owner: Profile = { ...profile, isoId: '', diskMiB: 1 }
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(name, 3)
    request.onupgradeneeded = () => {
      for (const store of ['profiles', 'media', 'files', 'disks']) request.result.createObjectStore(store, { keyPath: 'id' })
      request.transaction!.objectStore('media').createIndex('sha256', 'sha256')
      request.transaction!.objectStore('profiles').put(owner)
    }
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
  const storage = new Library(name)
  expect(await storage.profiles()).toEqual([owner])
  expect(await storage.snapshots()).toEqual([])
  await storage.createSnapshot(owner.id, 'empty-disk', 'Blank disk', '')
  expect(await storage.snapshots()).toHaveLength(1)
})
