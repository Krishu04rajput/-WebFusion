# Compatibility

FreeDOS x86 with a BIOS-bootable El Torito ISO is the first target. ISO validation checks the image structure and BIOS boot entry. It cannot determine the guest CPU requirements reliably. Use known 32-bit x86 media. x86-64 and UEFI-only guests are unsupported. A running emulator indicates CPU execution, and the guest display shows boot success or failure.

V0.1 uses conservative guest RAM settings and one active guest per workspace. The stock v86 browser screen and input adapters require the DOM. SharedArrayBuffer and cross-origin isolation are reported for diagnostics and are optional for this runtime.

V0.6 adds an opt-in NE2000 test link for guests with a matching packet driver. Its IPv4 peer supports ARP and ping. Guest TCP/UDP, DHCP, DNS, host access, and multi-VM networking are outside the current implementation.

V0.7 offers Sound Blaster 16 and PC speaker output through Web Audio, and NE2000 or VirtIO PCI Ethernet. FreeDOS uses the NE2000 driver. VirtIO requires a compatible guest driver. The isolated link retains the V0.6 IPv4 and ping limits.
