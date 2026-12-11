import { useEffect, useRef, useState, type FormEvent } from 'react'
import { bootOrderLabels, diskSizes, guestCompatibility, guestMemoryOptions, guestRequirements, maximumDiskMiB, maximumRamMiB, networkAdapters, validateProfile, type BootOrder, type Profile } from '../core/profiles'
import { isLiveGuest, liveGuestPresets } from '../core/guest-presets'
import { browserRamBudget, deviceResources, memoryAdvisory } from '../platform/resources'
import { analyzeEngine, engineCapabilities, type EnginePreference } from '../engines/registry'
import type { IsoMetadata } from '../media/iso'

interface Props {
  profile: Profile
  existing: boolean
  media: IsoMetadata[]
  disabled: boolean
  onImport(file: File): Promise<IsoMetadata>
  onSave(profile: Profile): Promise<void>
  onClose(): void
}

export function ProfileDialog({ profile, existing, media, disabled, onImport, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(profile)
  const [customRam, setCustomRam] = useState(false)
  const [customDisk, setCustomDisk] = useState(false)
  const { memoryGiB } = deviceResources()
  const ramBudget = browserRamBudget(memoryGiB)
  const requirements = guestRequirements[draft.os]
  const advisory = memoryAdvisory(deviceResources().memoryGiB, draft.ram, draft.diskMiB)
  const selectedIso = media.find(iso => iso.id === draft.isoId)
  const detectedAndroid = `Android-x86 ${selectedIso?.androidVersion}` as Profile['os']
  const suggestedGuest = selectedIso?.guest ?? (selectedIso?.detection?.architecture === 'x86' && Object.hasOwn(guestRequirements, detectedAndroid) ? detectedAndroid : undefined)
  const analysis = analyzeEngine(draft.engine, selectedIso)
  const x86Settings = analysis.engine === 'x86' && !['ARM', 'ARM64'].includes(analysis.architecture)
  const applyPreset = (guest: Profile['os']) => setDraft(current => ({
    ...current, os: guest, ram: Math.min(guestRequirements[guest].ram, ramBudget),
    diskMiB: current.diskMiB ?? (guest === 'Project Iceberg N 0.11.4' ? guestRequirements[guest].disk : undefined) ?? (guest.startsWith('Android-x86') && guest !== 'Android-x86 4.4' ? 8192 : undefined),
    bootOrder: guest === 'Tiny Core Linux 11.0' && !current.diskMiB ? 'auto' : 'cdrom', network: 'off',
    ...(guest.startsWith('Android-x86') ? { engine: 'x86' as const, firmware: 'BIOS' as const } : {}),
  }))
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    try {
      if (!existing && analysis.reason && analysis.engine === 'x64') throw new Error(analysis.reason)
      await onSave(validateProfile(draft))
    }
    catch (error) { setError(error instanceof Error ? error.message : String(error)) }
  }

  return <dialog className="modal" ref={dialog} onCancel={onClose}>
    <form onSubmit={save}>
      <h3>{existing ? 'Edit machine configuration' : 'Create machine profile'}</h3>
      <p>Configure guest memory, installation media, and local storage.</p>
      <div className="field"><label htmlFor="machine-name">Machine name</label><input id="machine-name" required maxLength={40} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></div>
      <div className="field"><label htmlFor="guest-os">Operating system</label><select id="guest-os" value={draft.os} onChange={event => {
        const os = event.target.value as Profile['os']
        if (isLiveGuest(os) || os.startsWith('Android-x86')) applyPreset(os)
        else setDraft({ ...draft, os })
      }}>{Object.keys(guestCompatibility).map(os => <option key={os}>{os}</option>)}</select></div>
      <div className="field"><label htmlFor="boot-media">Boot media</label><select id="boot-media" value={draft.isoId} onChange={event => setDraft({ ...draft, isoId: event.target.value })}><option value="">No ISO attached</option>{media.map(iso => <option key={iso.id} value={iso.id}>{iso.name}</option>)}</select></div>
      {suggestedGuest && <div className="field">
        <p>{suggestedGuest} image identified · {isLiveGuest(suggestedGuest) ? liveGuestPresets[suggestedGuest].status : 'Experimental'}</p>
        {draft.os.startsWith('Android-x86') && draft.os !== suggestedGuest && <p>The selected Android preset differs from the detected image.</p>}
        {suggestedGuest.startsWith('Android-x86') && <p>For a blank screen, try the ISO's VESA or nomodeset boot entry when available.</p>}
        <button className="btn" type="button" onClick={() => applyPreset(suggestedGuest)}>Use suggested preset</button>
      </div>}
      <div className="field">
        <label htmlFor="execution-engine">Execution engine</label>
        <select id="execution-engine" value={draft.engine ?? 'legacy'} onChange={event => setDraft({ ...draft, engine: event.target.value as EnginePreference })}>
          <option value="legacy" disabled>Auto (existing BIOS policy)</option>
          <option value="auto">AUTO</option><option value="x86">X86 ENGINE</option><option value="x64" disabled={profile.engine !== 'x64'}>X64 (custom boot unavailable)</option>
        </select>
        <p>{engineCapabilities[analysis.engine].label} · {analysis.architecture} · {analysis.confidence}</p>
        {analysis.advisory && <p className="plain-note">{analysis.advisory}</p>}
        {selectedIso?.detection && <p>{selectedIso.detection.evidence}</p>}
        {analysis.reason && <p className="plain-note">{draft.engine === 'x64' && !draft.isoId && !draft.diskMiB ? 'Start opens the prepared Linux launcher for Debian or Ubuntu.' : analysis.reason}</p>}
      </div>
      {x86Settings && <>
      <div className="field">
        <label htmlFor="guest-memory">Memory</label>
        <select id="guest-memory" value={customRam ? 'custom' : draft.ram} onChange={event => {
          setCustomRam(event.target.value === 'custom')
          if (event.target.value !== 'custom') setDraft({ ...draft, ram: Number(event.target.value) })
        }}>
          {[...new Set([...guestMemoryOptions, draft.ram])].filter(size => size > 0).sort((a, b) => a - b).map(size => <option key={size} value={size} disabled={size > ramBudget}>{size} MiB</option>)}
          <option value="custom">Custom memory</option>
        </select>
        {customRam && <label>Custom memory (MiB)<input type="number" required min={1} max={ramBudget} step={1} value={draft.ram || ''} onChange={event => setDraft({ ...draft, ram: Number(event.target.value) })} /></label>}
        <p>v86 maximum {maximumRamMiB} MiB. This session’s budget is {ramBudget} MiB{memoryGiB === undefined ? ' because this browser does not report device memory' : ' based on the browser’s device memory estimate'}. For this preset, plan for at least {requirements.minimumRam} MiB; {requirements.ram} MiB recommended.</p>
        {draft.ram > ramBudget && <p role="status">This profile requests {draft.ram} MiB. Choose {ramBudget} MiB or less to start it in this browser.</p>}
      </div>
      <div className="field">
        <label htmlFor="virtual-disk">Virtual hard disk</label>
        <select id="virtual-disk" disabled={Boolean(profile.diskMiB)} value={customDisk ? 'custom' : draft.diskMiB ?? 0} onChange={event => {
          setCustomDisk(event.target.value === 'custom')
          if (event.target.value !== 'custom') setDraft({ ...draft, diskMiB: Number(event.target.value) || undefined })
        }}>
          <option value={0}>No virtual disk</option>
          {[...new Set([...diskSizes, draft.diskMiB ?? 0])].filter(Boolean).sort((a, b) => a - b).map(size => <option key={size} value={size}>{size >= 1024 ? `${size / 1024} GiB` : `${size} MiB`}</option>)}
          <option value="custom">Custom capacity</option>
        </select>
        {customDisk && <label>Custom disk capacity (MiB)<input type="number" required min={1} max={maximumDiskMiB} step={1} value={draft.diskMiB ?? ''} onChange={event => setDraft({ ...draft, diskMiB: Number(event.target.value) || undefined })} /></label>}
        {requirements.minimumDisk > 0 && <p>Installation planning minimum {requirements.minimumDisk} MiB; {requirements.disk} MiB recommended.</p>}
        {Boolean(profile.diskMiB) && <p>Grow this disk from Storage while its machine is stopped.</p>}
      </div>
      <div className="field">
        <label htmlFor="boot-order">Boot order</label>
        <select id="boot-order" value={draft.bootOrder ?? 'auto'} onChange={event => setDraft({ ...draft, bootOrder: event.target.value as BootOrder })}>
          {Object.entries(bootOrderLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <p>Automatic prefers an attached ISO. The BIOS can try the other device if the first cannot boot.</p>
      </div>
      <div className="field">
        <label htmlFor="guest-network">Guest networking</label>
        <select id="guest-network" disabled={draft.networkAdapter === 'none'} value={draft.network ?? 'off'} onChange={event => setDraft({ ...draft, network: event.target.value as Profile['network'] })}>
          <option value="off">Disconnected</option>
          <option value="isolated">Isolated test link</option>
        </select>
        <p>Use a guest Ethernet driver and static IPv4 settings to reach the browser-local ping peer.</p>
      </div>
      <div className="field">
        <label htmlFor="network-adapter">Network adapter</label>
        <select id="network-adapter" value={draft.networkAdapter ?? 'ne2k'} onChange={event => {
          const networkAdapter = event.target.value as Profile['networkAdapter']
          setDraft({ ...draft, networkAdapter, network: networkAdapter === 'none' ? 'off' : draft.network })
        }}>
          {Object.entries(networkAdapters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <p>Use NE2000 for FreeDOS. VirtIO requires a guest driver.</p>
      </div>
      <div className="field">
        <label htmlFor="guest-audio">Guest sound</label>
        <select id="guest-audio" value={draft.audio ? 'on' : 'off'} onChange={event => setDraft({ ...draft, audio: event.target.value === 'on' })}>
          <option value="off">Off</option>
          <option value="on">PC speaker and Sound Blaster 16</option>
        </select>
      </div>
      <div className="field"><label htmlFor="firmware">Firmware</label><select id="firmware" value={draft.firmware ?? 'BIOS'} onChange={() => setDraft({ ...draft, firmware: 'BIOS' })}><option>BIOS</option></select><p>1 virtual CPU · UEFI unavailable</p></div>
      </>}
      <input type="file" accept=".iso"  ref={picker} onChange={async event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setError('')
        try {
          const iso = await onImport(file)
          setDraft(current => ({ ...current, isoId: iso.id }))
        } catch (error) {
          setError(error instanceof Error ? error.message : String(error))
        }
      }} />
      {x86Settings && advisory && <p className="plain-note">{advisory}</p>}
      <button className="btn" type="button" disabled={disabled} onClick={() => picker.current?.click()}>Browse ISO</button>
      {error && <p className="error" role="alert">{error}</p>}
      <p>Review · {draft.os} · {engineCapabilities[analysis.engine].label}{x86Settings ? ` · BIOS · ${draft.ram} MiB RAM · ${draft.diskMiB ?? 0} MiB disk` : ' · System boot unavailable'}</p>
      <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={disabled}>{existing ? 'Save configuration' : 'Create profile'}</button></div>
    </form>
  </dialog>
}
