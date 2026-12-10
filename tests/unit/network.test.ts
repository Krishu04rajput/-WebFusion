import { expect, test } from 'vitest'
import { replyToFrame } from '../../src/emulator/isolated-network'

const guestMac = [2, 0, 0, 0, 0, 2]
const peerMac = [2, 0x57, 0x45, 0x42, 0, 1]
const guestIp = [192, 168, 86, 2]
const peerIp = [192, 168, 86, 1]
const arp = Uint8Array.of(...Array(6).fill(255), ...guestMac, 8, 6,
  0, 1, 8, 0, 6, 4, 0, 1, ...guestMac, ...guestIp, ...Array(6).fill(0), ...peerIp)
const echo = Uint8Array.of(...peerMac, ...guestMac, 8, 0,
  0x45, 0, 0, 28, 0, 0, 0, 0, 64, 1, 0x4d, 0x8d, ...guestIp, ...peerIp,
  8, 0, 0xf7, 0xff, 0, 0, 0, 0)

test('responds to local ARP with the isolated peer address', () => {
  const response = replyToFrame(arp)!
  expect([...response.subarray(0, 12)]).toEqual([...guestMac, ...peerMac])
  expect([...response.subarray(20, 42)]).toEqual([0, 2, ...peerMac, ...peerIp, ...guestMac, ...guestIp])
})

test('answers valid IPv4 echo with swapped endpoints and updated checksums', () => {
  const response = replyToFrame(echo)!
  expect([...response.subarray(26, 34)]).toEqual([...peerIp, ...guestIp])
  expect([...response.subarray(34, 38)]).toEqual([0, 0, 255, 255])
})

test('drops malformed frames and traffic for other destinations', () => {
  const otherArp = arp.slice()
  otherArp[41] = 3
  const otherEcho = echo.slice()
  otherEcho[33] = 3
  const badChecksum = echo.slice()
  badChecksum[36] = 0
  expect(replyToFrame(otherArp)).toBeUndefined()
  expect(replyToFrame(otherEcho)).toBeUndefined()
  expect(replyToFrame(badChecksum)).toBeUndefined()
  expect(replyToFrame(echo.slice(0, 41))).toBeUndefined()
  expect(replyToFrame(new Uint8Array(1515))).toBeUndefined()
})
