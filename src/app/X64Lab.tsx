import { useEffect, useRef, useState } from 'react'
import { serialChannel } from '../engines/x64/serial'
import { claimRuntimeSlot } from '../platform/resources'

const terminalEscape = new RegExp(String.fromCharCode(27) + '\\[[0-?]*[ -/]*[@-~]', 'g')

export function X64Lab({ x86Active }: { x86Active: boolean }) {
  const [status, setStatus] = useState('Stopped')
  const [output, setOutput] = useState('')
  const [command, setCommand] = useState('')
  const session = useRef<{ dispose: () => void; send?: (line: string) => boolean } | undefined>(undefined)
  const transcript = useRef<HTMLPreElement>(null)
  const supported = globalThis.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' && typeof Worker !== 'undefined'
  useEffect(() => () => session.current?.dispose(), [])
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight
  }, [output])

  const start = async () => {
    if (session.current || !supported || x86Active) return
    let release: (() => void) | undefined
    let worker: Worker | undefined
    let timeout: number | undefined
    const current = {
      dispose() {
        window.clearTimeout(timeout)
        worker?.terminate()
        release?.()
        if (session.current === current) session.current = undefined
      },
      send: undefined as ((line: string) => boolean) | undefined,
    }
    session.current = current
    setOutput('')
    setStatus('Loading the prepared Debian image…')
    try {
      release = await claimRuntimeSlot()
      if (session.current !== current) { release(); return }
      const serial = serialChannel()
      worker = new Worker(new URL('../engines/x64/linux.worker.ts', import.meta.url), { type: 'module' })
      const finish = (message: string) => { current.dispose(); setStatus(message) }
      timeout = window.setTimeout(() => finish('The Debian runtime did not start before the timeout.'), 180000)
      worker.onerror = event => finish(event.message || 'The Debian worker stopped unexpectedly.')
      worker.onmessage = ({ data }) => {
        if (typeof data.output === 'string') {
          setOutput(previous => (previous + data.output.replace(/\r/g, '').replace(terminalEscape, '')).slice(-65536))
        }
        if (data.status) {
          window.clearTimeout(timeout)
          setStatus(data.status)
        }
        if (data.error) finish(data.error)
        if (data.exitCode !== undefined) finish(`Guest exited (${data.exitCode})`)
      }
      current.send = line => serial.send(new TextEncoder().encode(line + '\r'))
      worker.postMessage({ image: new URL(`${import.meta.env.BASE_URL}emulator/x64-debian.wasm`, location.href).href, serial: serial.buffer })
    } catch (error) {
      if (session.current !== current) return
      current.dispose()
      setStatus(error instanceof Error ? error.message : String(error))
    }
  }

  return <section aria-label="Experimental x64 Linux" className="section">
    <div className="section-head"><h2>Experimental x64 Linux</h2>
      <div className="actions">
        <button className="btn" disabled={!supported || x86Active || Boolean(session.current)} onClick={() => void start()}>Boot Debian x64</button>
        <button className="btn" disabled={!session.current} onClick={() => { session.current?.dispose(); setStatus('Stopped') }}>Stop Debian</button>
      </div>
    </div>
    <p role="status">{!supported ? 'This browser needs cross-origin isolation, SharedArrayBuffer, and Web Workers to run this guest.' : x86Active ? 'Stop the active X86 guest before booting Debian.' : status}</p>
    <p className="plain-note">Prepared Debian image · serial console · temporary filesystem · guest networking disabled</p>
    <pre ref={transcript} className="x64-transcript" aria-label="Debian serial output">{output}</pre>
    <form className="actions" onSubmit={event => {
      event.preventDefault()
      if (!session.current?.send) return
      if (session.current.send(command)) setCommand('')
      else setStatus('Serial input is busy. Wait for the guest and try again.')
    }}>
      <input aria-label="Debian shell command" value={command} maxLength={1024} disabled={!session.current} onChange={event => setCommand(event.target.value)} />
      <button className="btn" disabled={!session.current}>Send command</button>
    </form>
  </section>
}
