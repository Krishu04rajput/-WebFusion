import { validDiskSize, validateProfile, type Profile } from '../core/profiles'
import { validateRawDisk, requireStorageSpace } from './disk-image'
import { machineArchive, readMachineArchive } from './machine-backup'
import { recognizeStoredIso } from '../media/inspect-iso'
import { importIso } from '../media/import'
import { SparseDisk } from './sparse-disk'
import type { IsoImage, IsoMetadata } from '../media/iso'

interface DiskRecord {
  id: string
  image?: Blob
  capacity?: number
  pages?: Map<number, Blob>
  revision: number
  savedAt?: number
}

export interface SavedSnapshot {
  id: string
  machineId: string
  name: string
  description: string
  createdAt: number
  profile: Profile
}

function diskSize(record: DiskRecord) {
  return record.capacity ?? record.image?.size
}

function diskSnapshot(record: DiskRecord | undefined, bytes: number) {
  if (record && diskSize(record) !== bytes) throw new Error('The saved disk capacity does not match this machine.')
  return { bytes, base: record?.image, pages: record?.pages }
}

export class Library {
  private connection?: Promise<IDBDatabase>

  constructor(private readonly name = 'webcore') {}

  private open() {
    this.connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 4)
      request.onupgradeneeded = event => {
        if (event.oldVersion < 1) {
          for (const store of ['profiles', 'media', 'files']) request.result.createObjectStore(store, { keyPath: 'id' })
        }
        if (event.oldVersion < 2) request.result.createObjectStore('disks', { keyPath: 'id' })
        if (event.oldVersion < 4) {
          for (const store of ['snapshots', 'snapshotDisks']) request.result.createObjectStore(store, { keyPath: 'id' })
        }
        if (event.oldVersion < 3) request.transaction!.objectStore('media').createIndex('sha256', 'sha256')
      }
      let blocked = false
      request.onblocked = () => {
        blocked = true
        this.connection = undefined
        reject(new Error('Close other WEBCORE tabs to upgrade local storage, then retry.'))
      }
      request.onsuccess = () => {
        if (blocked) { request.result.close(); return }
        request.result.onversionchange = () => {
          request.result.close()
          this.connection = undefined
        }
        resolve(request.result)
      }
      request.onerror = () => {
        this.connection = undefined
        reject(request.error)
      }
    })
    return this.connection
  }

  private async read<T>(store: string, id?: string): Promise<T> {
    const db = await this.open()
    return new Promise((resolve, reject) => {
      const records = db.transaction(store).objectStore(store)
      const request = id === undefined ? records.getAll() : records.get(id)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  private async write(stores: string[], update: (tx: IDBTransaction) => void): Promise<void> {
    const db = await this.open()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => {
        const error = tx.error
        reject(error?.name === 'QuotaExceededError'
          ? new Error('Browser storage is full. Free local space and try again.', { cause: error })
          : error ?? new Error('Local storage transaction was cancelled.'))
      }
      try {
        update(tx)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  }

  profiles() { return this.read<Profile[]>('profiles') }
  async media() { return (await this.read<IsoMetadata[]>('media')).map(recognizeStoredIso) }
  file(id: string) { return this.read<{ id: string; file: Blob } | undefined>('files', id) }

  saveProfile(profile: Profile) {
    profile = validateProfile(profile)
    return this.write(['profiles', 'media'], tx => {
      const profiles = tx.objectStore('profiles')
      if (!profile.isoId) {
        profiles.put(profile)
        return
      }
      const media = tx.objectStore('media').getKey(profile.isoId)
      media.onsuccess = () => {
        if (media.result === undefined) tx.abort()
        else profiles.put(profile)
      }
    })
  }

  async duplicateProfile(sourceId: string, id: string): Promise<Profile> {
    let copy: Profile | undefined
    let problem: string | undefined
    try {
      await this.write(['profiles', 'disks'], tx => {
        const profiles = tx.objectStore('profiles')
        const disks = tx.objectStore('disks')
        const source = profiles.get(sourceId)
        source.onsuccess = () => {
          const profile: Profile | undefined = source.result
          if (!profile) {
            problem = 'The original machine no longer exists.'
            tx.abort()
            return
          }
          const duplicate = { ...profile, id, name: `${profile.name.slice(0, 33).trimEnd()} (copy)` }
          const disk = disks.get(sourceId)
          disk.onsuccess = () => {
            const record: DiskRecord | undefined = disk.result
            if (record && diskSize(record) !== (profile.diskMiB ?? 0) * 1024 * 1024) {
              problem = 'The original disk size does not match its profile.'
              tx.abort()
              return
            }
            profiles.add(duplicate)
            if (record) disks.add({ ...record, id, revision: 1, savedAt: Date.now() })
            copy = duplicate
          }
        }
      })
    } catch (cause) {
      if (problem) throw new Error(problem, { cause })
      throw cause
    }
    if (!copy) throw new Error('The machine copy could not be saved.')
    return copy
  }

  removeProfile(id: string) {
    return this.write(['profiles', 'disks'], tx => {
      tx.objectStore('profiles').delete(id)
      tx.objectStore('disks').delete(id)
    })
  }

  snapshots() { return this.read<SavedSnapshot[]>('snapshots') }

  createSnapshot(machineId: string, id: string, name: string, description: string) {
    const label = name.trim()
    if (!label || label.length > 80 || description.length > 500) throw new Error('Enter a snapshot name up to 80 characters and a description up to 500.')
    return this.write(['profiles', 'disks', 'snapshots', 'snapshotDisks'], tx => {
      const owner = tx.objectStore('profiles').get(machineId)
      owner.onsuccess = () => {
        const profile: Profile | undefined = owner.result
        if (!profile?.diskMiB) return tx.abort()
        const request = tx.objectStore('disks').get(machineId)
        request.onsuccess = () => {
          const disk: DiskRecord | undefined = request.result
          const bytes = profile.diskMiB! * 1048576
          if (disk && diskSize(disk) !== bytes) return tx.abort()
          const snapshot: SavedSnapshot = { id, machineId, name: label, description, profile, createdAt: Date.now() }
          tx.objectStore('snapshots').add(snapshot)
          tx.objectStore('snapshotDisks').add({ ...disk, id, capacity: bytes, revision: 1 } satisfies DiskRecord)
        }
      }
    })
  }

  renameSnapshot(id: string, name: string) {
    const label = name.trim()
    if (!label || label.length > 80) throw new Error('Enter a snapshot name up to 80 characters.')
    return this.write(['snapshots'], tx => {
      const store = tx.objectStore('snapshots')
      const request = store.get(id)
      request.onsuccess = () => {
        if (!request.result) return tx.abort()
        store.put({ ...request.result, name: label })
      }
    })
  }

  removeSnapshot(id: string) {
    return this.write(['snapshots', 'snapshotDisks'], tx => {
      tx.objectStore('snapshots').delete(id)
      tx.objectStore('snapshotDisks').delete(id)
    })
  }

  restoreSnapshot(snapshotId: string, newId: string) {
    return this.write(['snapshots', 'snapshotDisks', 'profiles', 'disks'], tx => {
      const request = tx.objectStore('snapshots').get(snapshotId)
      request.onsuccess = () => {
        const snapshot: SavedSnapshot | undefined = request.result
        if (!snapshot) return tx.abort()
        const disk = tx.objectStore('snapshotDisks').get(snapshotId)
        disk.onsuccess = () => {
          const record: DiskRecord | undefined = disk.result
          if (!record || diskSize(record) !== (snapshot.profile.diskMiB ?? 0) * 1048576) return tx.abort()
          const profile: Profile = { ...snapshot.profile, id: newId, name: snapshot.name.slice(0, 40), isoId: '', bootOrder: 'disk' }
          tx.objectStore('profiles').add(profile)
          tx.objectStore('disks').add({ ...record, id: newId, revision: 1, savedAt: Date.now() })
        }
      }
    })
  }

  async exportMachine(profile: Profile) {
    const [record, stored, metadata] = await Promise.all([
      this.read<DiskRecord | undefined>('disks', profile.id),
      profile.isoId ? this.file(profile.isoId) : undefined,
      profile.isoId ? this.read<IsoMetadata | undefined>('media', profile.isoId) : undefined,
    ])
    if (profile.isoId && (!metadata || !stored || metadata.size !== stored.file.size)) throw new Error('The attached ISO is missing or incomplete.')
    const disk = record && new SparseDisk(diskSnapshot(record, (profile.diskMiB ?? 0) * 1048576), async () => {}).exportImage()
    return machineArchive(profile, disk, metadata && stored ? { name: metadata.name, file: stored.file } : undefined)
  }

  async importMachine(file: Blob, id: string) {
    const { profile, disk, iso } = await readMachineArchive(file, id)
    const media = iso && await importIso(iso)
    await requireStorageSpace((disk?.size ?? 0) + (iso?.size ?? 0))
    await this.write(['profiles', 'disks', 'media', 'files'], tx => {
      const profiles = tx.objectStore('profiles')
      if (disk) tx.objectStore('disks').add({ id, image: disk, revision: 1, savedAt: Date.now() })
      if (!media) return void profiles.add(profile)
      const { file, ...metadata } = media
      const records = tx.objectStore('media')
      const existing = records.index('sha256').get(metadata.sha256!)
      existing.onsuccess = () => {
        const saved: IsoMetadata | undefined = existing.result
        if (!saved) {
          records.add(metadata)
          tx.objectStore('files').add({ id: metadata.id, file })
        }
        profiles.add({ ...profile, isoId: saved?.id ?? metadata.id })
      }
    })
    return profile.name
  }

  async importDisk(file: File, id: string): Promise<Profile> {
    const diskMiB = await validateRawDisk(file)
    const name = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 40) || 'Imported disk'
    const profile = validateProfile({ id, name, os: 'Other 32-bit x86', ram: 32, isoId: '', diskMiB, bootOrder: 'disk' })
    await requireStorageSpace(file.size)
    await this.write(['profiles', 'disks'], tx => {
      tx.objectStore('profiles').add(profile)
      tx.objectStore('disks').add({ id, image: file, revision: 1, savedAt: Date.now() })
    })
    return profile
  }

  async exportDisk(profile: Profile): Promise<Blob> {
    const disk = await this.read<DiskRecord | undefined>('disks', profile.id)
    if (!disk) throw new Error('This machine has no saved disk image. Boot and save the disk before exporting.')
    return new SparseDisk(diskSnapshot(disk, (profile.diskMiB ?? 0) * 1024 * 1024), async () => {}).exportImage()
  }

  async savedDisks() {
    const disks = await this.read<DiskRecord[]>('disks')
    return new Map(disks.map(record => {
      const bytes = (record.image?.size ?? 0) + [...(record.pages?.values() ?? [])].reduce((total, page) => total + page.size, 0)
      return [record.id, { bytes, savedAt: record.savedAt }]
    }))
  }

  async growDisk(profile: Profile, diskMiB: number) {
    if (!validDiskSize(diskMiB) || diskMiB <= (profile.diskMiB ?? 0)) throw new Error('Choose a larger virtual disk capacity up to 128 GiB.')
    await this.write(['profiles', 'disks'], tx => {
      const profiles = tx.objectStore('profiles')
      const disks = tx.objectStore('disks')
      const owner = profiles.get(profile.id)
      owner.onsuccess = () => {
        const current: Profile | undefined = owner.result
        if (!current || current.diskMiB !== profile.diskMiB) return tx.abort()
        const request = disks.get(profile.id)
        request.onsuccess = () => {
          const record: DiskRecord | undefined = request.result
          if (record && diskSize(record) !== (current.diskMiB ?? 0) * 1024 * 1024) return tx.abort()
          profiles.put({ ...current, diskMiB })
          if (record) disks.put({ ...record, capacity: diskMiB * 1024 * 1024, revision: record.revision + 1 })
        }
      }
    })
  }

  async openDisk(profile: Profile) {
    if (!profile.diskMiB) return
    const size = profile.diskMiB * 1024 * 1024
    const stored = await this.read<DiskRecord | undefined>('disks', profile.id)
    const snapshot = diskSnapshot(stored, size)
    let revision = stored?.revision ?? 0
    return new SparseDisk(snapshot, async pages => {
      let conflict = false
      try {
        await this.write(['disks', 'profiles'], tx => {
          const disks = tx.objectStore('disks')
          const owner = tx.objectStore('profiles').get(profile.id)
          owner.onsuccess = () => {
            if (owner.result?.diskMiB !== profile.diskMiB) {
              conflict = true
              tx.abort()
              return
            }
            const previous = disks.get(profile.id)
            previous.onsuccess = () => {
              if ((previous.result?.revision ?? 0) !== revision) {
                conflict = true
                tx.abort()
                return
              }
              disks.put({ id: profile.id, image: snapshot.base, capacity: size, pages, revision: revision + 1, savedAt: Date.now() })
            }
          }
        })
        revision++
      } catch (error) {
        if (conflict) throw new Error('Another tab changed this virtual disk or its profile. The saved disk was preserved.', { cause: error })
        throw error
      }
    })
  }

  async saveIso({ file, ...metadata }: IsoImage): Promise<IsoMetadata> {
    let result = metadata
    const digest = metadata.sha256
    const db = digest ? await this.open() : undefined
    const alreadyStored = db ? await new Promise<boolean>((resolve, reject) => {
      const request = db.transaction('media').objectStore('media').index('sha256').getKey(digest!)
      request.onsuccess = () => resolve(request.result !== undefined)
      request.onerror = () => reject(request.error)
    }) : false
    if (!alreadyStored) await requireStorageSpace(file.size)
    await this.write(['media', 'files'], tx => {
      const media = tx.objectStore('media')
      const save = () => {
        media.add(metadata)
        tx.objectStore('files').add({ id: metadata.id, file })
      }
      if (!metadata.sha256) return save()
      const duplicate = media.index('sha256').get(metadata.sha256)
      duplicate.onsuccess = () => {
        const canonical: IsoMetadata | undefined = duplicate.result
        if (!canonical) return save()
        result = canonical
        if (metadata.detection && !canonical.detection) {
          result = { ...metadata, id: canonical.id, name: canonical.name }
          media.put(result)
        }
      }
    })
    return result
  }

  removeIso(id: string) {
    return this.write(['media', 'files', 'profiles'], tx => {
      tx.objectStore('media').delete(id)
      tx.objectStore('files').delete(id)
      const request = tx.objectStore('profiles').openCursor()
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return
        const profile: Profile = cursor.value
        if (profile.isoId === id) cursor.update({ ...profile, isoId: '' })
        cursor.continue()
      }
    })
  }
}
