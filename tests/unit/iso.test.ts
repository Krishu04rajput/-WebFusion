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
