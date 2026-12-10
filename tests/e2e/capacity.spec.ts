import { expect, test } from '@playwright/test'

test('boots with 2047 MiB of RAM and reads the last sector of a sparse 128 GiB disk', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { value: 8 }))
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Capacity probe')
  await page.getByLabel('Memory', { exact: true }).selectOption('2047')
  await page.getByLabel('Virtual hard disk').selectOption('131072')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  // The fixture boot sector uses BIOS INT 13h extended read at LBA 0x0fffffff.
  await page.evaluate(async boot => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('webcore')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const tx = db.transaction(['profiles', 'disks'], 'readwrite')
      const request = tx.objectStore('profiles').getAll()
      request.onsuccess = () => {
        const { id } = request.result.find(profile => profile.name === 'Capacity probe')
        const capacity = 128 * 1024 ** 3
        const pageSize = 256 * 1024
        const first = new Uint8Array(pageSize)
        first.set(Uint8Array.from(atob(boot), char => char.charCodeAt(0)))
        const last = new Uint8Array(pageSize)
        last.set([0x57, 0x4b], pageSize - 512)
        tx.objectStore('disks').put({ id, capacity, pages: new Map([[0, new Blob([first])], [capacity / pageSize - 1, new Blob([last])]]), revision: 1 })
      }
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
    } finally { db.close() }
  }, 'McCO2I7QvAB8vjR8uABCzRNyDYE+AIBXS3UFvkR86wO+W3yshMB0CbQOuwcAzRDr8vTr/RAAAQAAgAAA////DwAAAAAxMjggR0lCIExBU1QgU0VDVE9SIE9LAExBU1QgU0VDVE9SIEZBSUxFRAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVao=')
  await page.reload()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByLabel('Guest display')).toContainText('128 GIB LAST SECTOR OK', { timeout: 45_000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByLabel('Guest display')).toBeHidden()
})

test('reports a late RAM allocation failure and allows a successful retry', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', { value: 8 })
    const instantiate = WebAssembly.instantiate
    let failOnce = true
    WebAssembly.instantiate = (async (module: WebAssembly.Module, imports: WebAssembly.Imports) => {
      const result = await instantiate(module, imports)
      if (failOnce && typeof result.exports.allocate_memory === 'function') {
        failOnce = false
        return { exports: { ...result.exports, allocate_memory: () => { throw new RangeError('Injected WebAssembly memory allocation failure') } } }
      }
      return result
    }) as typeof WebAssembly.instantiate
  })
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('RAM failure probe')
  await page.getByLabel('Memory', { exact: true }).selectOption('2047')
  await page.getByLabel('Virtual hard disk').selectOption('131072')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText(/v86 could not initialize 2047 MiB of guest RAM/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByLabel('Guest display')).toContainText(/SeaBIOS|bootable device/i)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByLabel('Guest display')).toBeHidden()
  expect(pageErrors).toEqual([])
})
