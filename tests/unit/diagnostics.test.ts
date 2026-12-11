import { expect, test } from 'vitest'
import { diagnose } from '../../src/core/diagnostics'

test('retains runtime details and supplies an actionable boot diagnostic', () => {
  const details = 'Insufficient disk capacity for ReactOS. Configure at least 512 MiB.'
  expect(diagnose(details)).toMatchObject({
    title: 'Virtual disk capacity',
    action: expect.stringContaining('grow the disk'),
    details,
  })
  expect(diagnose('Missing boot device.').title).toBe('Missing boot device')
})

test('explains the browser x64 boot limitation before suggesting media repair', () => {
  const message = 'Custom x64 ISO and disk boot are unsupported. Open Engines to run a prepared Debian or Ubuntu guest.'
  expect(diagnose(message)).toMatchObject({
    title: 'x64 system boot unavailable',
    action: expect.stringContaining('native x86-64 VM'),
    details: message,
  })
  expect(diagnose('The attached ISO is missing or incomplete.').title).toBe('Boot media validation')
})
