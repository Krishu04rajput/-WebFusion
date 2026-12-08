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
