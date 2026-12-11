# Engine architecture

The registry separates capability metadata from available runtime adapters. The manager resolves a runtime only after compatibility analysis. The application passes a boot configuration to the selected runtime. The runtime creates and configures firmware and devices before returning a guest handle. The guest handle supports run/resume, pause, reset, destroy, display/input controls and telemetry. The machine controller owns visible state, cancellation, cross-tab coordination and diagnostic events.

The current VM profile system adapter is v86. V0.10 adds a separate worker-driven Bochs Debian session that shares the browser runtime lock and uses an isolated serial console. The test-only X64 CPU adapter has an isolated worker harness and never receives user media. A future system adapter must implement the runtime contract and validate its own device and disk attachment. Registering metadata alone does not create a runnable engine.

ISO architecture evidence comes from exact hashes, Linux kernel boot headers at common ISO paths, and bounded EFI PE header inspection. PE metadata describes a bootloader and can only provide probable evidence. BIOS-only metadata is ambiguous unless the payload is recognized. EFI executables hidden inside an embedded boot image are outside this inspection. ARM and positively detected x86-64 media are blocked from v86. Auto can attempt a default BIOS-only boot entry when guest architecture remains unknown. The profile displays that the attempt is unverified. Unresolved hybrid and mixed media still require an explicit selection.

The native launcher is separate from the browser engine registry. It imports v1 archives to local files and invokes system QEMU with an argument list. It has no browser IPC or host-network bridge.
