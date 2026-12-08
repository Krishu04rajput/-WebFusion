const pageSize = 256 * 1024
const zeroPage = new Blob([new Uint8Array(pageSize)])

export interface DiskSnapshot {
  bytes: number
  base?: Blob
  pages?: Map<number, Blob>
}

export class SparseDisk {
  private readonly pages: Map<number, Blob>
  private readonly pending = new Map<number, Uint8Array>()

  constructor(
    readonly snapshot: DiskSnapshot,
    private readonly save: (pages: Map<number, Blob>) => Promise<void>,
  ) {
    this.pages = new Map(snapshot.pages)
    for (const [index, page] of this.pages) {
      if (!Number.isSafeInteger(index) || index < 0 || index * pageSize >= snapshot.bytes || page.size !== pageSize) {
        throw new Error('The saved disk has an invalid page map. Restore a known-good backup.')
      }
    }
    if ((snapshot.base?.size ?? 0) > snapshot.bytes) throw new Error('The saved disk is larger than its configured capacity.')
  }

  get bytes() { return this.snapshot.bytes }

  private async page(index: number) {
    const saved = this.pages.get(index) ?? this.snapshot.base?.slice(index * pageSize, (index + 1) * pageSize)
    const buffer = new Uint8Array(pageSize)
    if (saved) buffer.set(new Uint8Array(await saved.arrayBuffer()))
    return buffer
  }

  private check(offset: number, length: number) {
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length < 0 || offset + length > this.bytes) {
      throw new Error('The guest disk operation is outside the virtual disk capacity.')
    }
  }

  async read(offset: number, length: number) {
    this.check(offset, length)
    const output = new Uint8Array(length)
    for (let consumed = 0; consumed < length;) {
      const index = Math.floor((offset + consumed) / pageSize)
      const start = (offset + consumed) % pageSize
      const count = Math.min(length - consumed, pageSize - start)
      const pending = this.pending.get(index)
      const page = this.pages.get(index)
      if (pending) output.set(pending.subarray(start, start + count), consumed)
      else if (page) output.set(new Uint8Array(await page.slice(start, start + count).arrayBuffer()), consumed)
      else if (this.snapshot.base) {
        const baseOffset = index * pageSize + start
        output.set(new Uint8Array(await this.snapshot.base.slice(baseOffset, baseOffset + count).arrayBuffer()), consumed)
      }
      consumed += count
    }
    return output
  }

  async write(offset: number, data: Uint8Array) {
    this.check(offset, data.byteLength)
    for (let consumed = 0; consumed < data.length;) {
      const index = Math.floor((offset + consumed) / pageSize)
      const start = (offset + consumed) % pageSize
      const count = Math.min(data.length - consumed, pageSize - start)
      const page = this.pending.get(index) ?? await this.page(index)
      page.set(data.subarray(consumed, consumed + count), start)
      this.pending.set(index, page)
      consumed += count
    }
  }

  checkpointIfNeeded() {
    // Bound the dirty guest RAM budget to 16 MiB of disk pages.
    if (this.pending.size * pageSize >= 16 * 1024 * 1024) return this.checkpoint()
  }

  async checkpoint() {
    if (!this.pending.size) return
    const pages = new Map(this.pages)
    for (const [index, page] of this.pending) {
      if (index * pageSize >= (this.snapshot.base?.size ?? 0) && !page.some(Boolean)) pages.delete(index)
      else pages.set(index, new Blob([new Uint8Array(page)]))
    }
    await this.save(pages)
    this.pages.clear()
    for (const [index, page] of pages) this.pages.set(index, page)
    this.pending.clear()
  }

  exportImage() {
    const parts: Blob[] = []
    for (let offset = 0; offset < this.bytes; offset += pageSize) {
      const index = offset / pageSize
      const length = Math.min(pageSize, this.bytes - offset)
      const pending = this.pending.get(index)
      const data = pending ? new Blob([new Uint8Array(pending)]) : this.pages.get(index) ?? this.snapshot.base?.slice(offset, offset + length)
      if (data?.size) parts.push(data.slice(0, length))
      if ((data?.size ?? 0) < length) parts.push(zeroPage.slice(0, length - (data?.size ?? 0)))
    }
    return new Blob(parts, { type: 'application/octet-stream' })
  }
}
