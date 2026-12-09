import { existsSync, openAsBlob } from 'node:fs'
import { expect, test } from 'vitest'
import { inspectBootCatalog } from '../../src/media/iso'

const fixture = process.env.WEBCORE_ANDROID9_ISO
test.skipIf(!fixture || !existsSync(fixture))('reads real Android 9 r2 BIOS and kernel metadata', async () => {
  const blob = await openAsBlob(fixture!)
  const media = Object.assign(blob, { name: 'android-x86-9.0-r2.iso' })
  await expect(inspectBootCatalog(media)).resolves.toMatchObject({
    bios: true, androidVersion: '9.0', detection: { architecture: 'x86' },
  })
})
