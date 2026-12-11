import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { isLiveGuest, liveGuestPresets } from '../core/guest-presets'
import { inspectBootCatalog, type IsoMetadata } from './iso'

export function recognizeStoredIso<T extends Pick<IsoMetadata, 'type' | 'sha256' | 'detection' | 'compatibility' | 'guest'>>(metadata: T): T {
  if (metadata.type !== 'BIOS El Torito' && metadata.type !== 'Hybrid El Torito') return metadata
  const guest = Object.keys(liveGuestPresets).filter(isLiveGuest).find(candidate => liveGuestPresets[candidate].sha256 === metadata.sha256)
  if (!guest) return metadata
  return {
    ...metadata, guest,
    detection: { architecture: 'x86', confidence: 'Verified', evidence: 'Exact SHA-256 match for a known guest image.' },
    compatibility: liveGuestPresets[guest].status === 'Verified in Chromium' ? 'SUPPORTED' : metadata.compatibility,
  }
}

export async function inspectIso(file: Blob & { name: string }): Promise<Omit<IsoMetadata, 'id' | 'name' | 'size'>> {
  const { type, bios, detection, compatibility, androidVersion } = await inspectBootCatalog(file)
  const hash = sha256.create()
  const chunkSize = 1024 * 1024
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    hash.update(new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer()))
  }
  const digest = bytesToHex(hash.digest())
  const verifiedFreeDOS = bios && digest === 'c48a9dcf4b8e22f44e268a9879745f0bd88c061195ac584e6ef2deb0477f81fb'
  return recognizeStoredIso({
    type, androidVersion, sha256: digest,
    detection: verifiedFreeDOS ? { architecture: 'x86', confidence: 'Verified', evidence: 'Exact SHA-256 match for a known guest image.' } : detection,
    compatibility: verifiedFreeDOS ? 'SUPPORTED' : compatibility,
  })
}
