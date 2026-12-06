// v86 exposes an unsigned 32-bit counter.
export function instructionRate(previous: number, current: number, elapsedMs: number) {
  if (elapsedMs <= 0) return undefined
  return ((current - previous) >>> 0) * 1000 / elapsedMs
}
