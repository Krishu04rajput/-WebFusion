WEBCORE Desktop 1.1 preview runs virtual machines locally using QEMU and imports compatible .webcore backups from WEBCORE Web.

| Package | Run on | Install |
| --- | --- | --- |
| Windows .exe | Windows x64 | Run the installer. Install QEMU separately and place it on PATH, or use its default Program Files location. The installer is unsigned. |
| macOS .dmg | Apple Silicon or Intel, according to the filename | Open the image and drag WEBCORE into Applications. Install QEMU separately (`brew install qemu`). The app is ad hoc signed and the image is not notarized. |
| Linux .deb | Debian-based Linux x64 | Run `sudo apt install ./webcore-linux-x64.deb`. APT installs Python, Tk and QEMU dependencies. |

Build smoke tests installed or mounted the packages and started the launcher. QEMU guest boot has a separate Linux BIOS smoke test. These checks do not establish guest OS compatibility or acceleration on every host. AppImage and native iOS packages are unavailable in this preview.

Verify the package SHA-256 against SHA256SUMS.
