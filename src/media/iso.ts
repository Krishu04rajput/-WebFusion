import type { LiveGuest } from '../core/guest-presets'

const sector = 2048
const ascii = new TextDecoder()

export interface IsoMetadata {
  id: string
  name: string
  size: number
  type: 'BIOS El Torito'
  guest?: LiveGuest
}
export interface IsoImage extends IsoMetadata {
  file: Blob
}

export async function validateIso(file: Blob & { name: string }): Promise<IsoMetadata['type']> {
  if (!/\.iso$/i.test(file.name)) throw new Error('Select an .iso image.')
  if (file.size < 19 * sector || file.size % sector !== 0) throw new Error('The file is truncated or has invalid ISO sector alignment.')

  let primary = false
  let catalog = 0
  for (let block = 16; block < Math.min(80, file.size / sector); block++) {
    const data = new Uint8Array(await file.slice(block * sector, (block + 1) * sector).arrayBuffer())
    if (ascii.decode(data.subarray(1, 6)) !== 'CD001' || data[6] !== 1) break
    if (data[0] === 1) primary = true
    if (data[0] === 255) break
    if (data[0] === 0 && ascii.decode(data.subarray(7, 30)) === 'EL TORITO SPECIFICATION') {
      catalog = new DataView(data.buffer).getUint32(71, true)
    }
  }
  if (!primary) throw new Error('The file lacks a valid ISO 9660 primary descriptor.')
  if (!catalog || (catalog + 1) * sector > file.size) throw new Error('No valid El Torito boot catalog was found.')

  const data = new DataView(await file.slice(catalog * sector, (catalog + 1) * sector).arrayBuffer())
  let checksum = 0
  for (let offset = 0; offset < 32; offset += 2) checksum += data.getUint16(offset, true)
  if (data.getUint8(0) !== 1 || data.getUint16(30, true) !== 0xaa55 || (checksum & 0xffff)) {
    throw new Error('The El Torito boot catalog is corrupt.')
  }
  const image = data.getUint32(40, true)
  if (data.getUint8(1) !== 0 || data.getUint8(32) !== 0x88 || !image || image * sector >= file.size) {
    throw new Error('This ISO needs a bootable default x86 BIOS entry. UEFI-only media is unsupported.')
  }
  return 'BIOS El Torito'
}
