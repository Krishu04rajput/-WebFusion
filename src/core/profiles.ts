import type { EnginePreference } from '../engines/registry'
import { liveGuestPresets } from './guest-presets'

// v86 rounds to 128 KiB and stores RAM size in a signed 32-bit field.
export const minimumRamMiB = 1
export const maximumRamMiB = Math.floor((2 ** 31 - 131072) / 1048576)
export const guestMemoryOptions = [16, 32, 64, 128, 256, 512, 768, 1024, 1536, maximumRamMiB] as const

export const diskSizes = [64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072] as const
// 128 GiB contains 2^28 sectors. Modern guests can use the controller’s LBA48 path.
export const maximumDiskMiB = 131072

export function validDiskSize(size: number) {
  return Number.isFinite(size) && Number.isSafeInteger(size * 2048) && size >= 1 && size <= maximumDiskMiB
}

export const bootOrderLabels = {
  auto: 'Automatic',
  cdrom: 'CD-ROM first',
  disk: 'Hard disk first',
} as const

export type BootOrder = keyof typeof bootOrderLabels

export const guestRequirements = {
  'Project Iceberg N 0.11.4': { minimumRam: 64, ram: liveGuestPresets['Project Iceberg N 0.11.4'].ram, minimumDisk: 0, disk: 64, capability: 'BIOS, VESA VGA and PS/2' },
  FreeDOS: { minimumRam: 4, ram: 32, minimumDisk: 0, disk: 64, capability: 'BIOS, IDE and VGA' },
  'Tiny Core Linux 11.0': { minimumRam: 128, ram: 256, minimumDisk: 0, disk: 0, capability: 'BIOS, hybrid live image and VGA' },
  'Android-x86 4.4': { minimumRam: 256, ram: 512, minimumDisk: 0, disk: 0, capability: 'BIOS and VESA graphics' },
  'Android-x86 5.1': { minimumRam: 512, ram: 1024, minimumDisk: 0, disk: 8192, capability: 'BIOS and VESA graphics' },
  'Android-x86 6.0': { minimumRam: 512, ram: 1024, minimumDisk: 0, disk: 8192, capability: 'BIOS and VESA graphics' },
  'Android-x86 7.1': { minimumRam: 512, ram: 1024, minimumDisk: 0, disk: 8192, capability: 'BIOS and VESA graphics' },
  'Android-x86 8.1': { minimumRam: 512, ram: 1536, minimumDisk: 0, disk: 8192, capability: 'BIOS and VESA graphics' },
  'Android-x86 9.0': { minimumRam: 512, ram: 1536, minimumDisk: 0, disk: 8192, capability: 'BIOS and VESA graphics' },
  ReactOS: { minimumRam: 64, ram: 256, minimumDisk: 512, disk: 2048, capability: 'BIOS, IDE and VGA' },
  'Other 32-bit x86': { minimumRam: 1, ram: 64, minimumDisk: 0, disk: 0, capability: '32-bit x86 and BIOS' },
} as const

export const guestCompatibility = {
  'Project Iceberg N 0.11.4': 'Setup screen verified in Chromium for the exact BIOS ISO.',
  FreeDOS: 'FreeDOS 1.4 BIOS boot and disk installation verified in Chromium.',
  'Tiny Core Linux 11.0': `${liveGuestPresets['Tiny Core Linux 11.0'].status} · 32-bit live image`,
  'Android-x86 4.4': `${liveGuestPresets['Android-x86 4.4'].status} · 32-bit live CD`,
  'Android-x86 5.1': 'Experimental · 32-bit BIOS image; installation and APK support are unverified.',
  'Android-x86 6.0': 'Experimental · 32-bit BIOS image; installation and APK support are unverified.',
  'Android-x86 7.1': 'Experimental · 32-bit BIOS image; installation and APK support are unverified.',
  'Android-x86 8.1': 'Experimental · 32-bit BIOS image; installation and APK support are unverified.',
  'Android-x86 9.0': 'Experimental · 32-bit BIOS image; installation and APK support are unverified.',
  ReactOS: 'Experimental · BIOS setup remains unverified in WEBCORE.',
  'Other 32-bit x86': 'Experimental. Check guest CPU and device requirements before importing media.',
} as const

export const networkAdapters = { none: 'No network card', ne2k: 'NE2000', virtio: 'VirtIO' } as const
export type NetworkAdapter = keyof typeof networkAdapters

export interface Profile {
  id: string
  name: string
  os: keyof typeof guestCompatibility
  ram: number
  isoId: string
  diskMiB?: number
  bootOrder?: BootOrder
  network?: 'off' | 'isolated'
  networkAdapter?: NetworkAdapter
  audio?: boolean
  engine?: EnginePreference
  firmware?: 'BIOS'
}

export function validateProfile(profile: Profile): Profile {
  const name = profile.name.trim()
  if (!name || name.length > 40) throw new Error('Enter a machine name of 1–40 characters.')
  if (!Number.isInteger(profile.ram) || profile.ram < minimumRamMiB || profile.ram > maximumRamMiB) throw new Error(`Choose a guest memory allocation from ${minimumRamMiB} to ${maximumRamMiB} MiB within the v86 limit.`)
  if (!Object.hasOwn(guestCompatibility, profile.os)) throw new Error('Choose a supported x86 profile.')
  if (profile.diskMiB !== undefined && !validDiskSize(profile.diskMiB)) throw new Error('Choose a supported disk size.')
  if (profile.bootOrder !== undefined && !Object.hasOwn(bootOrderLabels, profile.bootOrder)) throw new Error('Choose a supported boot order.')
  if (profile.network !== undefined && profile.network !== 'off' && profile.network !== 'isolated') throw new Error('Choose a supported guest network.')
  if (profile.networkAdapter !== undefined && !Object.hasOwn(networkAdapters, profile.networkAdapter)) throw new Error('Choose a supported network adapter.')
  if (profile.networkAdapter === 'none' && profile.network === 'isolated') throw new Error('Add a network card before enabling the isolated link.')
  if (profile.audio !== undefined && typeof profile.audio !== 'boolean') throw new Error('Choose a supported sound setting.')
  if (profile.engine !== undefined && !['auto', 'x86', 'x64'].includes(profile.engine)) throw new Error('Choose a valid execution engine.')
  if (profile.firmware !== undefined && profile.firmware !== 'BIOS') throw new Error('Unsupported boot firmware.')
  return { ...profile, name }
}
