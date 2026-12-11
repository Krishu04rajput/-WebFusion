import { expect, test } from 'vitest'
import { inspectBootCatalog, validateIso } from '../../src/media/iso'

function image(platform = 0, broken = false) {
  const bytes = new Uint8Array(22 * 2048)
  const ascii = new TextEncoder()
  for (const [sector, type] of [[16, 1], [17, 0], [18, 255]]) {
    bytes.set([type, ...ascii.encode('CD001'), 1], sector * 2048)
  }
  bytes.set(ascii.encode('EL TORITO SPECIFICATION'), 17 * 2048 + 7)
  const disk = new DataView(bytes.buffer)
  disk.setUint32(17 * 2048 + 71, 19, true)
  const base = 19 * 2048
  bytes.set([1, platform], base)
  disk.setUint16(base + 30, 0xaa55, true)
  disk.setUint16(base + 28, -(0xaa55 + 1 + platform * 256) & 0xffff, true)
  bytes[base + 32] = 0x88
  disk.setUint32(base + 40, 20, true)
  if (broken) bytes[base + 5] = 3
  return new File([bytes], 'boot.iso')
}

test('recognizes BIOS boot media', async () => {
  await expect(validateIso(image())).resolves.toBe('BIOS El Torito')
})

test('rejects EFI-only and corrupt catalogs, non-ISO and truncated files', async () => {
  await expect(validateIso(image(0xef))).rejects.toThrow('x86 BIOS')
  await expect(validateIso(image(0, true))).rejects.toThrow('corrupt')
  await expect(validateIso(new File([], 'file.exe'))).rejects.toThrow('.iso')
  await expect(validateIso(new File([], 'file.iso'))).rejects.toThrow('truncated')
})

test('classifies structurally valid EFI media and recognizes hybrid firmware', async () => {
  await expect(inspectBootCatalog(image(0xef))).resolves.toMatchObject({ type: 'UEFI El Torito', compatibility: 'UNSUPPORTED' })
  const data = await image().arrayBuffer()
  const section = 19 * 2048 + 64
  const bytes = new Uint8Array(data)
  bytes.set([0x91, 0xef, 1, 0], section)
  bytes[section + 32] = 0x88
  new DataView(data).setUint32(section + 40, 20, true)
  await expect(inspectBootCatalog(new File([data], 'hybrid.iso'))).resolves.toMatchObject({
    type: 'Hybrid El Torito', compatibility: 'EXPERIMENTAL', bios: true,
  })
})

test('reads architecture from an EFI binary header and detects mixed media', async () => {
  const iso = new Uint8Array(28 * 2048)
  iso.set(new Uint8Array(await image(0xef).arrayBuffer()))
  const view = new DataView(iso.buffer)
  const sector = 2048
  const entry = (directory: number, offset: number, name: string, block: number, length: number) => {
    const start = directory * sector + offset
    iso[start] = 48
    view.setUint32(start + 2, block, true)
    view.setUint32(start + 10, length, true)
    iso[start + 32] = name.length
    iso.set(new TextEncoder().encode(name), start + 33)
  }
  view.setUint32(16 * sector + 158, 22, true)
  view.setUint32(16 * sector + 166, sector, true)
  entry(22, 0, 'EFI', 23, sector)
  entry(23, 0, 'BOOT', 24, sector)
  // The filenames intentionally contradict the executable headers.
  entry(24, 0, 'BOOTX64.EFI', 25, 512)
  view.setUint16(25 * sector, 0x5a4d, true)
  view.setUint32(25 * sector + 60, 64, true)
  view.setUint32(25 * sector + 64, 0x4550, true)
  view.setUint16(25 * sector + 68, 0xaa64, true)
  await expect(inspectBootCatalog(new File([iso], 'x86.iso'))).resolves.toMatchObject({
    detection: { architecture: 'ARM64', confidence: 'Probable' },
  })
  entry(24, 48, 'BOOTAA64.EFI', 26, 512)
  iso.set(iso.subarray(25 * sector, 25 * sector + 512), 26 * sector)
  view.setUint16(26 * sector + 68, 0x8664, true)
  await expect(inspectBootCatalog(new File([iso], 'x86.iso'))).resolves.toMatchObject({
    detection: { architecture: 'Mixed', confidence: 'Probable' },
  })
})

test('detects a Linux guest from the kernel header in a BIOS ISO with an unrelated name', async () => {
  const bytes = new Uint8Array(25 * 2048)
  bytes.set(new Uint8Array(await image().arrayBuffer()))
  const view = new DataView(bytes.buffer)
  view.setUint32(16 * 2048 + 158, 22, true)
  view.setUint32(16 * 2048 + 166, 2048, true)
  const entry = (block: number, name: string, target: number, length: number) => {
    const start = block * 2048
    bytes[start] = 48
    view.setUint32(start + 2, target, true)
    view.setUint32(start + 10, length, true)
    bytes[start + 32] = name.length
    bytes.set(new TextEncoder().encode(name), start + 33)
  }
  entry(22, 'LIVE', 23, 2048)
  entry(23, 'VMLINUZ;1', 24, 2048)
  const kernel = 24 * 2048
  view.setUint16(kernel + 0x1fe, 0xaa55, true)
  view.setUint32(kernel + 0x202, 0x53726448, true)
  view.setUint16(kernel + 0x206, 0x20c, true)
  view.setUint16(kernel + 0x236, 1, true)
  await expect(inspectBootCatalog(new File([bytes], 'unknown.iso'))).resolves.toMatchObject({
    detection: { architecture: 'x86-64', confidence: 'Probable' },
  })
  view.setUint16(kernel + 0x236, 0, true)
  await expect(inspectBootCatalog(new File([bytes], 'unknown.iso'))).resolves.toMatchObject({
    detection: { architecture: 'x86', confidence: 'Probable' },
  })
})
