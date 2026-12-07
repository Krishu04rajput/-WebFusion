export interface BootMedia {
  media?: File
  disk?: { image: ArrayBuffer; checkpoint(): Promise<void> }
}

export interface BootOptions extends BootMedia {
  memoryMiB: number
  network: 'off' | 'isolated'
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
}

export interface Engine {
  boot(options: BootOptions): Promise<Guest>
}
