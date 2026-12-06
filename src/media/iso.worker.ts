import { validateIso } from './iso'

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    self.postMessage({ type: await validateIso(data) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
