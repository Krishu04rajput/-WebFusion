import { Download } from './Download'
import { Snapshots } from './Snapshots'
import { X64Lab } from './X64Lab'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { diagnose } from '../core/diagnostics'
import { Machine } from '../core/machine'
import { bootOrderLabels, guestRequirements, networkAdapters, type Profile } from '../core/profiles'
import { guestAddress, netmask, peerAddress } from '../emulator/isolated-network'
import { osCompatibility } from '../engines/os-compatibility'
import { analyzeEngine, engineCapabilities, EngineManager } from '../engines/registry'
import { v86Engine } from '../emulator/v86'
import { importIso } from '../media/import'
import { inspectBootCatalog, type IsoMetadata } from '../media/iso'
import { capabilities, formatBytes, storageStatus } from '../platform/capabilities'
import { deviceResources, memoryAdvisory } from '../platform/resources'
import { Library } from '../storage/library'
import { Performance } from './Performance'
import { ProfileDialog } from './ProfileDialog'

const library = new Library()
const engines = new EngineManager({ x86: v86Engine })
const machine = new Machine({ boot: options => engines.resolve(options.engineId ?? 'x86').boot(options) })
const support = capabilities()
const pages = ['Overview', 'Virtual machines', 'ISO library', 'Storage', 'Performance', 'Engines', 'Settings', 'Download'] as const
type Page = typeof pages[number] | 'Console'

const descriptions: Record<Page, string> = {
  Overview: 'Your local virtualization workspace.',
  'Virtual machines': 'Machine profiles saved in this browser.',
  'ISO library': 'Installation media stored on this device.',
  Storage: 'Browser-managed storage for this workspace.',
  Performance: 'Runtime allocation and browser capabilities.',
  Download: 'Official packages and installation instructions.',
  Engines: 'Execution backends and available virtual hardware.',
  Settings: 'Local execution and device capabilities.',
  Console: 'Guest VGA output and machine controls.',
}

