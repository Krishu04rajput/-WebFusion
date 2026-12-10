# WEBCORE V1.1 Preview

Local-first x86 virtualization in a V3-style workspace. v86 runs in the browser with real VGA output, keyboard, and mouse adapters. Vercel serves only static application files.

## Engine selection

New profiles default to AUTO. BIOS media with ambiguous guest architecture requires explicit X86 selection. The Engines page reports available hardware and limits. The X64 VM profile runtime remains unavailable for user-supplied disks and ISOs. V0.10 also provides a separate experimental Debian x64 session with a serial console. See the [engine evaluation](docs/X64_COMPATIBILITY.md) and [migration notes](docs/STORAGE_ARCHITECTURE.md).

## Run locally

Requires Node.js 22.13+ or 24.x.

```sh
npm ci
npm run dev
```

1. Download and extract the [FreeDOS LiveCD](https://www.freedos.org/download/).
2. In WEBCORE, choose **New machine**, enter a name, and select **Browse ISO**. Choose the extracted `FD14LIVE.iso`.
3. Create the profile and choose **Start**. Focus the guest display to type. Choose the FreeDOS live environment in the boot menu.
4. Choose **Stop** to release guest resources. Profiles and imported media are available after reopening the same origin.

## Boot the experimental Debian x64 guest

From the repository root, download and verify the prepared upstream runtime, then start WEBCORE:

```sh
npm ci
bash scripts/x64-linux-fixture.sh
npm run dev
```

Open **Engines → Boot Debian x64**. When the shell prompt appears, enter `uname -m` and select **Send command**. The guest should print `x86_64`. Use **Stop Debian** to release the runtime slot. The console supports line input and a bounded serial transcript. The guest filesystem is temporary.

The optional image is about 191 MiB and is excluded from Git. Serve it from the same origin with the `application/wasm` MIME type. The dev, preview, and Vercel configurations include cross-origin isolation headers for serial input. Deployment platforms may have artifact-size limits. The standard build works with or without this optional image.

## Verify

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium firefox webkit
bash scripts/freedos-fixture.sh
bash scripts/live-os-fixtures.sh
bash scripts/x64-proof-fixture.sh
npm run test:e2e
```

## Deploy with GitHub and Vercel

GitHub Actions checks types, lint, unit tests, the static build, and Playwright. Connect the repository to a Vercel project using the Vite preset. Vercel reads `vercel.json` and serves `dist`. The Git integration can create preview deployments for pull requests. The application requires no deployment secrets or server runtime.

## Scope

FreeDOS and Tiny Core Linux are verified with the exact fixtures in the compatibility guide. Android-x86 and ReactOS are experimental. The workspace persists profiles, ISO images, and IDE writes in IndexedDB. Virtual disk capacities are configurable up to 128 GiB, subject to browser storage quota and guest support. Physical keyboard and pointer capabilities depend on the device.

See [architecture](docs/ARCHITECTURE.md), [compatibility](docs/COMPATIBILITY.md), [testing](docs/TESTING.md), and [roadmap](docs/ROADMAP.md).

## Install FreeDOS to a persistent disk

Select a virtual hard disk when creating or editing a profile, and attach the FreeDOS LiveCD. Boot the installer and install to the IDE disk. After the installer finishes, stop the machine and wait for **Stopped**. Edit the profile, detach the ISO, then start the machine again. WEBCORE boots from the virtual hard disk when there is no attached ISO.

Pause or stop before closing the tab to checkpoint guest disk writes. To grow a disk, stop the guest, open **Storage**, select **Grow disk**, enter a capacity in MiB, and confirm. Existing guest partitions retain their size. Browser storage belongs to the current origin and the browser controls retention.

## Manage machines

Use **Edit** to configure memory, ISO association, and boot order. Automatic mode prefers an attached ISO. Choose **Hard disk first** to boot an installed disk while keeping the ISO attached. The guest BIOS can try the other device if it cannot boot the first.

Stop a machine before choosing **Duplicate**. The copy inherits its boot order, ISO association, memory allocation, and last saved virtual disk. Its disk can be changed or deleted independently. Open **Runtime activity** in the console to review events and download a JSON diagnostic log.

## Back up or restore a disk

Open **Storage** and choose **Export saved disk** to download a raw image of the most recent completed save. To restore it, choose **Import disk**. A sector-aligned raw image from 1 MiB to 128 GiB opens as a new machine. Raw images include unused sectors, so exports use the full virtual capacity. Browser and filesystem download limits still apply.

If a disk save fails, the VM stays paused with its current changes still in memory. Free space and retry **Stop**, or choose **Download current disk** in the console before closing the tab. Importing the recovery image creates a separate machine.

Use **Virtual machines → Export machine** for a .webcore file containing the profile, saved disk, and attached ISO. Use **Storage → Import machine** to restore it under a new ID. Machine backups preserve the powered-off configuration and storage. Emulator save states are unavailable.

## Performance and compatibility

**Performance** shows the running guest's measured instruction rate, configured RAM, and browser-reported device hints. **Settings** lists available browser features and guest compatibility. Guest RAM is configurable from 1 to 2047 MiB subject to the session budget. WEBCORE uses 40% of the browser’s reported device memory, or a conservative 768 MiB budget when the browser provides no hint. The v86 CPU runs on the main thread. ISO validation and SHA-256 hashing run in a worker when available.

WEBCORE uses Web Locks to allow one active guest across tabs on the same origin. With no Web Locks API, each tab still allows one active guest. Stop a machine to release its slot.

## Try the isolated guest network

Edit a machine and set **Guest networking** to **Isolated test link** before starting it. Configure the guest's NE2000-compatible Ethernet driver and use the following static IPv4 settings.

| Setting | Value |
| --- | --- |
| Guest address | `192.168.86.2` |
| Netmask | `255.255.255.0` |
| Local ping peer | `192.168.86.1` |
| Gateway and DNS | Leave blank |

The peer answers ARP and IPv4 ping within the current VM session. It provides no internet access, host network access, or communication with other machines. Existing profiles keep their saved link configuration. New profiles default to a disconnected link.

## Guest sound and network adapters

In machine settings, enable **Guest sound** to connect v86's PC speaker and Sound Blaster 16 output to Web Audio. The console starts muted. Choose **Unmute sound** to allow playback. Sound Blaster software may need a guest driver or its own sound settings.

Select **NE2000** for FreeDOS or another guest with an NE2000 driver. Select **VirtIO** for a guest with a VirtIO network driver. Select **No network card** to remove Ethernet hardware from the guest. Adapter choice controls the emulated hardware. **Guest networking** controls whether it connects to the browser-local ping peer.

## Try the live Linux and Android presets

Download the [Tiny Core Linux 11.0 image](https://i.copy.sh/TinyCore-11.0.iso), or run `bash scripts/live-os-fixtures.sh` to fetch both test images from the pinned v86 demo. In **New machine**, choose **Browse ISO**, select the image, and choose **Use suggested preset**. Suggestions use the full SHA-256 of the file. Other BIOS-bootable ISOs can still be attached manually.

Leave **Virtual hard disk** empty for live boot. The exact Tiny Core image boots from a temporary IDE disk and uses 256 MiB of guest RAM. The Android-x86 4.4 preset uses 512 MiB. Android is experimental, and the home screen has yet to be verified in WEBCORE. Guest networking defaults to disconnected.

## Upgrade an existing workspace

Open the upgrade on the same origin to retain local data. The IndexedDB schema upgrades in place to version 3. Existing raw disks, ISO records, and VM settings remain readable. Close other WEBCORE tabs if the upgrade is blocked. IndexedDB schema upgrades are forward-only, so export backups before checking out and running an older build against the same browser origin.

## Run the Ubuntu Base 26.04.1 LTS shell

Prepare both optional assets before running the dev server or building:

```sh
bash scripts/x64-linux-fixture.sh
bash scripts/x64-ubuntu-fixture.sh
npm run dev
```

In **Engines**, select **Ubuntu Base 26.04.1 LTS x64** and start the guest. The fixture script verifies Canonical’s archive and packages a compact shell with Bash, dpkg, and grep. WEBCORE verifies that smaller payload and transfers it into the emulated guest over its serial link. The transfer can take a few minutes. The Ubuntu shell runs in a temporary chroot using the prepared guest's Linux kernel. Run `cat /etc/os-release` and `dpkg --print-architecture` to check the userspace release and architecture. Full Ubuntu kernel and desktop boot, arbitrary ISO installation, internet access, and persistent x64 disks remain unavailable.

## License

WEBCORE source code is available under the [MIT License](LICENSE). Bundled emulator and firmware components retain their original terms in [third-party notices](public/emulator/NOTICE.txt).

## V1.0 development preview

The Storage page supports disk snapshots with named restore points. Restoration creates a new disk-first VM. Use the Download page for platform instructions and published release assets.

The experimental desktop launcher runs QEMU locally and can import existing browser backups. See [Desktop setup](docs/DESKTOP.md) and the [V1.0 audit](docs/V1-AUDIT.md).
