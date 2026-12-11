export const liveGuestPresets = {
  'Project Iceberg N 0.11.4': {
    ram: 64,
    size: 352256,
    sha256: 'b2f0dd08bb9bb0767386ad42086f59f5877bca54b090a66abf97f7404144046e',
    status: 'Verified in Chromium',
  },
  'Tiny Core Linux 11.0': {
    ram: 256,
    size: 19922944,
    sha256: '778fc3788d9df3de72970827968b2b195aca827401db6f6f9cbdb737d4300bda',
    status: 'Verified in Chromium',
  },
  'Android-x86 4.4': {
    ram: 512,
    size: 247463936,
    sha256: '672e76d01387ab4eb20250f313175971d1a407dda006ed54de43ec41841c8558',
    status: 'Experimental',
  },
} as const

export type LiveGuest = keyof typeof liveGuestPresets

export function isLiveGuest(name: string): name is LiveGuest {
  return Object.hasOwn(liveGuestPresets, name)
}
