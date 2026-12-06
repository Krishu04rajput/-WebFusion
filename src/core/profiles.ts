export const guestMemoryOptions = [16, 32, 64, 128, 256] as const

export interface Profile {
  id: string
  name: string
  os: 'FreeDOS' | 'Other 32-bit x86'
  ram: number
  isoId: string
}

export function validateProfile(profile: Profile): Profile {
  const name = profile.name.trim()
  if (!name || name.length > 40) throw new Error('Enter a machine name of 1–40 characters.')
  if (!guestMemoryOptions.some(size => size === profile.ram)) throw new Error('Choose a supported memory allocation.')
  if (profile.os !== 'FreeDOS' && profile.os !== 'Other 32-bit x86') throw new Error('Choose a supported x86 profile.')
  return { ...profile, name }
}
