import type { V86, V86Image, V86Options } from 'v86'
import wasmUrl from 'v86/build/v86.wasm?url'
import fallbackUrl from 'v86/build/v86-fallback.wasm?url'
import type { Engine } from './engine'
import { attachIdeDisk, diskBootstrapFile } from './ide-disk'
import { replyToFrame } from './isolated-network'
import { loadRuntime } from './wasm'

async function download(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Runtime asset missing (${response.status}): ${url}`)
  return response.arrayBuffer()
}

function attachAudioOutput(runtime: V86) {
  // The pinned v86 mixer connects its stereo output directly to the destination.
  const { speaker_adapter: speaker } = runtime as V86 & {
    speaker_adapter?: { audio_context?: AudioContext; mixer?: { node_merger?: AudioNode } }
  }
  const context = speaker?.audio_context
  const output = speaker?.mixer?.node_merger
  if (!context || !output) throw new Error('The v86 guest sound mixer is unavailable.')
  const gain = context.createGain()
  gain.gain.value = 0
  output.disconnect(context.destination)
  output.connect(gain)
  gain.connect(context.destination)
  return async (enabled: boolean) => {
    if (enabled) await context.resume()
    gain.gain.setTargetAtTime(enabled ? 0.15 : 0, context.currentTime, 0.01)
  }
}

export const v86Engine: Engine = {
  async boot({ memoryMiB, network, networkAdapter, audio, firstBootDevice, media, disk, liveDisk, display, signal, status, onRuntimeError }) {
    if (typeof WebAssembly === 'undefined') throw new Error('This browser cannot run WebAssembly.')
    status('Loading v86 and BIOS firmware')
    const bootDisk = disk ? await diskBootstrapFile(disk) : undefined
    const root = `${import.meta.env.BASE_URL}emulator/`
    const [module, bios, vgaBios, wasm] = await Promise.all([
      import('v86'),
      download(root + 'seabios.bin', signal),
      download(root + 'vgabios.bin', signal),
      loadRuntime(wasmUrl, fallbackUrl, signal),
    ])
    signal.throwIfAborted()
    const screen = document.createElement('div')
    screen.className = 'guest-output'
    const text = document.createElement('div')
    const canvas = document.createElement('canvas')
    canvas.hidden = false
    canvas.style.display = 'none'
    screen.append(text, canvas)

    let emulator: V86 | undefined
    let ready = false
    let failed = false
    try {
      const runtime = await new Promise<V86>((resolve, reject) => {
        const stopWaiting = () => {
          clearTimeout(timeout)
          signal.removeEventListener('abort', abort)
        }
        const fail = (error: unknown) => {
          if (error instanceof RangeError && /memory|allocat/i.test(error.message)) {
            error = new Error(`Browser could not allocate ${memoryMiB} MiB of guest RAM. Lower the RAM setting and retry.`, { cause: error })
          }
          failed = true
          stopWaiting()
          reject(error)
        }
        const abort = () => fail(signal.reason)
        const timeout = window.setTimeout(() => fail(new Error('v86 did not initialize within 30 seconds.')), 30000)
        signal.addEventListener('abort', abort, { once: true })
        status('Initializing x86 devices')
        try {
          emulator = new module.V86({
            wasm_fn: async imports => {
              try {
                const instance = await WebAssembly.instantiate(wasm, imports)
                signal.throwIfAborted()
                return instance.exports
              } catch (error) {
                fail(error)
                // The v86 constructor attaches only a success callback to wasm_fn.
                return new Promise<WebAssembly.Exports>(() => {})
              }
            },
            bios: { buffer: bios },
            vga_bios: { buffer: vgaBios },
            // v86 supports File in buffer_from_object, but omits it from its browser typings.
            cdrom: media ? { buffer: media, async: true } as unknown as V86Image : undefined,
            hda: bootDisk ? { buffer: bootDisk, async: true } as unknown as V86Image : liveDisk ? { buffer: liveDisk } : undefined,
            memory_size: memoryMiB * 1024 * 1024,
            vga_memory_size: 4 * 1024 * 1024,
            boot_order: firstBootDevice === 'cdrom' ? 0x213 : 0x132,
            screen: { container: screen },
            disable_speaker: !audio || typeof AudioContext === 'undefined',
            // The pinned CPU creates a card only for the two recognized device types.
            net_device: { type: networkAdapter } as V86Options['net_device'],
            autostart: false,
          })
        } catch (error) {
          fail(error)
          return
        }
        const instance = emulator
        instance.add_listener('emulator-ready', () => {
          stopWaiting()
          if (failed || signal.aborted) {
            void instance.destroy().catch(console.error)
            return
          }
          ready = true
          resolve(instance)
        })
        instance.add_listener('download-error', ({ file_name }) => fail(new Error(`v86 could not read ${file_name}.`)))
      })
      signal.throwIfAborted()
      if (network === 'isolated') {
        // The pinned starter exposes TX as an event. Its instance bus is the matching RX path.
        const { bus } = runtime as V86 & { bus?: { send(event: string, frame: Uint8Array): void } }
        if (typeof bus?.send !== 'function') throw new Error('The v86 isolated Ethernet interface is unavailable.')
        runtime.add_listener('net0-send', frame => {
          const reply = replyToFrame(frame)
          // Deliver after v86 finishes the synchronous NE2000 transmit.
          if (reply) queueMicrotask(() => {
            if (runtime.is_running()) bus.send('net0-receive', reply)
          })
        })
      }
      // v86 owns the PC speaker, SB16 mixer and AudioContext lifecycle.
      let setAudioEnabled: ReturnType<typeof attachAudioOutput> | undefined
      let audioError = 'Guest sound is unavailable in this browser.'
      if (audio && typeof AudioContext !== 'undefined') {
        try { setAudioEnabled = attachAudioOutput(runtime) }
        catch (error) {
          audioError = error instanceof Error ? error.message : String(error)
        }
      }
      const diskIdle = disk && attachIdeDisk(runtime, disk, error => {
        void runtime.stop().then(() => onRuntimeError(error), onRuntimeError)
      })
      runtime.keyboard_set_enabled(false)
      runtime.mouse_set_enabled(false)
      display.replaceChildren(screen)
      let dirty = false
      const confirmPendingWrites = (event: BeforeUnloadEvent) => {
        event.preventDefault()
        event.returnValue = true
      }
      runtime.add_listener('ide-write-end', () => {
        if (disk && !dirty) {
          dirty = true
          window.addEventListener('beforeunload', confirmPendingWrites)
        }
      })
      const pauseAndSave = async () => {
        await runtime.stop()
        await diskIdle?.()
        if (dirty && disk) {
          await disk.checkpoint()
          dirty = false
          window.removeEventListener('beforeunload', confirmPendingWrites)
        }
      }
      return {
        run: () => runtime.run(),
        setAudioEnabled: async enabled => {
          if (!setAudioEnabled) throw new Error(audioError)
          await setAudioEnabled(enabled)
        },
        instructionCount: () => runtime.get_instruction_counter(),
        currentDisk: () => disk?.exportImage(),
        pause: pauseAndSave,
        reset: () => runtime.restart(),
        destroy: async () => {
          await pauseAndSave()
          if (document.pointerLockElement === display) document.exitPointerLock()
          try { await runtime.destroy() } finally { screen.remove() }
        },
        input: enabled => {
          runtime.keyboard_set_enabled(enabled)
          runtime.mouse_set_enabled(enabled)
        },
        scale: multiplier => runtime.screen_set_scale(multiplier, multiplier),
        capturePointer: async () => {
          if (typeof display.requestPointerLock !== 'function') throw new Error('Pointer capture is unavailable in this browser.')
          await display.requestPointerLock()
        },
      }
    } catch (error) {
      if (ready) await emulator?.destroy()
      screen.remove()
      throw error
    }
  },
}
