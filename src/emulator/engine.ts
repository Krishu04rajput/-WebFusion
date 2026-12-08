export interface BootMedia {
  media?: File
  liveDisk?: ArrayBuffer
  disk?: { image: ArrayBuffer; checkpoint(): Promise<void> }
}

export interface BootOptions extends BootMedia {
  memoryMiB: number
  network: 'off' | 'isolated'
  networkAdapter: 'ne2k' | 'virtio'
  audio: boolean
  firstBootDevice: 'cdrom' | 'disk'
  display: HTMLElement
  signal: AbortSignal
  status: (message: string) => void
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
