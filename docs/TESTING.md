# Testing

Run type checking, lint, Vitest, Playwright, and a production build. The integration test imports a known FreeDOS image and checks guest VGA text and a command typed into the guest. Mobile layout is tested separately.

Manual verification on a physical device should include entering a DOS command, fullscreen, pause and reset, and pointer capture on a mouse-capable guest. FreeDOS command prompt interaction verifies keyboard input. It does not exercise a graphical mouse driver.

## V0.1 verification

- TypeScript strict check, ESLint, six Vitest cases, and the production build passed.
- Chromium passed the mobile layout, invalid media, profile reopen, real FreeDOS 1.4 boot, VGA command output, pause, resume, reset, and stop checks.
- Firefox could launch after relocating its XDG directories, but its browser context crashed before navigation in the cloud environment.
- Playwright WebKit was blocked by missing host libraries. Safari and physical mobile devices remain unverified. GitHub CI is configured to install the browser dependencies and run all three Playwright projects.
- The guest keyboard was verified from command output. Guest mouse behavior requires a mouse-capable guest test.

## V0.2 disk coverage

The disk integration test uses FreeDOS FDISK, FORMAT and SYS from the official LiveCD to create a bootable IDE disk. It writes a text file from the guest, stops to commit the disk, detaches the ISO, reloads WEBCORE and checks the file from the installed shell. The test exercises the bootable base system with no additional package installation.

Storage unit tests cover migration of a V0.1 database, checkpoint reopen, rejection of stale writes, and deletion of the owning profile and disk.

## V0.3 machine management coverage

The Chromium disk workflow duplicates an installed machine, attaches the installer ISO to the copy and selects **Hard disk first**. It checks that the copy boots the installed shell, reads the saved file, and records the configured boot priority in console activity. A storage unit test writes to a duplicate, deletes the original, and reopens the copy to verify separate disk ownership.

## V0.4 disk transfer coverage

The Chromium disk workflow downloads a paused machine's current image, rejects an invalid import, exports a saved FreeDOS disk, imports it as a new profile, and boots the imported disk to read a saved guest file. Unit tests cover the raw image size check, byte preservation, and low quota rejection before profile creation. The earlier stale-write test checks that a failed disk checkpoint preserves the committed image.

## V0.5 performance coverage

The Chromium boot test samples the guest instruction counter, checks another tab cannot start a guest while the first holds a Web Lock, and boots from the second tab after the first stops. The disk workflow checks that starts in the same page reuse compiled WebAssembly. Unit tests cover counter wrap and device memory advisories.

V0.5's Firefox smoke test crashed while creating a browser page in the cloud runner. The WebKit smoke test lacked host libraries. Those runs do not establish Firefox, Safari, or iPadOS compatibility.

## V0.6 network coverage

The Chromium networking test boots the official FreeDOS LiveCD, loads its NE2000 packet driver at I/O port `0x300` and IRQ 10, and runs mTCP Ping using a static IPv4 address. It checks the isolated peer replies and that an unused address does not resolve. Unit tests exercise ARP and echo replies, malformed frames, and destinations outside the two configured endpoints.

## V0.7 device coverage

The Chromium device test uses FreeDOS DEBUG to check the selected VirtIO network controller's PCI vendor and device ID. It programs the guest PIT and PC speaker, then measures Web Audio output before unmuting, after unmuting, and after muting. The existing NE2000 test continues to verify guest ping. A VirtIO guest driver round trip and Sound Blaster PCM playback are outside this coverage.

## V0.8 guest preset checks

