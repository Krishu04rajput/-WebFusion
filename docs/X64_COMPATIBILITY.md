# x86-64 backend evaluation

| Candidate | Browser execution and CPU | Firmware, display, disk, networking | Decision |
| --- | --- | --- | --- |
| [container2wasm](https://github.com/container2wasm/container2wasm) | Experimental WASI browser runner with Bochs for x86-64, built with a prepared Linux image | Browser example uses a terminal and a prepared container payload. Arbitrary ISO, UEFI, VGA input, writable sparse IDE and networking need adapter work and verification | Best candidate for further full-system integration. Container conversion is Apache-2.0, and bundled emulator and guest components have separate licenses. |
| [QEMU.js](https://github.com/atrosinenko/qemujs) | Emscripten port and proof-of-concept JIT. Repo last pushed in 2019 | Upstream QEMU system emulation differs from this port. The port explicitly lacks block devices. UEFI, VGA and NIC integration are unverified | Declined. QEMU component license obligations apply. |
| [WebVM / CheerpX](https://github.com/leaningtech/webvm) | Browser JIT and Linux userspace execution | No documented interchangeable PC firmware, arbitrary ISO boot or virtual IDE controller | Declined. WebVM is Apache-2.0, with separate CheerpX redistribution terms. |
| [Unicorn.js](https://github.com/alexaltea/unicorn.js) | Emscripten CPU emulation with an x86-64 mode and mapped guest memory. Requires WebAssembly and BigInt | CPU-only. No boot firmware, VGA, keyboard, IDE, CD-ROM or NIC | Selected for the isolated CPU proof only. GPLv2 code is fetched for tests and excluded from the application bundle. |
| [v86](https://github.com/copy/v86) | Browser Wasm JIT, 32-bit x86 | Existing BIOS, disk, VGA, input and isolated networking are integrated | Retain for 32-bit machines. BSD-2-Clause. |

No evaluated runtime provides a verified browser integration for arbitrary x86-64 ISO boot with WEBCORE's device and storage requirements. V0.10 verifies a prepared Debian x86-64 guest using container2wasm and its Bochs runtime. The X64 VM profile engine remains unavailable for arbitrary ISO and disk boot. The CPU proof maps a small memory region and executes a fixed x86-64 instruction sequence above the 4 GiB address boundary. It does not boot firmware. Browser memory ceilings, CPU extension coverage, framebuffer transfers, device timing and end-to-end performance require independent measurement with a full-system candidate.

## V0.10 Debian guest

The experimental Debian runtime includes a prepared Linux guest and filesystem. It boots in a dedicated Web Worker using a checksum-pinned upstream container2wasm artifact and a local WASI shim. Chromium reached a shell prompt and reported `x86_64` from the guest's `uname -m`. The WASI host exposes only serial descriptors. Network, host filesystem access, arbitrary ISO and disk attachment, and persistent storage are unavailable. Closing the Engines page terminates the session. The existing Chromium v86 tests still cover regular VM profiles.

## V0.11 Ubuntu Base shell

A compact Ubuntu Base 26.04.1 LTS amd64 filesystem runs in a temporary chroot inside the prepared x64 Linux guest. It includes Ubuntu's Bash, dpkg, and grep. A fixture script derives the filesystem from Canonical's checksum-pinned release archive. WEBCORE verifies the derived archive before sending it through the isolated serial channel. The guest uses the prepared Linux kernel. Ubuntu Desktop and the Ubuntu installer ISO remain outside this runtime, as do Arch, modern Android, and Windows installers.

The desktop launcher can select system QEMU's x86-64 emulator. A Linux BIOS disk boot verifies launcher integration. Full x64 OS installation is still a release gate for both editions.
