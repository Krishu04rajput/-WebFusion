import type { Profile } from '../core/profiles'
import type { IsoImage, IsoMetadata } from '../media/iso'

export class Library {
  private connection?: Promise<IDBDatabase>

  constructor(private readonly name = 'webcore') {}

  private open() {
    this.connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1)
      request.onupgradeneeded = () => {
        for (const store of ['profiles', 'media', 'files']) request.result.createObjectStore(store, { keyPath: 'id' })
      }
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
      tx.onabort = () => reject(tx.error ?? new Error('Local storage transaction was cancelled.'))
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

  removeProfile(id: string) {
    return this.write(['profiles'], tx => { tx.objectStore('profiles').delete(id) })
  }

  saveIso({ file, ...metadata }: IsoImage) {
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
