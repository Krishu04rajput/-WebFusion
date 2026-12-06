import { expect, test } from 'vitest'
import { instructionRate } from '../../src/emulator/rate'
import { memoryAdvisory } from '../../src/platform/resources'

test('samples v86 instructions against elapsed time, including counter wrap', () => {
  expect(instructionRate(500, 4500, 500)).toBe(8000)
  expect(instructionRate(0xffff_fffe, 2, 1000)).toBe(4)
  expect(instructionRate(0, 10, 0)).toBeUndefined()
})

test('uses reported device memory for warnings only when available', () => {
  expect(memoryAdvisory(undefined, 256, 256)).toBeUndefined()
  expect(memoryAdvisory(8, 256, 256)).toBeUndefined()
  expect(memoryAdvisory(1, 128, 128)).toContain('substantial share')
})
