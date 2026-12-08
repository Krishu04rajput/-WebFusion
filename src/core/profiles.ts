import { liveGuestPresets } from './guest-presets'

export const guestMemoryOptions = [16, 32, 64, 128, 256, 512] as const

export const diskSizes = [64, 128, 256] as const

export const bootOrderLabels = {
  auto: 'Automatic',
  cdrom: 'CD-ROM first',
  disk: 'Hard disk first',
} as const

export type BootOrder = keyof typeof bootOrderLabels

export const guestCompatibility = {
  FreeDOS: 'FreeDOS 1.4 BIOS boot and disk installation verified in Chromium.',
  'Tiny Core Linux 11.0': `${liveGuestPresets['Tiny Core Linux 11.0'].status} · 32-bit live image`,
  'Android-x86 4.4': `${liveGuestPresets['Android-x86 4.4'].status} · 32-bit live CD`,
  'Other 32-bit x86': 'Experimental. Check guest CPU and device requirements before importing media.',
} as const

export const networkAdapters = { ne2k: 'NE2000', virtio: 'VirtIO' } as const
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
}

export function validateProfile(profile: Profile): Profile {
  const name = profile.name.trim()
  if (!name || name.length > 40) throw new Error('Enter a machine name of 1–40 characters.')
  if (!guestMemoryOptions.some(size => size === profile.ram)) throw new Error('Choose a supported memory allocation.')
  if (!Object.hasOwn(guestCompatibility, profile.os)) throw new Error('Choose a supported x86 profile.')
  if (profile.diskMiB !== undefined && !diskSizes.some(size => size === profile.diskMiB)) throw new Error('Choose a supported disk size.')
  if (profile.bootOrder !== undefined && !Object.hasOwn(bootOrderLabels, profile.bootOrder)) throw new Error('Choose a supported boot order.')
  if (profile.network !== undefined && profile.network !== 'off' && profile.network !== 'isolated') throw new Error('Choose a supported guest network.')
  if (profile.networkAdapter !== undefined && !Object.hasOwn(networkAdapters, profile.networkAdapter)) throw new Error('Choose a supported network adapter.')
  return { ...profile, name }
}
