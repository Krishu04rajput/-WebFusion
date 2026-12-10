# Compatibility

WEBCORE uses 32-bit x86 v86 with SeaBIOS. x86-64, ARM, and UEFI-only guests are unsupported. The CPU starts before the guest has booted. Check the VGA display to confirm guest startup.

| Profile | Firmware and devices | RAM planning minimum / recommended | Disk planning minimum / recommended | Boot evidence |
| --- | --- | --- | --- | --- |
| FreeDOS 1.4 | BIOS, IDE, VGA | 4 / 32 MiB | Live boot / 64 MiB | Live boot, installation, and persistent disk boot verified in Chromium |
| Tiny Core Linux 11.0 | BIOS, hybrid IDE live image, VGA | 128 / 256 MiB | Live boot / live boot | Desktop and keyboard verified with the exact 32-bit image in Chromium |
| Android-x86 4.4-r1 | BIOS, CD-ROM and VESA | 256 / 512 MiB | Live boot attempt / live boot attempt | Experimental. Boot menu reached. The Android home screen remains unverified |
| ReactOS | BIOS, IDE, VGA | 64 / 256 MiB | 512 MiB / 2 GiB | Experimental. WEBCORE installation and boot are unverified |
| Generic 32-bit x86 | BIOS, guest-dependent devices | 1 MiB engine minimum / 64 MiB starting point | Guest dependent | Experimental. Confirm CPU and device requirements per ISO |

The library reports **Supported** for exact verified images, **Experimental** for structurally bootable BIOS media without a verified guest, **Unsupported** for media without the required default BIOS entry, and **Invalid ISO** on invalid or incomplete structures. EFI loader filenames can identify some architectures. An x86 BIOS record alone does not identify the installed guest's bitness. Validation checks structure and a streamed fingerprint. It does not verify every filesystem or guest file.

The v86 RAM ceiling is 2047 MiB. WEBCORE separately sets a conservative session budget based on the approximate browser device-memory hint. Disk targets extend to 128 GiB, but browser quota, guest filesystem and IDE compatibility govern usable capacity. Sparse provisioning avoids allocating blank sectors. Raw exports and restored archives use the full virtual capacity.

NE2000 has a verified FreeDOS packet-driver path to the optional isolated ARP and IPv4 ping peer. VirtIO has a verified PCI device, and driver traffic remains unverified. No gateway, internet, host, DNS, DHCP, or cross-VM routing is configured. The console supports PC speaker and Sound Blaster output via Web Audio. Playback requires user interaction. Sound Blaster PCM remains unverified.

Desktop and mobile browsers expose different storage, input and WebAssembly capabilities. Cross-origin isolation and SharedArrayBuffer are informational for the pinned main-thread v86 runtime. Browser-specific verification is listed in the testing guide.

The V1.0 development preview adds disk snapshots and a desktop QEMU launcher. The browser compatibility classifications still apply. Desktop BIOS disk boot has been verified with a test fixture on Linux.
