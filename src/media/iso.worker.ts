import { inspectIso } from './inspect-iso'

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    self.postMessage(await inspectIso(data))
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
