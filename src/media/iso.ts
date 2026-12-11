import type { Architecture, Confidence } from '../engines/registry'
import type { LiveGuest } from '../core/guest-presets'

const sector = 2048
const ascii = new TextDecoder()

export type IsoCompatibility = 'SUPPORTED' | 'EXPERIMENTAL' | 'UNSUPPORTED'
export type IsoType = 'BIOS El Torito' | 'UEFI El Torito' | 'Hybrid El Torito' | 'Other El Torito'

export interface IsoMetadata {
  id: string
  name: string
  size: number
  type: IsoType
  guest?: LiveGuest
  androidVersion?: string
  sha256?: string
  architecture?: 'x86' | 'x86-64 EFI' | 'ARM64 EFI' | 'Unknown'
  compatibility?: IsoCompatibility
  detection?: { architecture: Architecture; confidence: Confidence; evidence: string }
}
export interface IsoImage extends IsoMetadata {
  file: Blob
}

function invalid(message: string): never {
  throw new Error(`INVALID ISO · ${message}`)
}

async function directory(file: Blob, offset: number, length: number, name: string) {
    if (!length || length > 1024 * 1024 || offset + length > file.size) return
    const entries = new Uint8Array(await file.slice(offset, offset + length).arrayBuffer())
    for (let index = 0; index < entries.length;) {
      const size = entries[index]
      if (!size) {
        index = (Math.floor(index / sector) + 1) * sector
        continue
      }
      if (size < 34 || index + size > entries.length) break
      const entry = entries.subarray(index, index + size)
      const identifier = ascii.decode(entry.subarray(33, 33 + entry[32])).split(';')[0].toUpperCase()
      if (identifier === name) {
        const view = new DataView(entry.buffer, entry.byteOffset, entry.byteLength)
        return { offset: view.getUint32(2, true) * sector, length: view.getUint32(10, true) }
      }
      index += size
    }
  }

async function efiArchitecture(file: Blob, primary: Uint8Array): Promise<NonNullable<IsoMetadata['detection']>> {
  const descriptor = new DataView(primary.buffer, primary.byteOffset, primary.byteLength)
  const efi = await directory(file, descriptor.getUint32(158, true) * sector, descriptor.getUint32(166, true), 'EFI')
  const boot = efi && await directory(file, efi.offset, efi.length, 'BOOT')
  const machines = new Set<Architecture>()
  for (const name of ['BOOTX64.EFI', 'BOOTIA32.EFI', 'BOOTAA64.EFI', 'BOOTARM.EFI']) {
    const image = boot && await directory(file, boot.offset, boot.length, name)
    if (!image || image.length < 70 || image.offset + image.length > file.size) continue
    const header = new DataView(await file.slice(image.offset, image.offset + 64).arrayBuffer())
    if (header.getUint16(0, true) !== 0x5a4d) continue
    const offset = header.getUint32(60, true)
    if (offset + 6 > image.length) continue
    const pe = new DataView(await file.slice(image.offset + offset, image.offset + offset + 6).arrayBuffer())
    if (pe.getUint32(0, true) !== 0x4550) continue
    const architecture: Partial<Record<number, Architecture>> = { 0x8664: 'x86-64', 0x14c: 'x86', 0xaa64: 'ARM64', 0x1c0: 'ARM', 0x1c4: 'ARM' }
    const machine = architecture[pe.getUint16(4, true)]
    if (machine) machines.add(machine)
  }
  if (!machines.size) return { architecture: 'Unknown', confidence: 'Unknown', evidence: 'No recognized EFI executable header found.' }
  return { architecture: machines.size > 1 ? 'Mixed' : [...machines][0], confidence: 'Probable', evidence: 'EFI PE machine header identifies bootloader architecture. Guest CPU requirements may differ.' }
}

async function linuxKernelArchitecture(file: Blob, image?: { offset: number; length: number }) {
  if (!image || image.length < 0x238 || image.offset + image.length > file.size) return
  const header = new DataView(await file.slice(image.offset, image.offset + 0x238).arrayBuffer())
  if (header.getUint16(0x1fe, true) !== 0xaa55 || header.getUint32(0x202, true) !== 0x53726448 || header.getUint16(0x206, true) < 0x20c) return
  return header.getUint16(0x236, true) & 1 ? 'x86-64' : 'x86'
}

async function linuxIsoArchitecture(file: Blob, root: number, length: number): Promise<Architecture | undefined> {
  const architectures = new Set<Architecture>()
  const locations = [{ offset: root, length }]
  for (const name of ['BOOT', 'CASPER', 'LIVE', 'INSTALL.AMD', 'INSTALL.386']) {
    const folder = await directory(file, root, length, name)
    if (folder) locations.push(folder)
  }
  for (const location of locations) {
    const kernel = await directory(file, location.offset, location.length, 'VMLINUZ')
    const architecture = await linuxKernelArchitecture(file, kernel)
    if (architecture) architectures.add(architecture)
  }
  return architectures.size > 1 ? 'Mixed' : [...architectures][0]
}

