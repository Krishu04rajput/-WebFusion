import { diskSizes } from '../core/profiles'

const bytesPerMiB = 1024 * 1024

export function diskImageSize(image: Blob): number {
  const size = diskSizes.find(size => size * bytesPerMiB === image.size)
  if (!size) throw new Error('Choose a raw disk image of exactly 64, 128, or 256 MiB.')
  return size
}

export async function requireStorageSpace(bytes: number) {
  const estimate = await globalThis.navigator?.storage?.estimate?.().catch(() => undefined)
  if (estimate?.quota !== undefined && estimate.usage !== undefined && bytes > estimate.quota - estimate.usage) {
    throw new Error('Estimated browser storage is too low for this import. Export and remove unused local images to free space.')
  }
}
