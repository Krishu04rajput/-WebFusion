import { expect, test, vi } from 'vitest'
import { createIdeDisk } from '../../src/emulator/ide-disk'
import { SparseDisk } from '../../src/storage/sparse-disk'

test('preserves a high-offset IDE write when its automatic checkpoint runs out of quota', async () => {
  const bytes = 128 * 1024 ** 3
  const save = vi.fn().mockRejectedValueOnce(new DOMException('Quota exceeded', 'QuotaExceededError')).mockResolvedValueOnce(undefined)
  const disk = new SparseDisk({ bytes }, save)
  const onError = vi.fn()
  const { buffer, idle } = await createIdeDisk(disk, onError)
  expect(buffer.byteLength).toBe(bytes)
  expect(buffer.get_from_cache(0, 512)).toHaveLength(512)

  const offset = bytes - 16 * 1024 ** 2
  const done = vi.fn()
  buffer.set(offset, new Uint8Array(16 * 1024 ** 2).fill(91), done)
  await idle()
  expect(done).toHaveBeenCalledOnce()
  expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Virtual disk checkpoint failed: Quota exceeded' }), true)
  expect(await disk.read(bytes - 512, 512)).toEqual(new Uint8Array(512).fill(91))

  await disk.checkpointIfNeeded()
  expect(save).toHaveBeenCalledTimes(2)
  const reopened = new SparseDisk({ bytes, pages: save.mock.calls[1][0] }, async () => {})
  expect(await reopened.read(bytes - 512, 512)).toEqual(new Uint8Array(512).fill(91))
})
