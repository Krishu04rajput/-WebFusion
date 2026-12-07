// A single in-memory Ethernet peer. No sockets, HTTP transport, DNS or packet forwarding.
export const guestAddress = '192.168.86.2'
export const peerAddress = '192.168.86.1'
export const netmask = '255.255.255.0'

const ethernetLength = 14
const arpLength = 28
const ipv4Length = 20
const macLength = 6
const guestIp = guestAddress.split('.').map(Number)
const peerIp = peerAddress.split('.').map(Number)
const peerMac = [0x02, 0x57, 0x45, 0x42, 0x00, 0x01]
const broadcast = [255, 255, 255, 255, 255, 255]

function matches(bytes: Uint8Array, offset: number, pattern: number[]) {
  return pattern.every((byte, index) => bytes[offset + index] === byte)
}

function checksum(bytes: Uint8Array) {
  let sum = 0
  for (let i = 0; i < bytes.length; i += 2) {
    sum += (bytes[i] << 8) | (bytes[i + 1] ?? 0)
  }
  while (sum >>> 16) sum = (sum & 0xffff) + (sum >>> 16)
  return (~sum) & 0xffff
}

export function replyToFrame(frame: Uint8Array): Uint8Array<ArrayBuffer> | undefined {
  if (frame.length < ethernetLength || frame.length > 1514) return
  const header = new DataView(frame.buffer, frame.byteOffset, frame.byteLength)
  const type = header.getUint16(12)
  const guestMac = frame.subarray(macLength, 2 * macLength)
  if (type === 0x0806 && frame.length >= ethernetLength + arpLength) {
    const arp = frame.subarray(ethernetLength)
    if ((!matches(frame, 0, broadcast) && !matches(frame, 0, peerMac))
      || !matches(arp, 0, [0, 1, 8, 0, 6, 4, 0, 1])
      || !matches(arp, 8, [...guestMac]) || !matches(arp, 14, guestIp) || !matches(arp, 24, peerIp)) return
    const reply = new Uint8Array(60)
    reply.set(guestMac)
    reply.set(peerMac, 6)
    reply.set([8, 6, 0, 1, 8, 0, 6, 4, 0, 2], 12)
    reply.set(peerMac, 22)
    reply.set(peerIp, 28)
    reply.set(guestMac, 32)
    reply.set(guestIp, 38)
    return reply
  }
  if (type !== 0x0800 || frame.length < ethernetLength + ipv4Length + 8 || !matches(frame, 0, peerMac)) return
  const ip = frame.subarray(ethernetLength)
  const packetLength = header.getUint16(ethernetLength + 2)
  if (ip[0] !== 0x45 || ip[9] !== 1 || (header.getUint16(ethernetLength + 6) & 0x3fff)
    || packetLength < ipv4Length + 8 || packetLength > ip.length
    || !matches(ip, 12, guestIp) || !matches(ip, 16, peerIp)
    || checksum(ip.subarray(0, ipv4Length)) !== 0
    || ip[ipv4Length] !== 8 || ip[ipv4Length + 1] !== 0
    || checksum(ip.subarray(ipv4Length, packetLength)) !== 0) return

  const reply = new Uint8Array(Math.max(60, ethernetLength + packetLength))
  reply.set(frame.subarray(0, ethernetLength + packetLength))
  reply.set(guestMac)
  reply.set(peerMac, 6)
  const replyIp = reply.subarray(ethernetLength, ethernetLength + packetLength)
  replyIp[8] = 64
  replyIp.set(peerIp, 12)
  replyIp.set(guestIp, 16)
  const data = new DataView(replyIp.buffer, replyIp.byteOffset, replyIp.length)
  data.setUint16(10, 0)
  data.setUint16(10, checksum(replyIp.subarray(0, ipv4Length)))
  data.setUint32(ipv4Length, 0)
  data.setUint16(ipv4Length + 2, checksum(replyIp.subarray(ipv4Length)))
  return reply
}
