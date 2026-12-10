import { useEffect, useState } from 'react'
import { parseManifest, releaseRepository, type Artifact } from '../releases/manifest'

const platforms = {
  windows: { label: 'Windows', guide: 'Run the .exe installer. Install QEMU separately to start guest machines. The preview installer is unsigned.' },
  macos: { label: 'macOS', guide: 'Open the .dmg and drag WEBCORE to Applications. Install QEMU separately, for example with brew install qemu. The preview is not notarized.' },
  linux: { label: 'Linux', guide: 'On a supported Debian-based distribution, install the .deb with sudo apt install ./webcore-linux-x64.deb. APT installs Python, Tk and QEMU dependencies.' },
  ios: { label: 'iOS / iPadOS', guide: 'In Safari, open WEBCORE, tap Share, then Add to Home Screen. Guest compatibility follows the browser edition.' },
}
type Platform = keyof typeof platforms

function detectPlatform(): Platform | '' {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/i.test(ua)) return ''
  if (/Windows/i.test(ua)) return 'windows'
  if (/Macintosh/i.test(ua)) return 'macos'
  return /Linux/i.test(ua) ? 'linux' : ''
}

export function Download() {
  const [platform, setPlatform] = useState<Platform | ''>(detectPlatform)
  const [architecture, setArchitecture] = useState('')
  const [artifacts, setArtifacts] = useState<Artifact[]>()
  const [status, setStatus] = useState('')
  useEffect(() => {
    const abort = new AbortController()
    const client = navigator as Navigator & { userAgentData?: { getHighEntropyValues(keys: string[]): Promise<{ architecture?: string; bitness?: string }> } }
    void client.userAgentData?.getHighEntropyValues(['architecture', 'bitness']).then(info => {
      if (!abort.signal.aborted && info.bitness === '64') setArchitecture(info.architecture === 'arm' ? 'arm64' : info.architecture === 'x86' ? 'x64' : '')
    }).catch(() => {})
    void fetch(`${import.meta.env.BASE_URL}release-manifest.json`, { signal: abort.signal }).then(response => {
      if (!response.ok) throw new Error('Could not load downloads.')
      return response.json()
    }).then(value => setArtifacts(parseManifest(value))).catch(() => {
      if (!abort.signal.aborted) setStatus('Release information is temporarily unavailable.')
    })
    return () => abort.abort()
  }, [])
  const available = artifacts?.filter(artifact => artifact.platform === platform)
    .sort((a, b) => Number(b.architecture === architecture) - Number(a.architecture === architecture) || b.releaseDate.localeCompare(a.releaseDate))
  return <section aria-label="WEBCORE downloads">
    <div className="setting-row">
      <div><strong>Desktop packages</strong><small>Choose your operating system to see published installers.</small></div>
      <select aria-label="Download platform" value={platform} onChange={event => setPlatform(event.target.value as Platform | '')}>
        <option value="">Choose a platform</option>
        {Object.entries(platforms).map(([id, data]) => <option value={id} key={id}>{data.label}</option>)}
      </select>
    </div>
    {platform ? <p className="plain-note">{platforms[platform].guide}</p> : <p className="plain-note">A desktop installer could not be recommended for this device. Select a platform manually or continue in the browser.</p>}
    {platform && platform !== 'ios' && artifacts && !available?.length && <p className="empty">Coming Soon · {platforms[platform].label}</p>}
    {platform === 'ios' && <p className="plain-note">Home Screen installation uses WEBCORE Web. Native iOS package · Coming Soon</p>}
    {available?.map(artifact => <div key={artifact.url} className="setting-row">
      <div><strong>WEBCORE {artifact.version} · {artifact.architecture} · {artifact.packageType}</strong>
        <small>{artifact.releaseDate} · {(artifact.bytes / 1048576).toFixed(1)} MiB · {artifact.minimumOS}</small>
        <small>SHA-256 <code style={{ overflowWrap: 'anywhere' }}>{artifact.sha256}</code></small>
      </div>
      <a className="btn" href={artifact.url}>Download {artifact.packageType}</a>
    </div>)}
    {!artifacts && !status && <p role="status">Loading release information…</p>}
    {status && <p role="status">{status}</p>}
    <p className="plain-note">Compare your download’s SHA-256 with the published checksum before installing.</p>
    <a href={`${releaseRepository}/releases`}>Release history and notes</a>
  </section>
}