function downloadDisk(image: Blob, name: string, extension = 'img') {
  const url = URL.createObjectURL(image)
  const link = document.createElement('a')
  link.href = url
  link.download = `${name.replace(/[^a-z0-9 _.-]/gi, '_')}.${extension}`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function Workspace() {
  const [page, setPage] = useState<Page>('Overview')
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [media, setMedia] = useState<IsoMetadata[]>([])
  const [editing, setEditing] = useState<Profile>()
  const [consoleId, setConsoleId] = useState('')
  const [storage, setStorage] = useState<Awaited<ReturnType<typeof storageStatus>>>()
  const [snapshots, setSnapshots] = useState<Awaited<ReturnType<typeof library.snapshots>>>([])
  const [savedDisks, setSavedDisks] = useState<Awaited<ReturnType<typeof library.savedDisks>>>(new Map())
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [writing, setWriting] = useState(false)
  const [audioEnabled, setAudioEnabled] = useState(false)
  const [audioPending, setAudioPending] = useState(false)
  const [scale, setScale] = useState(1)
  const picker = useRef<HTMLInputElement>(null)
  const backupPicker = useRef<HTMLInputElement>(null)
  const diskPicker = useRef<HTMLInputElement>(null)
  const display = useRef<HTMLDivElement>(null)
  const session = useSyncExternalStore(machine.subscribe, machine.snapshot)
  const active = ['Starting', 'Running', 'Paused', 'Stopping'].includes(session.phase)
  const consoleProfile = profiles.find(profile => profile.id === consoleId)
  const consoleEngine = consoleProfile && analyzeEngine(consoleProfile.engine, media.find(iso => iso.id === consoleProfile.isoId))
  const consoleMemoryAdvisory = consoleProfile && memoryAdvisory(deviceResources().memoryGiB, consoleProfile.ram, consoleProfile.diskMiB)
  const diagnostics = consoleProfile && {
    activity: session.activity,
    diagnostic: diagnose(session.detail),
    configuration: {
      engine: consoleEngine?.engine,
      enginePreference: consoleProfile.engine ?? 'legacy',
      architecture: consoleEngine?.architecture,
      confidence: consoleEngine?.confidence,
      ramMiB: session.ram ?? consoleProfile.ram,
      configuredRamMiB: consoleProfile.ram,
      diskMiB: consoleProfile.diskMiB ?? 0,
      bootOrder: consoleProfile.bootOrder ?? 'auto',
    },
    browser: support,
  }
  const visibleGuest = consoleId === session.id && (session.phase === 'Running' || session.phase === 'Paused')

  const report = (problem: unknown) => setError(problem instanceof Error ? problem.message : String(problem))

  const refresh = async () => {
    const [profiles, media, disks, snapshots] = await Promise.all([library.profiles(), library.media(), library.savedDisks(), library.snapshots()])
    setSavedDisks(disks)
    setSnapshots(snapshots)
    setProfiles(profiles)
    setMedia(media)
    void storageStatus().then(setStorage).catch(() => setStorage(undefined))
  }

  useEffect(() => { void refresh().catch(report) }, [])
  useEffect(() => {
    if (page !== 'Storage') return
    void library.savedDisks().then(setSavedDisks).catch(report)
    void storageStatus().then(setStorage).catch(() => setStorage(undefined))
  }, [page, session.phase])
  useEffect(() => {
    machine.input(false)
    if (!visibleGuest || page !== 'Console') return
    machine.scale(scale)
    if (document.activeElement === display.current) machine.input(session.phase === 'Running')
  }, [page, scale, session.phase, visibleGuest])

  const perform = (operation: () => unknown) => {
    setError('')
    void Promise.resolve().then(operation).catch(report)
  }

  const saveImport = async (file: File) => {
    setWriting(true)
    setNotice(`Validating ${file.name}…`)
    try {
      const { file: data, ...metadata } = await importIso(file)
      const saved = await library.saveIso({ ...metadata, file: data })
      await refresh()
      setNotice(saved.id === metadata.id ? `Imported ${saved.name}` : `Already in library · ${saved.name}`)
      return saved
    } catch (error) {
      setNotice('')
      throw error
    } finally {
      setWriting(false)
    }
  }

  const importDisk = async (file: File) => {
    setWriting(true)
    setNotice('')
    try {
      const profile = await library.importDisk(file, crypto.randomUUID())
      await refresh()
      setNotice(`Imported “${profile.name}” as a new machine.`)
    } finally {
      setWriting(false)
    }
  }

  const newProfile = () => setEditing({ id: crypto.randomUUID(), name: '', os: 'FreeDOS', engine: 'auto', ram: (deviceResources().memoryGiB ?? Infinity) <= 1 ? 16 : 32, isoId: '' })
  const openConsole = (id: string) => {
    setConsoleId(id)
    setPage('Console')
  }
  const start = (profile: Profile) => {
    if (profile.engine === 'x64' && !profile.isoId && !profile.diskMiB) {
      setPage('Engines')
      return
    }
    if (!profile.isoId && !profile.diskMiB) {
      setEditing(profile)
      setNotice('Attach boot media or a virtual disk in machine configuration.')
      return
    }
    openConsole(profile.id)
    setScale(1)
    setAudioEnabled(false)
    const knownMedia = media.find(item => item.id === profile.isoId)
    // This verified image has a fixed firmware-level minimum. Keep the saved
    // profile intact and apply the minimum only while booting this exact ISO.
    const ram = knownMedia?.guest === 'Project Iceberg N 0.11.4'
      ? Math.max(profile.ram, guestRequirements[knownMedia.guest].minimumRam)
      : profile.ram
    perform(() => machine.start({ ...profile, ram }, async () => {
      if (!profile.isoId) {
        return { disk: await library.openDisk(profile), engineId: 'x86' }
      }
      const stored = await library.file(profile.isoId)
      const iso = knownMedia
      if (!stored || !iso || stored.file.size !== iso.size) throw new Error('The attached ISO is missing or incomplete. Import the media again.')
      const file = new File([stored.file], iso.name)
      const catalog = (!iso.detection || iso.detection.architecture === 'Unknown') && iso.architecture !== 'x86' ? await inspectBootCatalog(file) : undefined
      const inspected = catalog ? { ...iso, ...catalog } : iso
      const analysis = analyzeEngine(profile.engine, inspected)
      if (analysis.reason) throw new Error(analysis.reason)
      if (iso.guest && ram < guestRequirements[iso.guest].minimumRam) {
        throw new Error(`Insufficient RAM for ${iso.guest}. Set at least ${guestRequirements[iso.guest].minimumRam} MiB or apply its suggested preset in machine configuration.`)
      }
      const disk = await library.openDisk(profile)
      if (iso.guest === 'Tiny Core Linux 11.0' && !disk && profile.bootOrder !== 'cdrom') {
        return { liveDisk: await stored.file.arrayBuffer(), engineId: analysis.engine }
      }
      return { media: file, disk, engineId: analysis.engine }
    }, display.current!, () => {
      const analysis = analyzeEngine(profile.engine, knownMedia?.detection ? knownMedia : undefined)
      if (analysis.reason) throw new Error(analysis.reason)
    }))
  }

  const machineControls = (profile: Profile, compact = false) => {
    const current = active && session.id === profile.id
    return <div className="vm-actions">
      <button className="inline-btn" disabled={session.phase === 'Stopping' || (active && !current)} onClick={() => current ? perform(() => machine.stop()) : start(profile)}>{current ? session.phase === 'Starting' ? 'Cancel boot' : 'Stop' : 'Start'}</button>
      <button className="inline-btn" onClick={() => openConsole(profile.id)}>Console</button>
      {!compact && <>
        {current && ['Running', 'Paused'].includes(session.phase) && <button className="inline-btn" onClick={() => perform(() => machine.togglePause())}>{session.phase === 'Paused' ? 'Resume' : 'Pause'}</button>}
        {current && session.phase === 'Running' && <button className="inline-btn" onClick={() => perform(() => machine.reset())}>Reset</button>}
        <button className="inline-btn" disabled={current} onClick={() => setEditing(profile)}>Edit</button>
        <button className="inline-btn" disabled={current || writing} onClick={() => perform(async () => {
          setWriting(true)
          try {
            const copy = await library.duplicateProfile(profile.id, crypto.randomUUID())
            await refresh()
            setNotice(`Created “${copy.name}” from the saved machine.`)
          } finally {
            setWriting(false)
          }
        })}>Duplicate</button>
        <button className="inline-btn" disabled={current || writing} onClick={() => perform(async () => {
          downloadDisk(await library.exportMachine(profile), profile.name, 'webcore')
        })}>Export machine</button>
        <button className="inline-btn" disabled={current || writing} onClick={() => {
          if (window.confirm(`Delete “${profile.name}” and its virtual disk?`)) perform(async () => { await library.removeProfile(profile.id); await refresh() })
        }}>Delete</button>
      </>}
    </div>
  }

  const phase = (profile: Profile) => session.id === profile.id ? session.phase : 'Stopped'
  const status = (profile: Profile) => <span className={`state ${phase(profile).toLowerCase()}`}>{phase(profile).toUpperCase()}</span>
  const browse = <button className="btn" disabled={writing} onClick={() => picker.current?.click()}>Import ISO</button>
  const create = <button className="btn primary" onClick={newProfile}>New machine</button>

  return <div className="shell">
    <aside>
      <div className="wordmark">WEB<span>CORE</span></div>
      {([['WORKSPACE', pages.slice(0, 4)], ['SYSTEM', pages.slice(4)]] as const).map(([label, items]) => <div key={label}>
        <div className="nav-caption">{label}</div>
        <nav aria-label={label}>{items.map(item => <button key={item} className={page === item ? 'active' : ''} aria-current={page === item ? 'page' : undefined} onClick={() => setPage(item)}>{item}</button>)}</nav>
      </div>)}
      <div className="side-foot"><strong className={session.phase === 'Running' ? 'live' : ''}>● {active ? `Runtime ${session.phase.toLowerCase()}` : 'Runtime idle'}</strong><p>v86 · Local execution</p></div>
    </aside>
    <main>
      <header><div className="crumb">WORKSPACE &nbsp; / &nbsp; {page.toUpperCase()}</div><div className="header-right">LOCAL SESSION</div></header>
      <div className="page-heading"><div><h1>{page === 'Console' ? consoleProfile?.name ?? 'Console' : page}</h1><div className="subtitle">{descriptions[page]}</div></div>
        <div className="actions">{(page === 'Overview' || page === 'ISO library') && browse}{(page === 'Overview' || page === 'Virtual machines') && <button className="btn" onClick={() => setPage('Engines')}>Run x64 Linux</button>}{(page === 'Overview' || page === 'Virtual machines') && create}</div>
      </div>
      {error && <div role="alert" className="message error">{error} <button className="inline-btn" onClick={() => setError('')}>Dismiss</button></div>}
      {notice && <div role="status" className="message">{notice}</div>}
      {page === 'Overview' && <>
        <div className="overview-stats">{[
          ['Machines', profiles.length, 'Configured profiles'],
          ['Running', Number(session.phase === 'Running'), 'Executing guests'],
          ['ISO library', media.length, 'Local ISO images'],
          ['Runtime', active ? session.phase : session.phase === 'Error' ? 'Error' : 'Idle', 'v86 · browser'],
        ].map(([label, value, note]) => <div className="stat" key={label}><div className="stat-label">{label}</div><div className={`stat-value ${label === 'Runtime' ? 'runtime-value' : ''}`}>{typeof value === 'number' ? String(value).padStart(2, '0') : value}</div><div className="stat-note">{note}</div></div>)}</div>
        <div className="content-grid">
          <div>
            <section className="section"><div className="section-head"><h2>Virtual machines</h2><button className="link" onClick={() => setPage('Virtual machines')}>View inventory →</button></div><div className="vm-list">
              {profiles.length === 0 && <div className="empty">Create a machine profile to start a guest.</div>}
              {profiles.map(profile => <div className="vm" key={profile.id}><div><div className="vm-name">{profile.name}</div><div className="vm-meta">{profile.os} · {profile.ram} MiB RAM · {media.find(item => item.id === profile.isoId)?.name ?? 'No ISO attached'}</div></div><div className="vm-actions">{status(profile)}{machineControls(profile, true)}</div></div>)}
            </div></section>
            <section className="section"><div className="section-head"><h2>Installation media</h2><span className="section-note">ISO FILES</span></div><div className="import-line"><div><strong>Choose an ISO image</strong><p>Select an operating system installer from your device.</p></div><button className="btn" disabled={writing} onClick={() => picker.current?.click()}>Browse</button></div></section>
          </div>
          <div>
            <section className="section"><div className="section-head"><h2>Resource usage</h2></div>
              {[['Guest memory allocated', active && session.ram ? `${session.ram} MiB` : '0 MiB'], ['Host CPU', 'Unavailable'], ['Origin storage', formatBytes(storage?.estimate?.usage)]].map(([label, value]) => <div className="resource" key={label}><div className="resource-top"><span>{label}</span><b>{value}</b></div></div>)}
            </section>
            <section className="section"><div className="section-head"><h2>System status</h2><span className="section-note">DIAGNOSTICS</span></div><div className="activity">{session.detail}<br />WebAssembly · {support.WebAssembly ? 'available' : 'unavailable'}<br />ISO validation · {support['Web Workers'] ? 'worker' : 'main thread'}<br />Networking · {active && profiles.find(profile => profile.id === session.id)?.network === 'isolated' ? 'isolated test link' : 'disconnected'}</div></section>
          </div>
        </div>
      </>}
      {page === 'Virtual machines' && <div className="table-scroll">
        <table className="table"><thead><tr>{['Name', 'Operating system', 'Memory', 'Disk', 'Boot order', 'State', 'Actions'].map(label => <th key={label} scope="col">{label.toUpperCase()}</th>)}</tr></thead>
          <tbody>{profiles.map(profile => <tr key={profile.id}><td>{profile.name}</td><td>{profile.os}</td><td>{profile.ram} MiB</td><td>{profile.diskMiB ? `${profile.diskMiB} MiB` : '—'}</td><td>{bootOrderLabels[profile.bootOrder ?? 'auto']}</td><td>{status(profile)}</td><td>{machineControls(profile)}</td></tr>)}</tbody>
        </table>
        {!profiles.length && <div className="empty">No machine profiles yet.</div>}
      </div>}
      {page === 'ISO library' && <>
        {!media.length && <div className="empty">No ISO images imported.</div>}
        {media.map(iso => <div className="iso-row" key={iso.id}><div><strong>{iso.name}</strong><small>{formatBytes(iso.size)} · {iso.type} · {iso.detection?.architecture ?? iso.architecture ?? 'Architecture unknown'} · {iso.detection?.confidence ?? 'Legacy inspection'} · {profiles.filter(profile => profile.isoId === iso.id).map(profile => profile.name).join(', ') || 'Unattached'}</small></div>
          <div className="actions"><span className={`tag ${iso.compatibility === 'SUPPORTED' ? 'local' : ''}`}>{iso.compatibility ?? 'EXPERIMENTAL'}</span><button className="inline-btn" disabled={writing || (active && profiles.some(profile => profile.isoId === iso.id && profile.id === session.id))} onClick={() => {
            if (window.confirm(`Remove “${iso.name}” from the library and detach it from profiles?`)) perform(async () => { await library.removeIso(iso.id); await refresh() })
          }}>Remove</button></div>
        </div>)}
        <p className="plain-note">Validation checks the BIOS boot catalog. Guest compatibility depends on CPU and device requirements.</p>
      </>}
      {page === 'Storage' && <>
        <div className="setting-row"><strong>Origin usage / quota</strong><span>{formatBytes(storage?.estimate?.usage)} / {formatBytes(storage?.estimate?.quota)}</span></div>
        <div className="setting-row"><div><strong>Persistent storage</strong><small>{storage?.persisted === undefined ? 'Availability unknown' : storage.persisted ? 'Granted' : 'Browser-managed retention'}</small></div>{support['Persistent storage API'] && storage?.persisted === false && <button className="btn" onClick={() => perform(async () => {
          const granted = await navigator.storage.persist()
          setStorage(await storageStatus())
          setNotice(granted ? 'Persistent storage granted.' : 'The browser declined persistent storage.')
        })}>Request persistence</button>}</div>
        <div className="setting-row"><div><strong>Machine backups</strong><small>Restore a profile, saved disk and attached ISO into a new machine.</small></div>
          <button className="btn" disabled={writing} onClick={() => backupPicker.current?.click()}>Import machine</button>
          <input type="file" aria-label="Import machine backup" accept=".webcore" ref={backupPicker} onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            perform(async () => {
              setWriting(true)
              try {
                const name = await library.importMachine(file, crypto.randomUUID())
                await refresh()
                setNotice(`Restored “${name}” as a new machine.`)
              } finally {
                setWriting(false)
              }
            })
          }} />
        </div>
        <div className="section-head disk-heading"><h2>Virtual hard disks</h2><button className="btn" disabled={writing} onClick={() => diskPicker.current?.click()}>Import disk</button></div>
        <input type="file" aria-label="Import disk file" accept=".img,.raw,.bin" ref={diskPicker} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) perform(() => importDisk(file))
        }} />
        {profiles.filter(profile => profile.diskMiB).map(profile => {
          const saved = savedDisks.get(profile.id)
          return <div className="setting-row" key={profile.id}>
            <div><strong>{profile.name}</strong><small>{profile.diskMiB} MiB IDE disk · {formatBytes(saved?.bytes ?? 0)} stored · {saved?.savedAt ? `Saved ${new Date(saved.savedAt).toLocaleString()}` : saved ? 'Saved disk' : 'Empty disk'}</small></div>
            <div className="actions">
            <button className="btn" disabled={writing || (active && session.id === profile.id)} onClick={() => {
              const value = window.prompt('New disk capacity in MiB (maximum 131072)', String(profile.diskMiB))
              if (value !== null && window.confirm(`Grow the virtual disk to ${value} MiB? The guest partitions will retain their existing sizes.`)) {
                perform(async () => { await library.growDisk(profile, Number(value)); await refresh() })
              }
            }}>Grow disk</button>
            <button className="btn" disabled={writing || active} onClick={() => {
              const name = window.prompt('Disk snapshot name', profile.name)
              if (name === null) return
              const description = window.prompt('Description (optional)', '')
              if (description !== null) perform(async () => {
                await library.createSnapshot(profile.id, crypto.randomUUID(), name, description)
                await refresh()
              })
            }}>Create disk snapshot</button>
            <button className="btn" disabled={!saved || writing} onClick={() => perform(async () => {
              downloadDisk(await library.exportDisk(profile), profile.name)
            })}>Export saved disk</button>
            </div>
          </div>
        })}
        {!profiles.some(profile => profile.diskMiB) && <div className="empty">Import a disk or add one in machine configuration.</div>}
        <p className="plain-note">Import a sector-aligned raw image up to 128 GiB to create a new machine. Pause or stop to save changes before exporting a disk.</p>
      </>}
      {page === 'Storage' && <Snapshots snapshots={snapshots} library={library} perform={perform} refresh={refresh} />}
      {page === 'Download' && <Download />}
      {page === 'Performance' && <Performance machine={machine} session={session} />}
      {page === 'Engines' && <div className="setting-row">
        <div><strong>X86 ENGINE</strong><small>{engineCapabilities.x86.devices}</small><small>BIOS · 1 virtual CPU · {engineCapabilities.x86.maximumRamMiB} MiB engine limit</small></div>
        <span className="tag">AVAILABLE</span>
      </div>}
      {page === 'Engines' && <X64Lab x86Active={active} />}
      {page === 'Settings' && <>
        {osCompatibility.map(guest => <div key={guest.name} className="setting-row">
          <div><strong>{guest.name}</strong><small>{guest.limitations}</small>
            <small>{guest.architecture} · {guest.firmware} · {guest.cpu} · {guest.graphics}</small>
            {guest.minimumRam !== undefined && <small>RAM {guest.minimumRam} MiB minimum / {guest.recommendedRam} MiB recommended · Disk {guest.minimumDisk} MiB minimum / {guest.recommendedDisk} MiB recommended</small>}
          </div>
          <span className="tag">{guest.status}</span>
        </div>)}
        <div className="setting-row"><div><strong>Guest networking</strong><small>Disconnected by default. Enable an isolated test link per machine.</small></div><span className="tag">LOCAL ONLY</span></div>
        {Object.entries(support).map(([feature, available]) => <div className="setting-row" key={feature}><strong>{feature}</strong><span className={`tag ${available ? 'local' : ''}`}>{available ? 'AVAILABLE' : 'UNAVAILABLE'}</span></div>)}
      </>}
      <section hidden={page !== 'Console'} aria-label="Machine console">
        {consoleProfile && consoleEngine && <p className="plain-note">{engineCapabilities[consoleEngine.engine].label}{!consoleEngine.reason && ` · ${consoleProfile.firmware ?? 'BIOS'}`}{consoleEngine.reason && ` · ${consoleEngine.reason}`}</p>}
        {consoleProfile && !consoleEngine?.reason && <p className="plain-note">Network card · {networkAdapters[consoleProfile.networkAdapter ?? 'ne2k']} · {consoleProfile.network === 'isolated' ? 'Isolated test link configured' : 'Link off'}</p>}
        {!consoleEngine?.reason && consoleProfile?.network === 'isolated' && <p className="plain-note">Isolated {networkAdapters[consoleProfile.networkAdapter ?? 'ne2k']} link · guest {guestAddress} · mask {netmask} · ping peer {peerAddress}. Leave gateway and DNS blank.</p>}
        {consoleProfile && session.id === consoleId && session.ram !== undefined && session.ram > consoleProfile.ram && (
          <p className="plain-note">Guest RAM · {session.ram} MiB for this boot · {consoleProfile.ram} MiB saved in the profile</p>
        )}
        {consoleMemoryAdvisory && !consoleEngine?.reason && <p className="plain-note">{consoleMemoryAdvisory}</p>}
        {consoleProfile && consoleEngine?.reason && !active && <button className="btn" onClick={() => setEditing(consoleProfile)}>Edit configuration</button>}
        {consoleEngine?.engine === 'x64' && <button className="btn" onClick={() => setPage('Engines')}>Open x64 Linux launcher</button>}
        <div className="setting-row console-toolbar">
          <div role="status"><strong>{consoleProfile ? phase(consoleProfile) : 'Stopped'}</strong><small>{consoleId === session.id ? session.detail : 'Start the machine to view guest output.'}</small></div>
          <div className="actions">
            {consoleProfile && (consoleId !== session.id || !active) && <button className="btn primary" disabled={active} onClick={() => start(consoleProfile)}>Start</button>}
            {consoleId === session.id && active && <button className="btn" disabled={session.phase === 'Stopping'} onClick={() => perform(() => machine.stop())}>{session.phase === 'Starting' ? 'Cancel boot' : 'Stop'}</button>}
            {visibleGuest && <>
              <button className="btn" onClick={() => perform(() => machine.togglePause())}>{session.phase === 'Paused' ? 'Resume' : 'Pause'}</button>
              {session.phase === 'Paused' && consoleProfile?.diskMiB && <button className="btn" onClick={() => perform(() => {
                const disk = machine.currentDisk()
                if (disk) downloadDisk(disk, `${consoleProfile.name} - recovery`)
              })}>Download current disk</button>}
              <button className="btn" disabled={session.phase !== 'Running'} onClick={() => perform(() => machine.reset())}>Reset</button>
              {consoleProfile?.audio && <button className="btn" disabled={!support['Web Audio'] || session.phase !== 'Running' || audioPending} onClick={() => {
                setAudioPending(true)
                perform(async () => {
                  try {
                    await machine.setAudioEnabled(!audioEnabled)
                    setAudioEnabled(!audioEnabled)
                  } finally {
                    setAudioPending(false)
                  }
                })
              }}>{!support['Web Audio'] ? 'Sound unavailable' : audioEnabled ? 'Mute sound' : 'Unmute sound'}</button>}
              <select aria-label="Display scale" value={scale} onChange={event => setScale(Number(event.target.value))}><option value={0.5}>50%</option><option value={1}>100%</option><option value={1.5}>150%</option><option value={2}>200%</option></select>
              <button className="btn" onClick={() => perform(async () => {
                if (!display.current?.requestFullscreen) throw new Error('Fullscreen is unavailable in this browser.')
                await display.current.requestFullscreen()
                display.current.focus()
              })}>Fullscreen</button>
              <button className="btn" onClick={() => perform(async () => {
                display.current?.focus()
                await machine.capturePointer()
              })}>Capture pointer</button>
              <button className="btn" onClick={() => document.exitPointerLock?.()}>Release pointer</button>
            </>}
          </div>
        </div>
        <div className="display-wrap" hidden={!visibleGuest}><div ref={display} className="display" tabIndex={0} aria-label="Guest display" onClick={() => display.current?.focus()} onFocus={() => machine.input(session.phase === 'Running')} onBlur={() => machine.input(false)} /></div>
        {visibleGuest && <p className="plain-note">Focus the guest display to send keys. Press Esc to release pointer capture.</p>}
      </section>
      {page === 'Console' && consoleProfile && consoleId === session.id && session.activity.length > 0 && (
        <details className="activity runtime-history">
          <summary>Runtime activity</summary>
          {((session.phase === 'Error' || session.phase === 'Paused') && session.detail !== 'CPU paused') && (() => {
            const diagnostic = diagnose(session.detail)
            return <p><strong>{diagnostic.title}</strong> · {diagnostic.details} {diagnostic.action}</p>
          })()}
          <button className="btn" onClick={() => perform(async () => {
            if (!navigator.clipboard) throw new Error('Clipboard access is unavailable. Use Export diagnostics.')
            await navigator.clipboard.writeText(JSON.stringify(diagnostics, null, 2))
            setNotice('Diagnostics copied.')
          })}>Copy diagnostics</button>
          <button className="btn" onClick={() => downloadDisk(new Blob([JSON.stringify(diagnostics, null, 2)], { type: 'application/json' }), 'webcore-runtime', 'json')}>Export diagnostics</button>
          <ol>
            {session.activity.map((entry, index) => (
              <li key={index}><time dateTime={new Date(entry.time).toISOString()}>{new Date(entry.time).toLocaleTimeString()}</time> · {entry.phase} · {entry.detail}</li>
            ))}
          </ol>
        </details>
      )}
      <footer>WEBCORE · V1.1 PREVIEW &nbsp; / &nbsp; Browser-native virtualization</footer>
      <input type="file" aria-label="Import ISO file" accept=".iso" ref={picker} onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) perform(() => saveImport(file))
      }} />
      {editing && <ProfileDialog profile={editing} existing={profiles.some(profile => profile.id === editing.id)} media={media} disabled={writing} onImport={saveImport} onClose={() => setEditing(undefined)} onSave={async profile => {
        setWriting(true)
        try {
          await library.saveProfile(profile)
          await refresh()
          setEditing(undefined)
          setNotice('')
          setPage('Virtual machines')
        } finally {
          setWriting(false)
        }
      }} />}
    </main>
  </div>
}
