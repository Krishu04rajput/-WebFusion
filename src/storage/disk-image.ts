import { validDiskSize } from '../core/profiles'

const bytesPerMiB = 1024 * 1024

export function diskImageSize(image: Blob): number {
  const size = image.size / bytesPerMiB
  if (!validDiskSize(size)) throw new Error('Choose a sector-aligned raw disk image between 1 MiB and 128 GiB.')
  return size
}

export async function requireStorageSpace(bytes: number) {
  const estimate = await globalThis.navigator?.storage?.estimate?.().catch(() => undefined)
  if (estimate?.quota !== undefined && estimate.usage !== undefined && bytes > estimate.quota - estimate.usage) {
    throw new Error('Estimated browser storage is too low for this import. Export and remove unused local images to free space.')
  }
}

export async function validateRawDisk(image: Blob) {
  const size = diskImageSize(image)
  const decoder = new TextDecoder()
  const [head, footer] = await Promise.all([
    image.slice(0, 8).arrayBuffer(),
    image.slice(-512, -504).arrayBuffer(),
  ])
  const prefix = new Uint8Array(head)
  const signature = decoder.decode(prefix)
  if (signature.startsWith('vhdxfile') || signature.startsWith('KDMV') || signature.startsWith('QFI') && prefix[3] === 0xfb
    || decoder.decode(footer) === 'conectix') {
    throw new Error('This image uses a disk container format. Convert it to a raw sector image before importing.')
  }
  return size
}
