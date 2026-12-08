import type { EngineId } from '../engines/registry'
import type { SparseDisk } from '../storage/sparse-disk'

export interface BootMedia {
  engineId?: EngineId
  media?: File
  liveDisk?: ArrayBuffer
  disk?: SparseDisk
}

export interface BootOptions extends BootMedia {
  memoryMiB: number
  network: 'off' | 'isolated'
  networkAdapter: 'none' | 'ne2k' | 'virtio'
  audio: boolean
  firstBootDevice: 'cdrom' | 'disk'
  display: HTMLElement
  signal: AbortSignal
  status: (message: string) => void
  onRuntimeError: (error: unknown) => void
}

export interface Guest {
  run(): Promise<void>
  pause(): Promise<void>
  reset(): void
  destroy(): Promise<void>
  input(enabled: boolean): void
  scale(multiplier: number): void
  capturePointer(): Promise<void>
  currentDisk(): Blob | undefined
  instructionCount(): number
  setAudioEnabled(enabled: boolean): Promise<void>
}

export interface Engine {
  boot(options: BootOptions): Promise<Guest>
}
