import { expect, test } from '@playwright/test'

test('exposes VirtIO PCI hardware and plays and mutes a guest PC speaker tone', async ({ page }) => {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    const analyzers: AnalyserNode[] = []
    AudioNode.prototype.connect = function (this: AudioNode, ...args: [AudioNode | AudioParam, number?, number?]) {
      const [destination] = args
      if (this instanceof GainNode && destination === this.context.destination) {
        const analyzer = this.context.createAnalyser()
        Reflect.apply(connect, this, [analyzer])
        analyzers.push(analyzer)
      }
      return Reflect.apply(connect, this, args)
    } as typeof connect
    Object.assign(window, {
      guestAudioPeak: () => Math.max(0, ...analyzers.map(analyzer => {
        const samples = new Float32Array(analyzer.fftSize)
        analyzer.getFloatTimeDomainData(samples)
        return Math.max(...samples.map(Math.abs))
      })),
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('Device lab')
  await page.getByLabel('Network adapter').selectOption('virtio')
  await page.getByLabel('Guest sound').selectOption('on')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles('tests/fixtures/FD14LIVE.iso')
  await expect(page.getByLabel('Boot media').locator('option:checked')).toHaveText('FD14LIVE.iso', { timeout: 30_000 })
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.getByRole('row').filter({ hasText: 'Device lab' }).getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByLabel('Network adapter')).toHaveValue('virtio')
  await expect(page.getByLabel('Guest sound')).toHaveValue('on')
  await expect(page.getByLabel('Guest networking')).toHaveValue('off')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()

  const display = page.getByLabel('Guest display')
  await expect(display).toContainText('Use FreeDOS 1.4 in Live Environment mode', { timeout: 45_000 })
  await display.focus()
  await page.keyboard.press('Enter')
  await expect(display).toContainText(/[A-Z]:\\>/, { timeout: 45_000 })
  await page.keyboard.type('debug')
  await page.keyboard.press('Enter')
  await expect(display).toHaveText(/-\s*$/)
  const debug = async (command: string) => {
    await page.keyboard.type(command, { delay: 40 })
    await page.keyboard.press('Enter')
    await expect(display).toHaveText(new RegExp(`${command}[\\s\\S]*-\\s*$`, 'i'))
  }

  // Read PCI slot 10 from DOS DEBUG and identify VirtIO network vendor/device (1af4:1041).
  for (const command of ['o cf8 0', 'o cf9 50', 'o cfa 0', 'o cfb 80', 'i cfc', 'i cfd', 'i cfe', 'i cff']) await debug(command)
  await expect(display).toContainText(/i cfc\s+F4[\s\S]*i cfd\s+1A[\s\S]*i cfe\s+41[\s\S]*i cff\s+10/i)

  // Program the guest PIT and speaker, then measure actual Web Audio output after the master gain.
  for (const command of ['o 43 b6', 'o 42 a9', 'o 42 04', 'o 61 03']) await debug(command)
  const peak = () => page.evaluate(() => (window as Window & { guestAudioPeak?(): number }).guestAudioPeak?.() ?? 0)
  await expect.poll(peak).toBeLessThan(0.001)
  await page.getByRole('button', { name: 'Unmute sound' }).click()
  await expect.poll(peak).toBeGreaterThan(0.01)
  await page.getByRole('button', { name: 'Mute sound' }).click()
  await expect.poll(peak).toBeLessThan(0.001)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(display).toBeHidden()
})
