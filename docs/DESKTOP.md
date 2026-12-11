# Experimental desktop launcher

Install Python 3.10 or later and QEMU with the system emulation target on PATH. The launcher uses QEMU's native display. For serial-enabled guests use `--headless`. On an x86 host it tries KVM on Linux, WHPX on Windows or HVF on macOS and falls back to TCG. Use `--accelerator software` to select TCG directly. Host-specific acceleration and installers require separate acceptance tests.

```sh
python desktop/webcore.py import Machine.webcore ./imported-machine
python desktop/webcore.py start ./imported-machine
```

The current source accepts saved BIOS x64 web profiles for native QEMU and selects the x64 executable on import. Use **Export machine** in WEBCORE Web to transfer an existing profile and its media. This launcher uses legacy BIOS. UEFI-only media requires a native VM configured with UEFI. Return archives for WEBCORE Web remain limited to BIOS x86 profiles.

You can also create a directory containing a raw `disk.img` or an `install.iso`, then start it with `--architecture x64 --boot cd`. Use `--boot disk` after installation. Imported snapshots can first be restored as a new browser machine and exported as a v1 archive.

The launcher validates lengths, uses fixed output names, creates a new directory and streams disk bytes in bounded chunks. Zero blocks can become holes on supported filesystems. The guest has no network adapter or host-directory mounts. Close the QEMU window after a guest shutdown. iOS uses Safari’s Add to Home Screen.

Run `python desktop/launcher.py` with Python's Tk support installed to use the experimental native launcher window. It selects a local machine, opens QEMU's graphical guest window, reports process exit and offers a confirmed force stop. The QEMU backend has a Linux BIOS smoke test. Desktop CI runs a Tk launcher smoke test from each packaged build.

On a Debian-based build host, generate the local preview package with `bash desktop/package/build-deb.sh '1.1.0~preview1' /tmp/webcore-preview.deb`. The package declares system dependencies on Python, Tk, and QEMU.

## Install a preview package

Get installers and SHA-256 checksums from [GitHub Releases](https://github.com/Krishu04rajput/-WebFusion/releases) or the public WEBCORE Download page.

- **Windows x64** · Run the unsigned EXE installer and install QEMU separately. WEBCORE checks PATH and the standard QEMU installation directory.
- **macOS Apple Silicon or Intel** · Choose the DMG for your processor and copy WEBCORE to Applications. Install QEMU with `brew install qemu`. The app is ad hoc signed and the DMG is not notarized.
- **Debian-based Linux x64** · Run `sudo apt install ./webcore-linux-x64.deb` to install the package and dependencies.

The workflow installs or mounts each package before launching its UI in a smoke test. These checks cover packaging; guest compatibility and acceleration vary by host.

## Return a machine to WEBCORE Web

Shut down the native guest, choose its machine directory in the launcher, then select **Export .webcore**. The CLI equivalent is:

```sh
python desktop/webcore.py export ./imported-machine ./return.webcore
```

Add `--include-iso` to retain the installer. In WEBCORE Web, choose **Storage → Import machine** and select the backup to create a new machine. Return archives are for BIOS x86 guests with browser-compatible disk and RAM settings. They include the full raw logical disk size and require enough free space. The destination filesystem must support hard links so the finished backup can be published atomically. Keep the guest stopped during export, including in other launchers.

## Build the release packages

Push a `desktop-build-*` tag to run the platform package workflow. After its smoke tests pass, download the workflow artifacts, extract the packages, and generate a SHA-256 checksum file. Attach the packages and checksums to a GitHub Release. Update `public/release-manifest.json` from the published release asset metadata, then deploy the web build.
