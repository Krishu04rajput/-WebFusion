# Experimental desktop launcher

Install Python 3.10 or later and QEMU with the system emulation target on PATH. The launcher uses QEMU's native display. For serial-enabled guests use `--headless`. On an x86 host it tries KVM on Linux, WHPX on Windows or HVF on macOS and falls back to TCG. Use `--accelerator software` to select TCG directly. Host-specific acceleration and installers require separate acceptance tests.

```sh
python desktop/webcore.py import Machine.webcore ./imported-machine
python desktop/webcore.py start ./imported-machine
```

You can also create a directory containing a raw `disk.img` or an `install.iso`, then start it with `--architecture x64 --boot cd`. Use `--boot disk` after installation. Imported snapshots can first be restored as a new browser machine and exported as a v1 archive.

The launcher validates lengths, uses fixed output names, creates a new directory and streams disk bytes in bounded chunks. Zero blocks can become holes on supported filesystems. The guest has no network adapter or host-directory mounts. Close the QEMU window after a guest shutdown. Native packages, signing, and a graphical VM manager are pending. iOS uses Safari's Add to Home Screen.

Run `python desktop/launcher.py` with Python's Tk support installed to use the experimental native launcher window. It selects a local machine, opens QEMU's graphical guest window, reports process exit and offers a confirmed force stop. The QEMU backend has a Linux BIOS smoke test. The Tk window still needs platform acceptance testing.

On a Debian-based build host, generate the local preview package with `bash desktop/package/build-deb.sh '1.1.0~preview1' /tmp/webcore-preview.deb`. CI builds this package and a checksum as workflow artifacts. The package has system dependencies on Python, Tk, and QEMU. Package metadata, extraction, and the extracted CLI have been checked. End-to-end package installation and GUI launch are pending.

## Return a machine to WEBCORE Web

Shut down the native guest, choose its machine directory in the launcher, then select **Export .webcore**. The CLI equivalent is:

```sh
python desktop/webcore.py export ./imported-machine ./return.webcore
```

Add `--include-iso` to retain the installer. In WEBCORE Web, choose **Storage → Import machine** and select the backup to create a new machine. Return archives are for BIOS x86 guests with browser-compatible disk and RAM settings. They include the full raw logical disk size and require enough free space. The destination filesystem must support hard links so the finished backup can be published atomically. Keep the guest stopped during export, including in other launchers.
