import type { BootMedia, Engine, Guest } from '../emulator/engine'
import { browserRamBudget, claimRuntimeSlot } from '../platform/resources'
import { bootOrderLabels, guestRequirements, type Profile } from './profiles'

export interface Session {
  id?: string
  ram?: number
  phase: 'Stopped' | 'Starting' | 'Running' | 'Paused' | 'Stopping' | 'Error'
  detail: string
  activity: ReadonlyArray<{ time: number; phase: Session['phase']; detail: string }>
}

export class Machine {
  private session: Session = { phase: 'Stopped', detail: 'No active guest', activity: [] }
  private listeners = new Set<() => void>()
  private abort?: AbortController
  private guest?: Guest
  private busy = false
  private starting?: Promise<void>
  private releaseRuntimeSlot?: () => void

  constructor(private readonly engine: Engine) {}

  snapshot = () => this.session
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private update(session: Omit<Session, 'activity'>) {
    const activity = this.session.id === session.id ? this.session.activity : []
    const entry = { time: Date.now(), phase: session.phase, detail: session.detail }
    this.session = { ...session, activity: [...activity.slice(-11), entry] }
    for (const listener of this.listeners) listener()
  }

  start(profile: Profile, load: () => Promise<BootMedia>, display: HTMLElement, preflight?: () => void) {
    if (this.starting || this.guest || this.busy) throw new Error('Stop the current guest before starting another.')
    const abort = this.abort = new AbortController()
    const identity = { id: profile.id, ram: profile.ram }
    this.update({ ...identity, phase: 'Starting', detail: 'Checking machine compatibility' })
    const startup = async () => {
      try {
        abort.signal.throwIfAborted()
        preflight?.()
        const budget = browserRamBudget()
        if (profile.ram > budget) throw new Error(`Insufficient RAM budget. This browser session allows ${budget} MiB of guest RAM. Edit the machine memory and retry.`)
        this.releaseRuntimeSlot = await claimRuntimeSlot()
        abort.signal.throwIfAborted()
        this.update({ ...identity, phase: 'Starting', detail: 'Reading local boot media' })
        const devices = await load()
        if (!devices.media && !devices.liveDisk && !devices.disk) throw new Error('Missing boot device.')
        const requirements = guestRequirements[profile.os]
        if (requirements && profile.ram < requirements.minimumRam) throw new Error(`Insufficient RAM for ${profile.os}. Allocate at least ${requirements.minimumRam} MiB.`)
        if (requirements && requirements.minimumDisk > (profile.diskMiB ?? 0)) throw new Error(`Insufficient disk capacity for ${profile.os}. Configure at least ${requirements.minimumDisk} MiB.`)
        const preferred = profile.bootOrder ?? 'auto'
        const firstBootDevice = devices.liveDisk && preferred === 'auto' ? 'disk' : preferred === 'auto' ? (devices.media ? 'cdrom' : 'disk') : preferred
        abort.signal.throwIfAborted()
        this.guest = await this.engine.boot({
          memoryMiB: profile.ram, network: profile.network ?? 'off', networkAdapter: profile.networkAdapter ?? 'ne2k',
          audio: profile.audio === true, firstBootDevice, ...devices, display, signal: abort.signal,
          status: detail => this.update({ ...identity, phase: 'Starting', detail }),
          onRuntimeError: error => {
            if (this.session.id === profile.id && this.session.phase === 'Running') {
              this.update({ ...this.session, phase: 'Paused', detail: error instanceof Error ? error.message : String(error) })
            }
          },
        })
        abort.signal.throwIfAborted()
        await this.guest.run()
        abort.signal.throwIfAborted()
        this.update({ ...identity, phase: 'Running', detail: `CPU executing · ${bootOrderLabels[firstBootDevice]}` })
      } catch (error) {
        const guest = this.guest
        this.guest = undefined
        try { await guest?.destroy() } finally {
          this.releaseRuntimeSlot?.()
          this.releaseRuntimeSlot = undefined
          if (!abort.signal.aborted) {
            this.update({ ...identity, phase: 'Error', detail: error instanceof Error ? error.message : String(error) })
          }
        }
      } finally {
        this.starting = undefined
        this.abort = undefined
      }
    }
    this.starting = Promise.resolve().then(startup)
    return this.starting
  }

  async stop() {
    if (this.busy) return
    this.busy = true
    this.abort?.abort()
    this.update({ ...this.session, phase: 'Stopping', detail: 'Releasing guest resources' })
    try {
      await this.starting
      await this.guest?.destroy()
      this.guest = undefined
      this.releaseRuntimeSlot?.()
      this.releaseRuntimeSlot = undefined
      this.update({ ...this.session, phase: 'Stopped', detail: 'Guest stopped' })
    } catch (error) {
      this.update({ ...this.session, phase: this.guest ? 'Paused' : 'Error', detail: error instanceof Error ? error.message : String(error) })
    } finally {
      this.busy = false
    }
  }

  async togglePause() {
    if (this.busy || !this.guest || this.starting) return
    const paused = this.session.phase === 'Paused'
    this.busy = true
    try {
      if (paused) await this.guest.run()
      else await this.guest.pause()
      this.update({ ...this.session, phase: paused ? 'Running' : 'Paused', detail: paused ? 'CPU executing' : 'CPU paused' })
    } catch (error) {
      this.update({ ...this.session, phase: 'Paused', detail: error instanceof Error ? error.message : String(error) })
    } finally {
      this.busy = false
    }
  }

  reset() {
    if (this.busy || this.session.phase !== 'Running') return
    this.guest?.reset()
    this.update({ ...this.session, detail: 'Reboot requested · BIOS boot order' })
  }

  input(enabled: boolean) { this.guest?.input(enabled) }
  scale(multiplier: number) { this.guest?.scale(multiplier) }
  capturePointer() { return this.guest?.capturePointer() }
  instructionCount() { return this.guest?.instructionCount() }
  setAudioEnabled(enabled: boolean) { return this.guest?.setAudioEnabled(enabled) }

  currentDisk() {
    if (this.busy || this.session.phase !== 'Paused') throw new Error('Pause the machine before downloading its current disk.')
    return this.guest?.currentDisk()
  }
}
