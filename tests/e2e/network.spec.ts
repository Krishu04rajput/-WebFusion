import { expect, test } from '@playwright/test'

test('FreeDOS reaches only the browser-local peer through the isolated Ethernet link', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New machine' }).click()
  await page.getByLabel('Machine name').fill('FreeDOS link')
  await page.getByLabel('Memory', { exact: true }).selectOption('128')
  await expect(page.getByLabel('Guest networking')).toHaveValue('off')
  await page.getByLabel('Guest networking').selectOption('isolated')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles('tests/fixtures/FD14LIVE.iso')
  await expect(page.getByLabel('Boot media').locator('option:checked')).toHaveText('FD14LIVE.iso', { timeout: 30_000 })
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Start', exact: true }).click()

  const display = page.getByLabel('Guest display')
  await expect(display).toContainText('Use FreeDOS 1.4 in Live Environment mode', { timeout: 45_000 })
  await display.focus()
  await page.keyboard.press('Enter')
  await expect(display).toContainText(/[A-Z]:\\>/, { timeout: 45_000 })

  const keys: Record<string, string> = { C: 'Shift+KeyC', ':': 'Shift+Semicolon', '>': 'Shift+Period', '%': 'Shift+Digit5' }
  const command = async (line: string, output: RegExp) => {
    for (const character of line) {
      if (keys[character]) await page.keyboard.press(keys[character])
      else await page.keyboard.type(character, { delay: 35 })
    }
    await page.keyboard.press('Enter')
    await expect(display).toContainText(output, { timeout: 12000 })
    await expect(display).toHaveText(/[A-Z]:\\>\s*$/i)
  }

  await command('%cdrom%\\net\\fdnet\\ne2000.com 0x60 10 0x300', /Ethernet address/i)
  await command('unzip -Cjo %cdrom%\\packages\\net\\mtcp.zip net/mtcp/ping.exe -d %temp%', /extracting:|inflating:/i)
  await command('echo packetint 0x60 > %temp%\\lab.cfg', /lab\.cfg[\s\S]*[A-Z]:\\>/i)
  await command('echo ipaddr 192.168.86.2 >> %temp%\\lab.cfg', /ipaddr 192\.168\.86\.2[\s\S]*[A-Z]:\\>/i)
  await command('echo netmask 255.255.255.0 >> %temp%\\lab.cfg', /netmask 255\.255\.255\.0[\s\S]*[A-Z]:\\>/i)
  await command('set mtcpcfg=%temp%\\lab.cfg', /mtcpcfg=[\s\S]*[A-Z]:\\>/i)
  await command('%temp%\\ping.exe -count 1 192.168.86.1', /received from 192\.168\.86\.1/i)
  await command('%temp%\\ping.exe -count 1 192.168.86.3', /Timeout waiting for ARP response/i)
})