export async function inspectBootCatalog(file: Blob & { name: string }) {
  if (!/\.iso$/i.test(file.name)) invalid('Select an .iso image.')
  if (file.size < 19 * sector || file.size % sector !== 0) invalid('The file is truncated or has invalid ISO sector alignment.')

  let primary: Uint8Array | undefined
  let catalog = 0
  for (let block = 16; block < Math.min(80, file.size / sector); block++) {
    const data = new Uint8Array(await file.slice(block * sector, (block + 1) * sector).arrayBuffer())
    if (ascii.decode(data.subarray(1, 6)) !== 'CD001' || data[6] !== 1) break
    if (data[0] === 1) primary = data
    if (data[0] === 255) break
    if (data[0] === 0 && ascii.decode(data.subarray(7, 30)) === 'EL TORITO SPECIFICATION') {
      catalog = new DataView(data.buffer).getUint32(71, true)
    }
  }
  if (!primary) invalid('The file lacks a valid ISO 9660 primary descriptor.')
  const descriptor = new DataView(primary.buffer, primary.byteOffset, primary.byteLength)
  const volumeBlocks = descriptor.getUint32(80, true)
  if (volumeBlocks && volumeBlocks * sector > file.size) invalid('The file is incomplete. It is shorter than the declared ISO volume.')
  if (!catalog) invalid('No El Torito boot catalog was found.')
  if ((catalog + 1) * sector > file.size) invalid('The boot catalog points outside the ISO.')

  const data = new DataView(await file.slice(catalog * sector, (catalog + 1) * sector).arrayBuffer())
  let checksum = 0
  for (let offset = 0; offset < 32; offset += 2) checksum += data.getUint16(offset, true)
  if (data.getUint8(0) !== 1 || data.getUint16(30, true) !== 0xaa55 || (checksum & 0xffff)) invalid('The El Torito boot catalog is corrupt.')

  const platforms = new Set<number>()
  const register = (platform: number, offset: number) => {
    if (data.getUint8(offset) !== 0x88) return
    const image = data.getUint32(offset + 8, true)
    const bytes = Math.max(1, data.getUint16(offset + 6, true)) * 512
    if (!image || image * sector + bytes > file.size) invalid('A boot image extends beyond the ISO.')
    platforms.add(platform)
  }
  const defaultPlatform = data.getUint8(1)
  register(defaultPlatform, 32)
  for (let offset = 64; offset + 32 <= data.byteLength;) {
    const header = data.getUint8(offset)
    if (header !== 0x90 && header !== 0x91) break
    const platform = data.getUint8(offset + 1)
    const count = data.getUint16(offset + 2, true)
    offset += 32
    if (offset + count * 32 > data.byteLength) invalid('The boot catalog section is incomplete.')
    for (let index = 0; index < count; index++, offset += 32) register(platform, offset)
    if (header === 0x91) break
  }
  if (!platforms.size) invalid('No bootable image was found in the catalog.')
  // SeaBIOS uses the initial x86 entry. Preserve the distinction for hybrid ISOs.
  const bios = defaultPlatform === 0 && data.getUint8(32) === 0x88
  const efi = platforms.has(0xef)
  const type: IsoType = bios ? (efi ? 'Hybrid El Torito' : 'BIOS El Torito') : efi ? 'UEFI El Torito' : 'Other El Torito'
  const volume = ascii.decode(primary.subarray(40, 72)).trim()
  const androidVersion = /^Android-x86 (4\.4|5\.1|6\.0|7\.1|8\.1|9\.0)(?:\b|$)/i.exec(volume)?.[1]
  let androidArchitecture: Architecture | undefined
  const root = descriptor.getUint32(158, true) * sector
  const length = descriptor.getUint32(166, true)
  if (androidVersion && bios) {
    const system = await directory(file, root, length, 'SYSTEM.SFS') ?? await directory(file, root, length, 'SYSTEM.IMG')
    if (system) androidArchitecture = await linuxKernelArchitecture(file, await directory(file, root, length, 'KERNEL'))
  }
  const kernelArchitecture = androidArchitecture ?? (bios && root ? await linuxIsoArchitecture(file, root, length) : undefined)
  return {
    type,
    bios,
    androidVersion: androidArchitecture ? androidVersion : undefined,
    detection: kernelArchitecture ? { architecture: kernelArchitecture, confidence: 'Probable', evidence: 'Linux kernel boot protocol flags from the ISO filesystem.' } as const : efi ? await efiArchitecture(file, primary) : { architecture: 'Unknown', confidence: 'Unknown', evidence: 'BIOS boot metadata does not identify guest bitness.' } as const,
    compatibility: (bios ? 'EXPERIMENTAL' : 'UNSUPPORTED') as IsoCompatibility,
  }
}

export async function validateIso(file: Blob & { name: string }): Promise<IsoType> {
  const inspection = await inspectBootCatalog(file)
  if (!inspection.bios) throw new Error('This ISO lacks a bootable default x86 BIOS entry. UEFI is unsupported.')
  return inspection.type
}
