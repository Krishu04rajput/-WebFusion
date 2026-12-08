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

test('retains the engine preference and blocks unavailable X64 system boot', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('X64 configuration')
  await page.getByLabel('Virtual hard disk').selectOption('512')
  await page.getByLabel('Execution engine').selectOption('x64')
  await expect(page.getByLabel('Memory', { exact: true })).toHaveCount(0)
  await expect(page.getByText('The X64 system engine is unavailable.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByLabel('Machine console').getByRole('status')).toContainText('X64 system engine is unavailable')
  await expect(page.getByLabel('Guest display')).toBeHidden()
  await page.getByRole('button', { name: 'Engines', exact: true }).click()
  await expect(page.locator('.setting-row').filter({ hasText: 'X64 ENGINE' })).toContainText('UNAVAILABLE')
})
