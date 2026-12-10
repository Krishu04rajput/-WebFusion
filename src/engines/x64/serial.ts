const capacity = 128 * 1024

export function serialChannel(buffer = new SharedArrayBuffer(8 + capacity)) {
  const positions = new Int32Array(buffer, 0, 2)
  const bytes = new Uint8Array(buffer, 8)
  const read = () => Atomics.load(positions, 0)
  const write = () => Atomics.load(positions, 1)
  return {
    buffer,
    readable: () => read() !== write(),
    wait(milliseconds: number) {
      const end = write()
      if (read() === end && milliseconds > 0) Atomics.wait(positions, 1, end, milliseconds)
    },
    receive(limit: number) {
      const start = read()
      const count = Math.min(limit, (write() - start + capacity) % capacity)
      const result = new Uint8Array(count)
      for (let index = 0; index < count; index++) result[index] = bytes[(start + index) % capacity]
      Atomics.store(positions, 0, (start + count) % capacity)
      return result
    },
    send(data: Uint8Array) {
      const end = write()
      const available = (read() - end + capacity - 1) % capacity
      if (data.length > available) return false
      for (let index = 0; index < data.length; index++) bytes[(end + index) % capacity] = data[index]
      Atomics.store(positions, 1, (end + data.length) % capacity)
      Atomics.notify(positions, 1)
      return true
    },
  }
}
