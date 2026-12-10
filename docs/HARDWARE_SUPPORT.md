# Hardware support

V86 exposes a single virtual CPU, BIOS, VGA, keyboard, pointer, IDE raw disks, CD-ROM, PC speaker, SB16, NE2000 and VirtIO. The isolated network peer handles ARP and ping only. RAM ranges from 1 to 2047 MiB subject to the browser budget and guest minimum. There is no runtime CPU topology selection.

The test-only X64 probe verifies mapped memory and execution above 4 GiB. It exposes no guest-configurable hardware. BIOS, UEFI, VGA, input, persistent disks, networking, and machine lifecycle require a full-system backend.
