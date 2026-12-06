import { validateIso, type IsoImage, type IsoMetadata } from './iso'

export async function importIso(file: File): Promise<IsoImage> {
  const type = typeof Worker === 'undefined' ? await validateIso(file) : await new Promise<IsoMetadata['type']>((resolve, reject) => {
    const worker = new Worker(new URL('./iso.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => {
      window.clearTimeout(timer)
      worker.terminate()
    }
    const timer = window.setTimeout(() => {
      finish()
      reject(new Error('ISO validation timed out.'))
    }, 15000)
    worker.onmessage = ({ data }: MessageEvent<{ type: IsoMetadata['type'] } | { error: string }>) => {
      finish()
      if ('error' in data) reject(new Error(data.error))
      else resolve(data.type)
    }
    worker.onerror = () => {
      finish()
      reject(new Error('Could not run the ISO validation worker.'))
    }
    worker.postMessage(file)
  })
  return { id: crypto.randomUUID(), name: file.name, size: file.size, type, file }
}
