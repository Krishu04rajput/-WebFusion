import { expect, test } from 'vitest'
import { serialChannel } from '../../src/engines/x64/serial'
import { UbuntuTransfer } from '../../src/engines/x64/ubuntu'

test('retries the same frame, advances on acknowledgement, and sends an end marker', () => {
  const serial = serialChannel()
  const transfer = new UbuntuTransfer(new Uint8Array(1537).fill(65), serial)
  const decoder = new TextDecoder()
  expect(transfer.next()).toBe(0)
  const first = decoder.decode(serial.receive(4096))
  expect(first).toMatch(/^2048:/)
  expect(transfer.next(true)).toBe(0)
  expect(decoder.decode(serial.receive(4096))).toBe(first)
  expect(transfer.acknowledge()).toBe(99)
  expect(decoder.decode(serial.receive(4096))).toBe('4:QQ==\r')
  expect(transfer.acknowledge()).toBe(100)
  expect(decoder.decode(serial.receive(4096))).toBe('END\r')
})
