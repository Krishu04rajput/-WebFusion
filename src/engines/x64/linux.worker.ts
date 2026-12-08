import { Fd, WASI, wasi } from '@bjorn3/browser_wasi_shim'
import { serialChannel } from './serial'

self.onmessage = async ({ data }: MessageEvent<{ image: string; serial: SharedArrayBuffer }>) => {
  try {
    const serial = serialChannel(data.serial)
    const decoder = new TextDecoder()
    class Serial extends Fd {
      override fd_fdstat_get() {
        return { ret: 0, fdstat: new wasi.Fdstat(wasi.FILETYPE_CHARACTER_DEVICE, 0) }
      }

      override fd_read(size: number) {
        const input = serial.receive(size)
        return { ret: input.length ? 0 : wasi.ERRNO_AGAIN, data: input }
      }

      override fd_write(bytes: Uint8Array) {
        const output = decoder.decode(bytes, { stream: true })
        if (output) self.postMessage({ output })
        return { ret: 0, nwritten: bytes.length }
      }
    }

    const terminal = new Serial()
    const host = new WASI(['guest'], [], [terminal, terminal, terminal])
    host.wasiImport.poll_oneoff = (input: number, output: number, count: number, result: number) => {
      const view = new DataView(host.inst.exports.memory.buffer)
      const subscriptions = Array.from({ length: count }, (_, index) => {
        const offset = input + index * 48
        return {
          user: view.getBigUint64(offset, true), type: view.getUint8(offset + 8),
          fd: view.getUint32(offset + 16, true), timeout: Number(view.getBigUint64(offset + 24, true)) / 1e6,
        }
      })
      if (subscriptions.some(item => item.type !== 0 && (item.type !== 1 || item.fd !== 0))) return wasi.ERRNO_INVAL
      const timeout = Math.min(100, ...subscriptions.filter(item => item.type === 0).map(item => item.timeout))
      const started = performance.now()
      serial.wait(timeout)
      const events = subscriptions.filter(item => item.type === 0 ? performance.now() - started >= item.timeout : serial.readable())
      events.forEach((item, index) => {
        const offset = output + index * 32
        new Uint8Array(view.buffer, offset, 32).fill(0)
        view.setBigUint64(offset, item.user, true)
        view.setUint8(offset + 10, item.type)
        if (item.type === 1) view.setBigUint64(offset + 16, 1n, true)
      })
      view.setUint32(result, events.length, true)
      return 0
    }

    let response = await fetch(data.image, { credentials: 'same-origin' })
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/wasm')) {
      await response.body?.cancel()
      const parts = await Promise.all(Array.from({ length: 5 }, (_, index) =>
        fetch(data.image.replace(/\.wasm$/, `-0${index}.wasm`), { credentials: 'same-origin' })))
      if (parts.some(part => !part.ok || !part.headers.get('Content-Type')?.includes('application/wasm'))) {
        await Promise.all(parts.map(part => part.body?.cancel()))
        throw new Error('Debian runtime asset is unavailable. Prepare it with scripts/x64-linux-fixture.sh.')
      }
      const buffers = await Promise.all(parts.map(part => part.arrayBuffer()))
      response = new Response(new Blob(buffers), { headers: { 'Content-Type': 'application/wasm' } })
    }
    const { instance } = await WebAssembly.instantiateStreaming(response, { wasi_snapshot_preview1: host.wasiImport })
    const { memory, _start } = instance.exports
    if (!(memory instanceof WebAssembly.Memory) || typeof _start !== 'function') throw new Error('Invalid Linux runtime exports.')
    self.postMessage({ status: 'Emulator started. Waiting for guest output…' })
    const exitCode = host.start({ exports: { memory, _start: () => _start() } })
    self.postMessage({ exitCode })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
