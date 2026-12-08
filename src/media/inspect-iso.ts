import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { isLiveGuest, liveGuestPresets } from '../core/guest-presets'
import { validateIso, type IsoMetadata } from './iso'

export async function inspectIso(file: Blob & { name: string }): Promise<Pick<IsoMetadata, 'type' | 'guest'>> {
  const type = await validateIso(file)
  const candidates = Object.keys(liveGuestPresets).filter(isLiveGuest).filter(guest => liveGuestPresets[guest].size === file.size)
  if (!candidates.length) return { type }

  const hash = sha256.create()
  const chunkSize = 1024 * 1024
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    hash.update(new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer()))
  }
  const digest = bytesToHex(hash.digest())
  return { type, guest: candidates.find(guest => liveGuestPresets[guest].sha256 === digest) }
}
