export interface BootOptions {
  memoryMiB: number
  media: File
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
}

export interface Engine {
  boot(options: BootOptions): Promise<Guest>
}
