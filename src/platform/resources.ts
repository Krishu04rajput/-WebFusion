import { maximumRamMiB } from '../core/profiles'

export function deviceResources() {
  const browser = globalThis.navigator as (Navigator & { deviceMemory?: number }) | undefined
  return { memoryGiB: browser?.deviceMemory, logicalProcessors: browser?.hardwareConcurrency }
}

export function browserRamBudget(memoryGiB = deviceResources().memoryGiB) {
  // A coarse device hint, so reserve most reported memory for the browser and host.
  return memoryGiB === undefined ? 512 : Math.min(maximumRamMiB, Math.floor(memoryGiB * 1024 / 4))
}

export function memoryAdvisory(memoryGiB: number | undefined, ramMiB: number, diskMiB = 0) {
  if (memoryGiB === undefined) return undefined
  const guestAndDiskMiB = ramMiB + Math.min(diskMiB, 16)
  if (guestAndDiskMiB >= memoryGiB * 1024 / 4) {
    return 'Guest RAM and buffered disk writes may use a substantial share of this device’s reported memory. Reduce guest RAM if the browser becomes unstable.'
  }
}

export function claimRuntimeSlot(): Promise<() => void> {
  const locks = globalThis.navigator?.locks
  if (!locks) return Promise.resolve(() => {})
  return new Promise((resolve, reject) => {
    void locks.request('webcore-guest-runtime', { ifAvailable: true }, lock => {
      if (!lock) {
        reject(new Error('Another WEBCORE tab is using the guest runtime. Stop its machine and try again.'))
        return
      }
      return new Promise<void>(release => resolve(release))
    }).catch(reject)
  })
}
