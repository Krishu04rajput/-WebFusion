import { useEffect, useRef, useState } from 'react'
import { serialChannel } from '../engines/x64/serial'
import { loadUbuntu, UbuntuTransfer, ubuntuBootstrap, ubuntuReady } from '../engines/x64/ubuntu'
import { claimRuntimeSlot } from '../platform/resources'

const terminalEscape = new RegExp(String.fromCharCode(27) + '\\[[0-?]*[ -/]*[@-~]', 'g')

export function X64Lab({ x86Active }: { x86Active: boolean }) {
  const [guest, setGuest] = useState<'Debian' | 'Ubuntu'>('Debian')
  const [inputReady, setInputReady] = useState(false)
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
    const abort = new AbortController()
    let release: (() => void) | undefined
    let worker: Worker | undefined
    let timeout: number | undefined
    const current = {
      dispose() {
        abort.abort()
        window.clearTimeout(timeout)
        worker?.terminate()
        release?.()
        if (session.current === current) session.current = undefined
      },
      send: undefined as ((line: string) => boolean) | undefined,
    }
    session.current = current
    setInputReady(false)
    setCommand('')
    setOutput('')
    setStatus(guest === 'Ubuntu' ? 'Verifying Ubuntu Base…' : 'Loading the prepared Debian image…')
    try {
      release = await claimRuntimeSlot()
      if (session.current !== current) { release(); return }
      const ubuntu = guest === 'Ubuntu' ? await loadUbuntu(abort.signal) : undefined
      if (session.current !== current) return
      const serial = serialChannel()
      const encoder = new TextEncoder()
      let stage = ubuntu ? 'boot' : 'ready'
      let tail = ''
      let lastProgress = -1
      const transfer = ubuntu && new UbuntuTransfer(ubuntu, serial)
      const progress = (percent: number) => {
        if (percent !== lastProgress) setStatus(`Loading Ubuntu Base · ${lastProgress = percent}%`)
      }
      worker = new Worker(new URL('../engines/x64/linux.worker.ts', import.meta.url), { type: 'module' })
      const finish = (message: string) => { current.dispose(); setInputReady(false); setStatus(message) }
      timeout = window.setTimeout(() => finish('The selected guest did not start before the timeout.'), ubuntu ? 900000 : 180000)
      worker.onerror = event => finish(event.message || 'The Debian worker stopped unexpectedly.')
      worker.onmessage = ({ data }) => {
        if (typeof data.output === 'string') {
          tail = (tail + data.output.replace(terminalEscape, '')).slice(-4096)
          if (ubuntu && stage === 'boot' && /root@[^\r\n]*[#$] /.test(tail)) {
            stage = 'receiver'
            serial.send(encoder.encode(ubuntuBootstrap()))
            setStatus('Preparing the Ubuntu filesystem inside the guest…')
          } else if (transfer && stage === 'receiver' && tail.includes(ubuntuReady)) {
            stage = 'transfer'
            tail = ''
            try { progress(transfer.next()) }
            catch (error) { finish(String(error)) }
          } else if (transfer && stage === 'transfer' && /WC-(ACK|RETRY)\r?\n/.test(tail)) {
            const retry = tail.includes('WC-RETRY')
            tail = ''
            try { progress(retry ? transfer.next(true) : transfer.acknowledge()) }
            catch (error) { finish(String(error)) }
            return
          } else if (stage === 'transfer' && tail.includes('Ubuntu extraction failed')) {
            finish('Ubuntu Base could not be extracted in the guest.')
          } else if (stage === 'transfer' && tail.includes('VERSION_ID="26.04"') && tail.includes('ubuntu-x64# ')) {
            stage = 'ready'
            window.clearTimeout(timeout)
            setInputReady(true)
            setStatus('Ubuntu 26.04.1 LTS shell ready')
          }
          setOutput(previous => (previous + data.output.replace(/\r/g, '').replace(terminalEscape, '')).slice(-65536))
        }
        if (data.status) {
          if (!ubuntu) { window.clearTimeout(timeout); setInputReady(true) }
          setStatus(data.status)
        }
        if (data.error) finish(data.error)
        if (data.exitCode !== undefined) finish(`Guest exited (${data.exitCode})`)
      }
      current.send = line => serial.send(encoder.encode(line + '\r'))
      worker.postMessage({ image: new URL(`${import.meta.env.BASE_URL}emulator/x64-debian.wasm`, location.href).href, serial: serial.buffer })
    } catch (error) {
      if (session.current !== current) return
      current.dispose()
      setStatus(error instanceof Error ? error.message : String(error))
    }
  }

  return <section aria-label="Experimental x64 Linux" className="section">
    <div className="section-head"><div><h2>X64 LINUX ENGINE</h2><p className="plain-note">{supported ? 'Prepared guests · Experimental' : 'Browser requirements unmet'}</p></div>
      <div className="actions">
        <select aria-label="Linux distribution" value={guest} disabled={Boolean(session.current)} onChange={event => setGuest(event.target.value === 'Ubuntu' ? 'Ubuntu' : 'Debian')}>
          <option value="Debian">Debian x64</option><option value="Ubuntu">Ubuntu Base 26.04.1 LTS x64</option>
        </select>
        <button className="btn" disabled={!supported || x86Active || Boolean(session.current)} onClick={() => void start()}>Boot {guest} x64</button>
        <button className="btn" disabled={!session.current} onClick={() => { session.current?.dispose(); setInputReady(false); setStatus('Stopped') }}>Stop {guest}</button>
      </div>
    </div>
    <p role="status">{!supported ? 'This browser needs cross-origin isolation, SharedArrayBuffer, and Web Workers to run this guest.' : x86Active ? 'Stop the active X86 guest before booting Debian.' : status}</p>
    <p className="plain-note">{guest === 'Ubuntu' ? 'Ubuntu Base userspace on the prepared Linux kernel' : 'Prepared Debian image'} · serial console · temporary filesystem · guest networking disabled. Custom ISO and disk boot are unsupported.</p>
    <pre ref={transcript} className="x64-transcript" aria-label="Debian serial output">{output}</pre>
    <form className="actions" onSubmit={event => {
      event.preventDefault()
      if (!inputReady || !session.current?.send) return
      if (session.current.send(command)) setCommand('')
      else setStatus('Serial input is busy. Wait for the guest and try again.')
    }}>
      <input aria-label="Debian shell command" value={command} maxLength={1024} disabled={!inputReady} onChange={event => setCommand(event.target.value)} />
      <button className="btn" disabled={!inputReady}>Send command</button>
    </form>
  </section>
}
