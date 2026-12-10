import 'fake-indexeddb/auto'
import { afterEach, expect, test, vi } from 'vitest'
import { Library } from '../../src/storage/library'

afterEach(() => vi.unstubAllGlobals())

test('imports raw disk data as a new machine, then exports byte-for-byte', async () => {
  const library = new Library('disk-transfer')
  const bytes = new Uint8Array(64 * 1024 * 1024)
  bytes.set([1, 2, 3], 510)
  const file = new File([bytes], 'FreeDOS backup.img')
  const profile = await library.importDisk(file, 'imported')
  expect(profile).toMatchObject({ id: 'imported', name: 'FreeDOS backup', diskMiB: 64, bootOrder: 'disk' })
  const exported = await library.exportDisk(profile)
  expect(exported.size).toBe(file.size)
  expect([...new Uint8Array(await exported.slice(510, 513).arrayBuffer())]).toEqual([1, 2, 3])
  expect((await library.savedDisks()).get(profile.id)?.savedAt).toBeGreaterThan(0)
})

test('rejects an invalid image or low estimated quota before creating a profile', async () => {
  const library = new Library('disk-quota')
  const small = new File([new Uint8Array(512)], 'small.img')
  await expect(library.importDisk(small, 'invalid')).rejects.toThrow('raw disk image')
  vi.stubGlobal('navigator', { storage: { estimate: async () => ({ usage: 20, quota: 40 }) } })
  const disk = new File([new Uint8Array(64 * 1024 * 1024)], 'disk.img')
  await expect(library.importDisk(disk, 'too-large')).rejects.toThrow('Estimated browser storage')
  expect(await library.profiles()).toEqual([])
})