`bash scripts/live-os-fixtures.sh` downloads and verifies the exact [pinned v86 demo media](https://github.com/copy/v86/blob/3d290f2/src/browser/main.js). The Chromium preset tests check exact image recognition, configuration, and saving the profile. Fixtures are excluded from Git and Vercel.

Tiny Core's CD-ROM path had trouble loading desktop extensions. Attaching the exact ISO as a temporary IDE disk reached the graphical desktop. A separate text-mode start verified keyboard input and opened a graphical terminal by adding `aterm` to the live session’s `.X.d` startup directory and running `startx`. Android reached the live boot menu. VESA mode detected the media at `/dev/sr0` and did not reach the home screen during testing.

## V0.8 repair regressions

Storage unit coverage now includes a V0.7 disk and existing duplicate ISO digests, sparse writes at a 32 GiB logical capacity, rejecting unsafe shrink requests, backup restoration, and ISO deduplication. Boot tests check firmware classification and verify that configured device priority reaches the engine. Diagnostic tests check actionable failure messages.

The Chromium disk workflow also grows the installed clone from 128 MiB to 1 GiB and boots it again to read the saved file. The narrow-layout browser test verifies custom RAM, a 4 GiB configuration, card removal, and backup restore across reloads. That test exercises configuration at mobile viewport width. Physical mobile input, guest boot at 32 GiB, and large archive performance require separate verification.

The Tiny Core Chromium regression asserts that the hybrid IDE image reaches the Linux kernel handoff. A separate attempt to check the default graphical boot timed out after 75 seconds at the handoff. Desktop behavior was verified in the earlier manual test documented above and needs a fresh verification on this build. Android preset detection is covered, and an Android home screen is still unverified.

## V0.9 engine checks

The Chromium X64 proof loads the pinned Unicorn.js fixture into a dedicated Web Worker and executes two instructions in 64-bit mode at guest address `0x100001000`. The probe asserts `RAX = 0x11223344`, then closes the emulator and terminates the worker. The production assets exclude the fixture. Use `bash scripts/x64-proof-fixture.sh` and `npm run test:e2e -- --project=chromium tests/e2e/x64.spec.ts` to repeat it.

The focused Chromium build passed all three checks for the CPU proof, unavailable-runtime gating after reload, and machine backup and hardware persistence in a narrow viewport. Unit coverage checks x86 fallback for legacy profiles, manual selection for ambiguous BIOS media, ARM and X64 rejection, and detection from PE machine headers even when filenames disagree. All 29 unit tests passed, along with TypeScript, ESLint and the production build. Firefox failed to launch its temporary profile, and WebKit failed dependency validation on the Cloud host. Neither reached the probe.

The main Chromium regression run passed 11 tests, including FreeDOS installation and disk growth, both adapter checks, audio, cross-tab coordination, the Tiny Core kernel handoff, and the independent X64 instruction probe. The focused final build also passed the added X64 setting and reload test, for 12 distinct passing Chromium checks across both runs.

## V0.10 Debian x64

Run `bash scripts/x64-linux-fixture.sh`, `npm run build`, and `npm run test:e2e -- --project=chromium tests/e2e/x64-linux.spec.ts`. The fixture script validates the assembled Wasm artifact against its pinned SHA-256. The Chromium boot check waits for Debian's real shell prompt, sends `uname -m` through the shared-memory serial channel, expects `x86_64`, and stops the worker. A separate test checks that a missing runtime shows a useful error and releases the session. The serial-channel unit test covers buffering, overflow, and wraparound.

The final production build passed the Chromium checks for Debian boot and unavailable-runtime recovery, the 64-bit CPU probe, engine preference persistence, and FreeDOS execution and cross-tab slot coordination. An initial focused FreeDOS run used a temporary configuration with a 30-second test limit and timed out during reset. The run passed with the repository's 120-second test limit. Firefox could not launch its temporary profile and WebKit lacked host libraries.

The main Chromium regression suite passed all 14 tests. The unit suite passed all 30 tests. TypeScript, lint, and the production build passed.

## V0.11 Ubuntu x64 shell

Prepare both optional runtime assets with `bash scripts/x64-linux-fixture.sh` and `bash scripts/x64-ubuntu-fixture.sh`. Build with `npm run build` and run `npm run test:e2e -- --project=chromium tests/e2e/ubuntu.spec.ts`. Chromium reached the Ubuntu Base 26.04.1 LTS prompt in about 90 seconds, displayed the release metadata from inside the Ubuntu filesystem, and ran `dpkg --print-architecture` with output `amd64`. The checks exercise Ubuntu userspace and the emulated Linux serial link. A separate unit test checks retry, acknowledgement, framing and completion.

## Hardware and Android upgrade

The pinned v86 IDE code reports the drive's sector count and implements extended reads with the low 32 LBA bits. It multiplies the sector number by the sector size without truncating the byte offset to 32 bits. The 128 GiB capacity probe boots a guest program at 2047 MiB RAM and uses BIOS INT 13h to read LBA 268435455, the last sector. The fixture stores two IndexedDB pages, and the storage tests separately grow a sparse disk and checkpoint a high-offset write. Older guest drivers can impose their own limits. Raw exports of very large disks still require space for the full image.

The pinned v86 RAM path uses a signed 32-bit RAM size and aligns it to 128 KiB. Memory64 changes WebAssembly addressing but does not change this emulator's RAM arithmetic. Prepared x64 shells still have image-defined memory. The browser budget is a heuristic based on Device Memory, with a 768 MiB fallback when the hint is absent. It is independent of the engine ceiling.

Android ISO inspection requires an Android-x86 volume, a system image, and a Linux boot protocol header before inferring 32- or 64-bit architecture. The exact Android 9 r2 ISO with SHA-256 `91cedb534ba095a0c9b3eceede4147967fd27beea9bba640776f787dc3555021` passed the 32-bit BIOS metadata check. An EFI executable alone can describe a different architecture from the Linux kernel, and unknown BIOS media previously required manually choosing X86.

The complete Android 9 ISO exceeded Chromium's usable local storage in the Cloud test environment when importing through the workspace. A separate Chromium probe handed the original browser File directly to the same v86 adapter, with 1536 MiB RAM and an 8 GiB sparse disk. SeaBIOS entered ISOLINUX, the Linux kernel ran, and Android init found the CD-ROM at `/dev/sr0`. The ACPI, MP table, PnP BIOS and MCE messages seen on the console preceded CD detection. They do not establish the cause of any later startup failure. Desktop, installation, persistence and APK execution remain unverified.

## V1.0 development preview

The browser tests cover additive IndexedDB migration, snapshot isolation, restore after reload, Download navigation, and the final sector of a sparse 128 GiB disk. Run the native importer and argument tests with `python3 -B -m unittest discover -s desktop -v`. The Linux QEMU 10.0 software-emulation smoke test booted a real BIOS disk and returned its serial marker. This validates native process launch and disk attachment. Full native guest installs and installer packages require separate platform testing.

## V1.1 portable backups

The archive contract test writes a browser v1 backup, imports it with the native CLI, edits the native disk, exports it, and verifies the returned archive using the browser reader. Python tests cover disk-first export with the installer omitted, unaligned-image rejection and preservation of existing backup files. The Chromium installation test also exercises the native CLI round-trip on a bootable FreeDOS disk.
