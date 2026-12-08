# WEBCORE V0.8

Local-first x86 virtualization in a V3-style workspace. v86 runs in the browser with real VGA output, keyboard, and mouse adapters. Vercel serves only static application files.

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

## Verify

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium firefox webkit
bash scripts/freedos-fixture.sh
npm run test:e2e
```

## Deploy with GitHub and Vercel

GitHub Actions checks types, lint, unit tests, the static build, and Playwright. Connect the repository to a Vercel project using the Vite preset. Vercel reads `vercel.json` and serves `dist`. The Git integration can create preview deployments for pull requests. The application requires no deployment secrets or server runtime.

## Scope

FreeDOS is the first target. The BIOS catalog check cannot identify guest architecture or confirm that a particular OS can boot. The release runs one active guest per workspace and persists profiles and ISO images in IndexedDB. Guest hard disks are limited to 64–256 MiB. Snapshots are a later milestone. Physical keyboard and pointer capabilities depend on the device.

See [architecture](docs/ARCHITECTURE.md), [compatibility](docs/COMPATIBILITY.md), [testing](docs/TESTING.md), and [roadmap](docs/ROADMAP.md).

## Install FreeDOS to a persistent disk

Select a virtual hard disk when creating or editing a profile, and attach the FreeDOS LiveCD. Boot the installer and install to the IDE disk. After the installer finishes, stop the machine and wait for **Stopped**. Edit the profile, detach the ISO, then start the machine again. WEBCORE boots from the virtual hard disk when there is no attached ISO.

Pause or stop before closing the tab to checkpoint guest disk writes. Disk sizes are fixed once configured. Browser storage belongs to the current origin.

## Manage machines

Use **Edit** to configure memory, ISO association, and boot order. Automatic mode prefers an attached ISO. Choose **Hard disk first** to boot an installed disk while keeping the ISO attached. The guest BIOS can try the other device if it cannot boot the first.

Stop a machine before choosing **Duplicate**. The copy inherits its boot order, ISO association, memory allocation, and last saved virtual disk. Its disk can be changed or deleted independently. Open **Runtime activity** in the console to review recent events from the current browser session.

## Back up or restore a disk

Open **Storage** and choose **Export saved disk** to download a raw image of the most recent completed save. To restore it, choose **Import disk**. A 64, 128, or 256 MiB raw image opens as a new machine. The image contains guest disk data. ISO associations and VM settings are configured separately.

If a disk save fails, the VM stays paused with its current changes still in memory. Free space and retry **Stop**, or choose **Download current disk** in the console before closing the tab. Importing the recovery image creates a separate machine.

Disk images work as disk backups. Whole-VM snapshots require verified v86 state restoration and are outside this release.

## Performance and compatibility

**Performance** shows the running guest's measured instruction rate, configured RAM, and browser-reported device hints. **Settings** lists available browser features and guest compatibility. Memory advisories use the browser's approximate device memory when it is exposed. v86 still runs on the UI thread.

WEBCORE uses Web Locks to allow one active guest across tabs on the same origin. With no Web Locks API, each tab still allows one active guest. Stop a machine to release its slot.

## Try the isolated guest network

Edit a machine and set **Guest networking** to **Isolated test link** before starting it. Configure the guest's NE2000-compatible Ethernet driver and use the following static IPv4 settings.

| Setting | Value |
| --- | --- |
| Guest address | `192.168.86.2` |
| Netmask | `255.255.255.0` |
| Local ping peer | `192.168.86.1` |
| Gateway and DNS | Leave blank |

The peer answers ARP and IPv4 ping within the current VM session. It provides no internet access, host network access, or communication with other machines. Existing profiles open with their network disconnected.

## Guest sound and network adapters

In machine settings, enable **Guest sound** to connect v86's PC speaker and Sound Blaster 16 output to Web Audio. The console starts muted. Choose **Unmute sound** to allow playback. Sound Blaster software may need a guest driver or its own sound settings.

Select **NE2000** for FreeDOS or another guest with an NE2000 driver. Select **VirtIO** for a guest with a VirtIO network driver. Adapter choice controls the emulated hardware. **Guest networking** controls whether it connects to the browser-local ping peer.

## Try the live Linux and Android presets

Download the [Tiny Core Linux 11.0 image](https://i.copy.sh/TinyCore-11.0.iso), or run `bash scripts/live-os-fixtures.sh` to fetch both test images from the pinned v86 demo. In **New machine**, choose **Browse ISO**, select the image, and choose **Use suggested preset**. Suggestions use the full SHA-256 of the file. Other BIOS-bootable ISOs can still be attached manually.

Leave **Virtual hard disk** empty for live boot. The exact Tiny Core image boots from a temporary IDE disk and uses 256 MiB of guest RAM. The Android-x86 4.4 preset uses 512 MiB. Android is experimental, and the home screen has yet to be verified in WEBCORE. Guest networking defaults to disconnected.
