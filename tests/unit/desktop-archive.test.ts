import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { machineArchive, readMachineArchive } from '../../src/storage/machine-backup'
import type { Profile } from '../../src/core/profiles'

test('round-trips a browser archive and native disk changes through the Python launcher', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'webcore-roundtrip-'))
  try {
    const profile: Profile = { id: 'source', name: 'Source', os: 'FreeDOS', ram: 32, diskMiB: 1, isoId: '', bootOrder: 'cdrom' }
    const disk = new Uint8Array(1048576)
    disk[510] = 0x55
    disk[511] = 0xaa
    const input = join(directory, 'input.webcore')
    const output = join(directory, 'output.webcore')
    const machine = join(directory, 'machine')
    writeFileSync(input, new Uint8Array(await machineArchive(profile, new Blob([disk]), { name: 'boot.iso', file: new Blob(['CD']) }).arrayBuffer()))
    const desktop = (...args: string[]) => promisify(execFile)('python3', ['-B', 'desktop/webcore.py', ...args], { timeout: 12000 })
    await desktop('import', input, machine)
    disk[1024] = 0x29
    writeFileSync(join(machine, 'disk.img'), disk)
    await desktop('export', machine, output, '--include-iso')
    const restored = await readMachineArchive(new Blob([new Uint8Array(readFileSync(output))]), 'restored')
    expect(restored.profile).toMatchObject({ id: 'restored', name: 'Source', diskMiB: 1, engine: 'x86', bootOrder: 'cdrom' })
    expect(await restored.iso?.text()).toBe('CD')
    expect(new Uint8Array(await restored.disk!.arrayBuffer())).toEqual(disk)
    await expect(desktop('export', machine, output)).rejects.toThrow()
    const blocked = join(directory, 'existing-directory')
    mkdirSync(blocked)
    await expect(desktop('export', machine, blocked)).rejects.toThrow()
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}, 30000)
