import { validateProfile, type Profile } from '../core/profiles'
import { diskImageSize, requireStorageSpace } from './disk-image'
import type { IsoImage, IsoMetadata } from '../media/iso'

interface DiskRecord {
  id: string
  image: Blob
  revision: number
  savedAt?: number
}

export class Library {
  private connection?: Promise<IDBDatabase>

  constructor(private readonly name = 'webcore') {}

  private open() {
    this.connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 2)
      request.onupgradeneeded = event => {
        if (event.oldVersion < 1) {
          for (const store of ['profiles', 'media', 'files']) request.result.createObjectStore(store, { keyPath: 'id' })
        }
        request.result.createObjectStore('disks', { keyPath: 'id' })
      }
      request.onblocked = () => reject(new Error('Close other WEBCORE tabs to upgrade local storage.'))
      request.onsuccess = () => {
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
  media() { return this.read<IsoMetadata[]>('media') }
  file(id: string) { return this.read<{ id: string; file: Blob } | undefined>('files', id) }

  saveProfile(profile: Profile) {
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
            if (record && record.image.size !== (profile.diskMiB ?? 0) * 1024 * 1024) {
              problem = 'The original disk size does not match its profile.'
              tx.abort()
              return
            }
            profiles.add(duplicate)
            if (record) disks.add({ id, image: record.image, revision: 1, savedAt: Date.now() })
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

  async importDisk(file: File, id: string): Promise<Profile> {
    const diskMiB = diskImageSize(file)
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
    if (disk.image.size !== (profile.diskMiB ?? 0) * 1024 * 1024) throw new Error('The saved disk size does not match this machine.')
    return disk.image
  }

  async savedDisks() {
    const disks = await this.read<DiskRecord[]>('disks')
    return new Map(disks.map(({ id, image, savedAt }) => [id, { bytes: image.size, savedAt }]))
  }

  async openDisk(profile: Profile) {
    if (!profile.diskMiB) return
    const size = profile.diskMiB * 1024 * 1024
    const stored = await this.read<DiskRecord | undefined>('disks', profile.id)
    if (stored && stored.image.size !== size) throw new Error('The saved disk size does not match this machine.')
    const image = stored ? await stored.image.arrayBuffer() : new ArrayBuffer(size)
    let revision = stored?.revision ?? 0
    return {
      image,
      checkpoint: async () => {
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
                disks.put({ id: profile.id, image: new Blob([image]), revision: revision + 1, savedAt: Date.now() })
              }
            }
          })
          revision++
        } catch (error) {
          if (conflict) throw new Error('Another tab changed this virtual disk or its profile. The saved disk was preserved.', { cause: error })
          throw error
        }
      },
    }
  }

  async saveIso({ file, ...metadata }: IsoImage) {
    await requireStorageSpace(file.size)
    return this.write(['media', 'files'], tx => {
      tx.objectStore('media').put(metadata)
      tx.objectStore('files').put({ id: metadata.id, file })
    })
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
