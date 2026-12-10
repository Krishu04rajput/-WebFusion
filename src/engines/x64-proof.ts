interface UnicornCpu {
  mem_map(address: bigint, size: number, permissions: number): void
  mem_write(address: bigint, bytes: number[]): void
  emu_start(begin: bigint, end: bigint, timeout: number, count: number): void
  reg_read_i64(register: number): bigint
  close(): void
}

export interface UnicornRuntime {
  Unicorn: new (architecture: number, mode: number) => UnicornCpu
  ARCH_X86: number
  MODE_64: number
  PROT_ALL: number
  X86_REG_RAX: number
}

// Test-only CPU adapter. This runtime has no system devices or VM boot API.
export function runX64Proof(runtime: UnicornRuntime) {
  const cpu = new runtime.Unicorn(runtime.ARCH_X86, runtime.MODE_64)
  const address = 0x1_0000_1000n
  // MOV RAX, 0x1122334455667788; SHR RAX, 32
  const program = [0x48, 0xb8, 0x88, 0x77, 0x66, 0x55, 0x44, 0x33, 0x22, 0x11, 0x48, 0xc1, 0xe8, 0x20]
  try {
    cpu.mem_map(address, 4096, runtime.PROT_ALL)
    cpu.mem_write(address, program)
    cpu.emu_start(address, address + BigInt(program.length), 0, 16)
    return cpu.reg_read_i64(runtime.X86_REG_RAX)
  } finally {
    cpu.close()
  }
}
