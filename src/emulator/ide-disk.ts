import type { SparseDisk } from '../storage/sparse-disk'

// v86 accepts a loadable sector buffer directly. Its geometry probe reads
// sector zero synchronously after get_and_cache has primed that sector.
export async function createIdeDisk(disk: SparseDisk, onError: (error: Error, recoverable: boolean) => void) {
  const mbr = await disk.read(0, 512)
  const cancelledRead = new Uint8Array(0)
  let pending = Promise.resolve()
  const queue = (detail: string, operation: () => Promise<void>) => {
    pending = pending.then(operation).catch(error => {
      onError(new Error(`${detail}: ${error instanceof Error ? error.message : String(error)}`, { cause: error }), false)
    })
  }
  return {
    idle: () => pending,
    buffer: {
      byteLength: disk.bytes,
      onload: undefined as (() => void) | undefined,
      load() { this.onload?.() },
      get_and_cache(offset: number, length: number, done: (data: Uint8Array) => void) {
        if (offset !== 0 || length !== 512) throw new Error('Unexpected v86 disk geometry probe.')
        done(mbr)
      },
      get_from_cache(offset: number, length: number) {
        if (offset === 0 && length === 512) return mbr
      },
      get(offset: number, length: number, done: (data: Uint8Array) => void, options?: { signal?: AbortSignal }) {
        queue(`Virtual disk read at byte ${offset} failed`, async () => {
          // v86 ignores the result after cancellation but still releases its I/O ID.
          const data = options?.signal?.aborted ? cancelledRead : await disk.read(offset, length)
          done(options?.signal?.aborted ? cancelledRead : data)
        })
      },
      set(offset: number, data: Uint8Array, done: () => void) {
        const copy = new Uint8Array(data)
        queue(`Virtual disk write at byte ${offset} failed`, async () => {
          await disk.write(offset, copy)
          done()
          try {
            await disk.checkpointIfNeeded()
          } catch (error) {
            onError(new Error(`Virtual disk checkpoint failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error }), true)
          }
        })
      },
    },
  }
}
