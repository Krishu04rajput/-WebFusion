import { expect, test } from 'vitest'
import { serialChannel } from '../../src/engines/x64/serial'

test('transfers serial input in order across wraparound and rejects overflowing writes', () => {
  const sender = serialChannel()
  const receiver = serialChannel(sender.buffer)
  const first = new Uint8Array(131000).fill(1)
  expect(sender.send(first)).toBe(true)
  expect(sender.send(new Uint8Array(100))).toBe(false)
  expect(receiver.receive(130998)).toEqual(first.subarray(0, 130998))
  expect(sender.send(new Uint8Array(200).fill(2))).toBe(true)
  expect(receiver.receive(500)).toEqual(Uint8Array.from([1, 1, ...new Array<number>(200).fill(2)]))
  expect(receiver.readable()).toBe(false)
})
