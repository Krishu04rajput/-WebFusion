import { unsupportedX64Boot } from '../core/diagnostics'
import type { Engine } from '../emulator/engine'
import type { IsoMetadata } from '../media/iso'
import { maximumRamMiB } from '../core/profiles'

export type EngineId = 'x86' | 'x64'
export type EnginePreference = 'auto' | EngineId
export type Architecture = 'x86' | 'x86-64' | 'ARM' | 'ARM64' | 'Mixed' | 'Unknown'
export type Confidence = 'Verified' | 'Probable' | 'Unknown'

export const engineCapabilities = {
  x86: { label: 'X86 ENGINE', available: true, firmware: ['BIOS'], maximumRamMiB, cpuCount: 1,
    devices: 'IDE, CD-ROM, VGA, keyboard, pointer, PC speaker, SB16, NE2000 and VirtIO' },
  x64: { label: 'X64 ENGINE', available: false, firmware: [], maximumRamMiB: undefined, cpuCount: undefined,
    devices: 'Prepared Linux shells are available below. User-supplied ISO and disk boot are unavailable.' },
} as const

export function analyzeEngine(preference: EnginePreference | undefined, media?: Pick<IsoMetadata, 'type' | 'architecture' | 'detection'>) {
  const legacyArchitecture = { 'x86': 'x86', 'x86-64 EFI': 'x86-64', 'ARM64 EFI': 'ARM64', Unknown: 'Unknown' } as const
  const architecture = media?.detection?.architecture ?? legacyArchitecture[media?.architecture ?? 'Unknown']
  const confidence: Confidence = media?.detection?.confidence ?? (architecture === 'Unknown' ? 'Unknown' : 'Probable')
  const engine = preference === 'x86' || preference === 'x64' ? preference : architecture === 'x86-64' ? 'x64' : 'x86'
  const biosTrial = engine === 'x86' && architecture === 'Unknown' && media?.type === 'BIOS El Torito'
  let reason: string | undefined
  if (architecture === 'ARM' || architecture === 'ARM64') reason = 'Unsupported CPU architecture. No ARM system engine is available.'
  else if (architecture === 'x86-64' && engine === 'x86') reason = 'Unsupported CPU architecture. Detected x86-64 firmware or guest evidence prevents a safe X86 boot.'
  else if (engine === 'x64') reason = unsupportedX64Boot
  else if (media && (media.type === 'UEFI El Torito' || media.type === 'Other El Torito')) reason = 'Unsupported boot firmware. X86 requires a default x86 BIOS boot entry.'
  else if (preference === 'auto' && media && (architecture === 'Mixed' || (architecture === 'Unknown' && !biosTrial))) reason = 'Guest architecture is ambiguous. Confirm it and select an engine in machine configuration.'
  return {
    engine, architecture, confidence, reason,
    advisory: biosTrial ? 'The BIOS boot entry can be tried with X86. The guest architecture is unknown and boot compatibility is unverified.' : undefined,
  }
}

export class EngineManager {
  constructor(private readonly runtimes: Partial<Record<EngineId, Engine>>) {}

  resolve(id: EngineId) {
    const engine = this.runtimes[id]
    if (!engine || !engineCapabilities[id].available) throw new Error(`${engineCapabilities[id].label} is unavailable.`)
    return engine
  }
}
