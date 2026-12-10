export const releaseRepository = 'https://github.com/Krishu04rajput/-WebFusion'
const platforms = { windows: ['exe'], macos: ['dmg'], linux: ['AppImage', 'deb'] }

export interface Artifact {
  version: string
  platform: keyof typeof platforms
  architecture: 'x64' | 'arm64'
  packageType: string
  url: string
  bytes: number
  sha256: string
  releaseDate: string
  minimumOS: string
  status: 'published'
}

export function parseManifest(value: unknown): Artifact[] {
  if (!Array.isArray(value)) throw new Error('Invalid download manifest.')
  return value.filter((item): item is Artifact => {
    if (!item || typeof item !== 'object' || !Object.hasOwn(platforms, item.platform)) return false
    if (item.status !== 'published' || typeof item.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(item.version)
      || !['x64', 'arm64'].includes(item.architecture) || typeof item.packageType !== 'string'
      || typeof item.url !== 'string' || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(item.sha256)
      || !Number.isSafeInteger(item.bytes) || item.bytes <= 0 || typeof item.minimumOS !== 'string' || !item.minimumOS.trim()
      || typeof item.releaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.releaseDate)
      || !Number.isFinite(Date.parse(item.releaseDate))) return false
    if (!platforms[item.platform as Artifact['platform']].includes(item.packageType)) return false
    const prefix = `${releaseRepository}/releases/download/v${item.version}/`
    const filename = item.url.slice(prefix.length)
    return item.url.startsWith(prefix) && /^[\w.-]+$/.test(filename) && filename.endsWith(`.${item.packageType}`)
  })
}
