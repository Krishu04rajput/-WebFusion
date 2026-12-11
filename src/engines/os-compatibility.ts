import { guestCompatibility, guestRequirements } from '../core/profiles'
import type { Architecture, EngineId } from './registry'

interface GuestCompatibility {
  name: string
  version: string
  architecture: Architecture
  engine: EngineId
  firmware: string
  minimumRam?: number
  recommendedRam?: number
  minimumDisk?: number
  recommendedDisk?: number
  cpu: string
  graphics: string
  status: 'VERIFIED' | 'EXPERIMENTAL' | 'UNTESTED' | 'UNSUPPORTED'
  limitations: string
}

const x86Guests = [
  { profile: 'Project Iceberg N 0.11.4', version: '0.11.4', cpu: 'IA-32', graphics: 'VESA', status: 'VERIFIED' },
  { profile: 'FreeDOS', version: '1.4', cpu: 'IA-32', graphics: 'VGA', status: 'VERIFIED' },
  { profile: 'Tiny Core Linux 11.0', version: '11.0', cpu: '32-bit x86 hybrid live build', graphics: 'VGA', status: 'EXPERIMENTAL' },
  { profile: 'Android-x86 4.4', version: '4.4-r1', cpu: '32-bit x86 non-SSE3 build', graphics: 'VESA', status: 'EXPERIMENTAL' },
  { profile: 'ReactOS', version: '0.4 series', cpu: 'IA-32', graphics: 'VGA', status: 'UNTESTED' },
  { profile: 'Other 32-bit x86', version: 'Varies', cpu: 'Guest-dependent', graphics: 'Guest-dependent', status: 'UNTESTED' },
] as const

export const osCompatibility: readonly GuestCompatibility[] = [
  ...x86Guests.map(({ profile, version, cpu, graphics, status }): GuestCompatibility => {
    const hardware = guestRequirements[profile]
    return {
      name: profile, version, architecture: 'x86', engine: 'x86', firmware: 'BIOS',
      minimumRam: hardware.minimumRam, recommendedRam: hardware.ram,
      minimumDisk: hardware.minimumDisk, recommendedDisk: hardware.disk,
      cpu, graphics, status,
      limitations: profile === 'Tiny Core Linux 11.0' ? 'Kernel handoff verified. The current desktop test timed out.' : guestCompatibility[profile],
    }
  }),
  {
    name: 'Modern 64-bit Linux', version: 'Distribution-specific', architecture: 'x86-64', engine: 'x64',
    firmware: 'Distribution-specific', cpu: 'x86-64 with distribution-specific extensions', graphics: 'Distribution-specific',
    status: 'UNSUPPORTED', limitations: 'System runtime is unavailable.',
  },
  {
    name: 'Other x86-64 guests', version: 'Guest-specific', architecture: 'x86-64', engine: 'x64',
    firmware: 'Guest-specific', cpu: 'x86-64 with guest-specific extensions', graphics: 'Guest-specific',
    status: 'UNSUPPORTED', limitations: 'System runtime is unavailable.',
  },
]
