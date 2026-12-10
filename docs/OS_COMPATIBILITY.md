# OS compatibility

| Guest | Architecture / engine | Firmware | RAM min / recommended | Disk min / recommended | CPU and graphics | Status and limitations |
| --- | --- | --- | --- | --- | --- | --- |
| FreeDOS 1.4 | x86 / v86 | BIOS | 4 / 32 MiB | live / 64 MiB | IA-32-compatible CPU, VGA | VERIFIED in Chromium |
| Tiny Core 11.0 | x86 / v86 | BIOS | 128 / 256 MiB | live / live | IA-32, VGA | EXPERIMENTAL for current graphical boot. Kernel handoff tested |
| Android-x86 4.4-r1 | x86 / v86 | BIOS | 256 / 512 MiB | live / live | pinned non-SSE3 build, VESA | EXPERIMENTAL. Boot menu only |
| ReactOS 0.4 series | x86 / v86 | BIOS | 64 / 256 MiB | 512 MiB / 2 GiB | IA-32, VGA | UNTESTED |
| Prepared Debian (container2wasm demo) | x86-64 / Bochs | Bundled | Fixed by prepared image | Temporary | Serial console | EXPERIMENTAL. Boot and shell command verified in Chromium |
| Modern Linux distributions | x86-64 / unavailable | varies | distribution-specific | distribution-specific | distribution-specific ISA and graphics | UNSUPPORTED in WEBCORE |
| Other x86-64 guests including Windows 11 | x86-64 / unavailable | guest-specific | guest-specific | guest-specific | guest-specific | UNSUPPORTED in WEBCORE |

Resource figures are profile planning values. The ISO library displays its separate image compatibility classification. An exact checksum can verify architecture independently of OS boot status.
