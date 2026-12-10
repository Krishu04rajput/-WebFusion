import { expect, test } from 'vitest'
import { Machine } from '../../src/core/machine'
import type { Engine } from '../../src/emulator/engine'

const profile = { id: 'vm', name: 'FreeDOS', os: 'FreeDOS' as const, ram: 32, isoId: 'iso' }
const display = {} as HTMLElement
const load = () => Promise.resolve({ media: new File([], 'boot.iso') })

test('initialization failure is reported as an error', async () => {
  const engine: Engine = { boot: async () => { throw new Error('Firmware unavailable') } }
  const machine = new Machine(engine)
  await machine.start(profile, load, display)
  expect(machine.snapshot()).toMatchObject({ phase: 'Error', detail: 'Firmware unavailable' })
})

test('cancelling during media lookup returns to stopped without initializing the engine', async () => {
  let called = false
  const engine: Engine = { boot: async () => { called = true; throw new Error('Unexpected boot') } }
  const machine = new Machine(engine)
  const boot = machine.start(profile, load, display)
  await machine.stop()
  await boot
  expect(called).toBe(false)
  expect(machine.snapshot().phase).toBe('Stopped')
})

test('passes explicit CD and disk priority to the engine', async () => {
  const priorities: string[] = []
  const engine: Engine = { boot: async options => {
    priorities.push(options.firstBootDevice)
    throw new Error('Stub initialization')
  } }
  const machine = new Machine(engine)
  for (const bootOrder of ['auto', 'cdrom', 'disk'] as const) {
    await machine.start({ ...profile, bootOrder }, load, display)
  }
  expect(priorities).toEqual(['cdrom', 'cdrom', 'disk'])
})

test('rejects missing boot devices before initializing the engine', async () => {
  let called = false
  const engine: Engine = { boot: async () => { called = true; throw new Error('Unexpected boot') } }
  const machine = new Machine(engine)
  await machine.start(profile, async () => ({}), display)
  expect(machine.snapshot()).toMatchObject({ phase: 'Error', detail: 'Missing boot device.' })
  expect(called).toBe(false)
})

test('can retry after a RAM budget rejection without stopping first', async () => {
  const engine: Engine = { boot: async () => { throw new Error('Retry reached the runtime') } }
  const machine = new Machine(engine)
  await machine.start({ ...profile, ram: 2048 }, load, display)
  expect(machine.snapshot()).toMatchObject({ phase: 'Error', detail: expect.stringContaining('RAM budget') })
  await machine.start(profile, load, display)
  expect(machine.snapshot().detail).toBe('Retry reached the runtime')
})
