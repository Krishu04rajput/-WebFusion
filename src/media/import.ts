import { inspectIso } from './inspect-iso'
import type { IsoImage } from './iso'

type Inspection = Awaited<ReturnType<typeof inspectIso>>

export async function importIso(file: File): Promise<IsoImage> {
  const inspection = typeof Worker === 'undefined' ? await inspectIso(file) : await new Promise<Inspection>((resolve, reject) => {
    const worker = new Worker(new URL('./iso.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => {
      window.clearTimeout(timer)
      worker.terminate()
    }
    const timer = window.setTimeout(() => {
      finish()
      reject(new Error('ISO validation timed out.'))
    }, 180000)
    worker.onmessage = ({ data }: MessageEvent<Inspection | { error: string }>) => {
      finish()
      if ('error' in data) reject(new Error(data.error))
      else resolve(data)
    }
    worker.onerror = () => {
      finish()
      reject(new Error('Could not run the ISO validation worker.'))
    }
    worker.postMessage(file)
  })
  return { id: crypto.randomUUID(), name: file.name, size: file.size, ...inspection, file }
}
