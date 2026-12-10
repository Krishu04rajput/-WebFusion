# Hardware support

V86 exposes a single virtual CPU, BIOS, VGA, keyboard, pointer, IDE raw disks, CD-ROM, PC speaker, SB16, NE2000 and VirtIO. The isolated network peer handles ARP and ping only. RAM ranges from 1 to 2047 MiB subject to the browser budget and guest minimum. There is no runtime CPU topology selection.

The test-only X64 probe verifies mapped memory and execution above 4 GiB. It exposes no guest-configurable hardware. BIOS, UEFI, VGA, input, persistent disks, networking, and machine lifecycle require a full-system backend.

The experimental desktop launcher exposes QEMU PC BIOS, IDE disks, CD-ROM, configurable vCPUs, RAM, and a serial or native display. Linux TCG has passed a BIOS boot check. Acceleration, additional devices, modern guest installation, and native installers remain unverified.

The browser RAM budget is an estimate. A browser can refuse a WebAssembly allocation below that budget, especially with other memory-intensive tabs open. WEBCORE reports the attempted guest RAM when initialization fails, and the profile can be edited and started again. The sparse IDE controller reads and writes sectors on demand. Its configured capacity does not count toward guest RAM or reserve the same amount of browser storage. A failed checkpoint keeps unsaved pages in memory and preserves the last committed disk.
