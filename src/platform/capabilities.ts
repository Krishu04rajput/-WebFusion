export function capabilities() {
  return {
    WebAssembly: typeof WebAssembly !== 'undefined',
    'Web Workers': typeof Worker !== 'undefined',
    IndexedDB: typeof indexedDB !== 'undefined',
    OPFS: typeof navigator.storage?.getDirectory === 'function',
    SharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    'Cross-origin isolation': globalThis.crossOriginIsolated === true,
    'Persistent storage API': typeof navigator.storage?.persist === 'function',
    'Pointer events': typeof PointerEvent !== 'undefined',
    'Keyboard events': typeof KeyboardEvent !== 'undefined',
  }
}

export async function storageStatus() {
  const [estimate, persisted] = await Promise.all([
    navigator.storage?.estimate?.(),
    navigator.storage?.persisted?.(),
  ])
  return { estimate, persisted }
}

export function formatBytes(value?: number): string {
  if (value === undefined) return 'Unavailable'
  if (value < 1024) return `${value} B`
  if (value < 1048576) return `${(value / 1024).toFixed(1)} KiB`
  if (value < 1073741824) return `${(value / 1048576).toFixed(1)} MiB`
  return `${(value / 1073741824).toFixed(1)} GiB`
}
