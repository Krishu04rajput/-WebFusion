import { readFileSync, existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { runX64Proof, type UnicornRuntime } from '../../src/engines/x64-proof'

test('executes 64-bit guest instructions above 4 GiB in browser Wasm', async ({ page }) => {
  const fixture = 'tests/fixtures/unicorn_x86.js'
  test.skip(!existsSync(fixture), 'Run bash scripts/x64-proof-fixture.sh first')
  await page.goto('/')
  const result = await page.evaluate(async ({ runtime, probe }) => {
    const script = URL.createObjectURL(new Blob([
      runtime, '\n;MUnicorn().then(uc => postMessage(String((' + probe + ')(uc)))).catch(error => { throw error })',
    ], { type: 'text/javascript' }))
    const worker = new Worker(script)
    try {
      return await new Promise<string>((resolve, reject) => {
        worker.onmessage = event => resolve(event.data)
        worker.onerror = event => reject(new Error(event.message))
      })
    } finally {
      worker.terminate()
      URL.revokeObjectURL(script)
    }
  }, { runtime: readFileSync(fixture, 'utf8'), probe: (runX64Proof as (runtime: UnicornRuntime) => bigint).toString() })
  expect(result).toBe(String(0x11223344))
})

test('explains an existing x64 profile before checking RAM and offers a recovery path', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { value: 1 }))
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('X64 configuration')
  await expect(page.getByLabel('Execution engine').locator('option[value=x64]')).toBeDisabled()
  await page.getByLabel('Virtual hard disk').selectOption('512')
  await page.getByRole('button', { name: 'Create profile' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('webcore')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('profiles', 'readwrite')
        const profiles = tx.objectStore('profiles')
        const request = profiles.getAll()
        request.onsuccess = () => profiles.put({ ...request.result[0], engine: 'x64', ram: 2047 })
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
    } finally { db.close() }
  })
  await page.reload()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByLabel('Machine console').getByRole('status')).toContainText('Custom x64 ISO and disk boot are unsupported')
  await expect(page.getByLabel('Guest display')).toBeHidden()
  await page.getByText('Runtime activity', { exact: true }).click()
  await expect(page.getByText('x64 system boot unavailable', { exact: true })).toBeVisible()
  await expect(page.getByText('Import a complete copy', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit configuration' }).click()
  await page.getByLabel('Execution engine').selectOption('x86')
  await expect(page.getByLabel('Virtual hard disk')).toHaveValue('512')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'Open x64 Linux launcher' }).click()
  await expect(page.getByRole('button', { name: 'Boot Debian x64' })).toBeVisible()
})
