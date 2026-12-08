import { validateProfile, type Profile } from '../core/profiles'

interface Manifest {
  version: 1
  profile: Profile
  diskBytes: number
  isoBytes: number
  isoName?: string
}

export function machineArchive(profile: Profile, disk?: Blob, iso?: { name: string; file: Blob }) {
  const manifest: Manifest = { version: 1, profile, diskBytes: disk?.size ?? 0, isoBytes: iso?.file.size ?? 0, isoName: iso?.name }
  const json = new TextEncoder().encode(JSON.stringify(manifest))
  const header = new DataView(new ArrayBuffer(8))
  header.setUint32(0, 0x5743424b)
  header.setUint32(4, json.length)
  return new Blob([header.buffer, json, ...(disk ? [disk] : []), ...(iso ? [iso.file] : [])])
}

export async function readMachineArchive(file: Blob, id: string) {
  const header = new DataView(await file.slice(0, 8).arrayBuffer())
  if (header.byteLength < 8 || header.getUint32(0) !== 0x5743424b) throw new Error('Choose a WEBCORE machine backup.')
  const length = header.getUint32(4)
  if (!length || length > 65536 || length + 8 > file.size) throw new Error('The machine backup header is incomplete.')
  const manifest = JSON.parse(await file.slice(8, length + 8).text()) as Manifest
  const { diskBytes, isoBytes, isoName } = manifest
  if (manifest.version !== 1 || ![diskBytes, isoBytes].every(bytes => Number.isSafeInteger(bytes) && bytes >= 0) ||
      length + 8 + diskBytes + isoBytes !== file.size || (isoBytes > 0 && typeof isoName !== 'string')) {
    throw new Error('The machine backup is incomplete or uses an unsupported format.')
  }
  const profile = validateProfile({ ...manifest.profile, id, isoId: '' })
  if (diskBytes && diskBytes !== (profile.diskMiB ?? 0) * 1048576) throw new Error('The backup disk does not match the machine capacity.')
  const offset = length + 8
  return {
    profile,
    disk: diskBytes ? file.slice(offset, offset + diskBytes) : undefined,
    iso: isoBytes ? new File([file.slice(offset + diskBytes)], isoName!) : undefined,
  }
}
