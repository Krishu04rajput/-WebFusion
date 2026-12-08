import type { serialChannel } from './serial'

export const ubuntuArchive = 'ubuntu-shell-26.04.1-amd64.bin'
export const ubuntuReady = 'WEBCORE-UBUNTU-TRANSFER'

export async function loadUbuntu(signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}emulator/${ubuntuArchive}`, { signal })
  if (!response.ok || response.headers.get('Content-Type')?.includes('text/html')) {
    throw new Error('Ubuntu Base is missing. Run scripts/x64-ubuntu-fixture.sh.')
  }
  const manifest = await fetch(`${import.meta.env.BASE_URL}emulator/ubuntu-shell.sha256`, { signal })
  const checksum = (await manifest.text()).trim()
  if (!manifest.ok || !/^[0-9a-f]{64}$/.test(checksum)) throw new Error('Ubuntu shell checksum manifest is missing.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') !== checksum) throw new Error('Ubuntu Base checksum mismatch.')
  return bytes
}

export function ubuntuBootstrap() {
  return `mkdir -p /tmp/webcore-ubuntu; stty -echo; printf '\\n%s%s\\n' WEBCORE-UBUNTU- TRANSFER; while IFS= read -r frame; do if [ "$frame" = END ]; then break; fi; size=\${frame%%:*}; payload=\${frame#*:}; if [ "\${#payload}" = "$size" ]; then printf %s "$payload"; printf '\\n%s%s\\n' WC- ACK >&2; else printf '\\n%s%s\\n' WC- RETRY >&2; fi; done > /tmp/webcore-ubuntu.b64; stty sane; if base64 -d /tmp/webcore-ubuntu.b64 | tar -xz -C /tmp/webcore-ubuntu; then chroot /tmp/webcore-ubuntu /bin/bash --noprofile --norc -c 'cat() { local line; while IFS= read -r line; do printf "%s\\n" "$line"; done < "$1"; }; export -f cat; cat /etc/os-release; export PS1="ubuntu-x64# "; exec /bin/bash --noprofile --norc -i'; else printf '%s %s\\n' 'Ubuntu extraction' failed; fi\r`
}

export class UbuntuTransfer {
  private offset = 0
  private retries = 0
  private readonly encoder = new TextEncoder()

  constructor(private readonly bytes: Uint8Array, private readonly serial: ReturnType<typeof serialChannel>) {}

  next(retry = false) {
    const chunkSize = 1536
    if (retry) {
      if (++this.retries > 8) throw new Error('Ubuntu serial transfer repeatedly lost data.')
    } else if (this.offset) {
      this.retries = 0
    }
    const chunk = this.bytes.subarray(this.offset, this.offset + chunkSize)
    const encoded = btoa(String.fromCharCode(...chunk))
    if (!this.serial.send(this.encoder.encode(encoded ? `${encoded.length}:${encoded}\r` : 'END\r'))) {
      throw new Error('Ubuntu serial channel is busy.')
    }
    return Math.floor(this.offset * 100 / this.bytes.length)
  }

  acknowledge() {
    this.offset = Math.min(this.bytes.length, this.offset + 1536)
    return this.next()
  }
}
