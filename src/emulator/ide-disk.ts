import type { V86 } from 'v86'
import type { SparseDisk } from '../storage/sparse-disk'

// v86's pinned browser File adapter reads the MBR before it starts the guest.
// Only that sector is needed before the live sector handlers are installed.
export async function diskBootstrapFile(disk: SparseDisk) {
  const mbr = await disk.read(0, 512)
  return new class extends File {
    override get size() { return disk.bytes }
  }([mbr], 'webcore-disk.img')
}

interface IdeBuffer {
  get(offset: number, length: number, done: (data: Uint8Array) => void): void
  set(offset: number, data: Uint8Array, done: () => void): void
}

export function attachIdeDisk(runtime: V86, disk: SparseDisk, onError: (error: unknown) => void) {
  const starter = runtime as V86 & { v86?: { cpu?: { devices?: { ide?: { primary?: { master?: { buffer?: IdeBuffer } } } } } } }
  const buffer = starter.v86?.cpu?.devices?.ide?.primary?.master?.buffer
  if (!buffer || typeof buffer.get !== 'function' || typeof buffer.set !== 'function') {
    throw new Error('The pinned v86 IDE attachment is unavailable.')
  }

  let pending = Promise.resolve()
  const queue = (operation: () => Promise<void>) => {
    pending = pending.then(operation).catch(onError)
  }
  buffer.get = (offset, length, done) => queue(async () => done(await disk.read(offset, length)))
  buffer.set = (offset, data, done) => {
    const copy = new Uint8Array(data)
    queue(async () => {
      await disk.write(offset, copy)
      done()
      await disk.checkpointIfNeeded()
    })
  }
  return () => pending
}
