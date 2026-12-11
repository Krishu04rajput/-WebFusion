#!/usr/bin/env python3
"""Local QEMU runner for WEBCORE v1 machine archives."""
import argparse
import json
import os
import platform
import shutil
import sys
import struct
import subprocess
import tempfile
from pathlib import Path

MIB = 1024 ** 2
BLOCK = 1024 ** 2


def copy_image(source, destination, size, sparse=False):
    with destination.open("xb") as output:
        while size:
            data = source.read(min(BLOCK, size))
            if not data:
                raise ValueError("The archive was truncated.")
            if sparse and data.count(0) == len(data):
                output.seek(len(data), os.SEEK_CUR)
            else:
                output.write(data)
            size -= len(data)
        output.truncate()


def import_archive(archive, destination):
    destination = destination.resolve()
    if destination.exists():
        raise ValueError("Choose a new machine directory.")
    with archive.open("rb") as source:
        header = source.read(8)
        if len(header) != 8:
            raise ValueError("Invalid WEBCORE archive header.")
        magic, length = struct.unpack(">II", header)
        if magic != 0x5743424B or not 0 < length <= 65536:
            raise ValueError("Invalid WEBCORE archive header.")
        manifest = json.loads(source.read(length))
        if not isinstance(manifest, dict) or manifest.get("version") != 1:
            raise ValueError("Expected a version 1 WEBCORE archive.")
        disk, iso = manifest.get("diskBytes"), manifest.get("isoBytes")
        config = manifest.get("profile")
        if not isinstance(config, dict) or any(type(value) is not int or value < 0 for value in (disk, iso)):
            raise ValueError("Invalid WEBCORE archive metadata.")
        capacity = config.get("diskMiB", 0)
        if type(capacity) not in (int, float) or not 0 <= capacity <= 131072:
            raise ValueError("Disk capacity is outside the browser archive bounds.")
        if capacity * 2048 != int(capacity * 2048) or (disk and disk != capacity * MIB):
            raise ValueError("Disk capacity does not match archive.")
        if 8 + length + disk + iso != os.fstat(source.fileno()).st_size:
            raise ValueError("Archive lengths do not match the payload.")
        if config.get("engine") not in (None, "auto", "x86", "x64") or config.get("firmware", "BIOS") != "BIOS":
            raise ValueError("The desktop archive importer accepts BIOS x86 and x64 profiles.")
        if type(config.get("ram")) is not int or not 1 <= config["ram"] <= 2047:
            raise ValueError("Invalid browser guest memory allocation.")
        with tempfile.TemporaryDirectory(dir=destination.parent) as staging:
            machine = Path(staging) / "machine"
            machine.mkdir()
            if disk:
                copy_image(source, machine / "disk.img", disk, sparse=True)
            elif capacity:
                with (machine / "disk.img").open("xb") as blank:
                    blank.truncate(int(capacity * MIB))
            if iso:
                copy_image(source, machine / "install.iso", iso)
            (machine / "profile.json").write_text(json.dumps(config, indent=2), encoding="utf-8")
            destination.mkdir()
            try:
                for item in machine.iterdir():
                    item.rename(destination / item.name)
            except OSError:
                raise OSError(f"Machine import could not finish at {destination}. Inspect this directory before retrying.")


def export_archive(machine, destination, include_iso=False):
    """Write a browser-readable v1 archive from a stopped BIOS machine."""
    if destination.exists():
        raise ValueError("Choose a new backup file.")
    config = machine / "profile.json"
    profile = json.loads(config.read_text(encoding="utf-8")) if config.is_file() else {
        "name": machine.name[:40], "os": "Other 32-bit x86", "ram": 64,
        "engine": "x86", "firmware": "BIOS",
    }
    if not isinstance(profile, dict) or profile.get("engine") not in (None, "auto", "x86") or profile.get("firmware", "BIOS") != "BIOS":
        raise ValueError("Browser archives require a BIOS x86 profile.")
    name = profile.get("name")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 40:
        raise ValueError("A browser backup requires a machine name of 1–40 characters.")
    ram = profile.get("ram")
    if type(ram) is not int or not 1 <= ram <= 2047:
        raise ValueError("A browser backup requires 1–2047 MiB of configured RAM.")

    disk = machine / "disk.img"
    iso = machine / "install.iso"
    disk_bytes = disk.stat().st_size if disk.is_file() else 0
    iso_bytes = iso.stat().st_size if include_iso and iso.is_file() else 0
    if disk.is_file() and (not MIB <= disk_bytes <= 131072 * MIB or disk_bytes % 512):
        raise ValueError("Browser backups require a sector-aligned raw disk from 1 MiB to 128 GiB.")
    if include_iso and not iso_bytes:
        raise ValueError("There is no installation ISO to include.")
    if not disk_bytes and not iso_bytes:
        raise ValueError("Add a virtual disk or include an installation ISO.")

    profile = {**profile, "id": "desktop-export", "isoId": "", "engine": "x86", "firmware": "BIOS",
               "bootOrder": "cdrom" if iso_bytes and (not disk_bytes or profile.get("bootOrder") == "cdrom") else "disk"}
    profile.pop("diskMiB", None)
    if disk_bytes:
        profile["diskMiB"] = disk_bytes / MIB
    manifest = {"version": 1, "profile": profile, "diskBytes": disk_bytes, "isoBytes": iso_bytes}
    if iso_bytes:
        manifest["isoName"] = "install.iso"
    metadata = json.dumps(manifest, allow_nan=False).encode("utf-8")
    if len(metadata) > 65536:
        raise ValueError("The backup manifest exceeds the browser format limit.")

    with tempfile.TemporaryDirectory(dir=destination.parent) as staging:
        backup = Path(staging) / "machine.webcore"
        with backup.open("xb") as output:
            output.write(struct.pack(">II", 0x5743424B, len(metadata)))
            output.write(metadata)
            for path, size in ((disk, disk_bytes), (iso, iso_bytes)):
                if not size:
                    continue
                with path.open("rb") as source:
                    remaining = size
                    while remaining:
                        block = source.read(min(remaining, BLOCK))
                        if not block:
                            raise ValueError("A source image changed during export.")
                        output.write(block)
                        remaining -= len(block)
                    if source.read(1):
                        raise ValueError("A source image changed during export.")
            output.flush()
            os.fsync(output.fileno())
        # Publish a complete file atomically without replacing an existing destination.
        os.link(backup, destination)


def configured_architecture(profile):
    return "x64" if profile.get("engine") == "x64" else "x86"


def configured_cd_first(machine, profile):
    order = profile.get("bootOrder", "auto")
    return order == "cdrom" or (order == "auto" and (machine / "install.iso").is_file())


def qemu_arguments(machine, architecture, memory, cpus, accelerator, cd_first):
    if not 16 <= memory <= 32768 or not 1 <= cpus <= 16:
        raise ValueError("Choose 16–32768 MiB of guest RAM and 1–16 virtual CPUs.")
    executable = {"x86": "qemu-system-i386", "x64": "qemu-system-x86_64"}[architecture]
    binary = shutil.which(executable)
    if not binary and sys.platform == "darwin":
        binary = shutil.which(executable, path="/opt/homebrew/bin:/usr/local/bin")
    if not binary and sys.platform == "win32":
        binary = shutil.which(executable, path=r"C:\Program Files\qemu")
    if not binary:
        raise ValueError(f"Install QEMU for {architecture} and place its executable on PATH.")
    host = platform.machine().lower()
    candidates = {"Linux": "kvm", "Windows": "whpx", "Darwin": "hvf"}
    acceleration = candidates.get(platform.system())
    if host not in ("x86_64", "amd64", "i386", "i686"):
        acceleration = None
    args = [binary, "-machine", "pc", "-m", str(memory), "-smp", str(cpus), "-nic", "none", "-monitor", "none"]
    if acceleration and accelerator == "auto":
        args += ["-accel", acceleration]
    args += ["-accel", "tcg"]
    if (machine / "disk.img").is_file():
        args += ["-drive", "file=disk.img,format=raw,if=ide"]
    if (machine / "install.iso").is_file():
        args += ["-drive", "file=install.iso,format=raw,media=cdrom,readonly=on"]
    if not (machine / "disk.img").is_file() and not (machine / "install.iso").is_file():
        raise ValueError("The machine folder needs disk.img or install.iso.")
    return args + ["-boot", "order=dc" if cd_first else "order=cd"]


def main():
    parser = argparse.ArgumentParser(description="WEBCORE local QEMU runner")
    commands = parser.add_subparsers(dest="command", required=True)
    load = commands.add_parser("import")
    load.add_argument("archive", type=Path)
    load.add_argument("machine", type=Path)
    save = commands.add_parser("export", help="Back up a stopped BIOS x86 machine for WEBCORE Web.")
    save.add_argument("machine", type=Path)
    save.add_argument("archive", type=Path)
    save.add_argument("--include-iso", action="store_true")
    start = commands.add_parser("start")
    start.add_argument("machine", type=Path)
    start.add_argument("--architecture", choices=["x86", "x64"])
    start.add_argument("--ram", type=int)
    start.add_argument("--cpus", type=int, default=1)
    start.add_argument("--accelerator", choices=["auto", "software"], default="auto")
    start.add_argument("--boot", choices=["cd", "disk"])
    start.add_argument("--headless", action="store_true", help="Use a serial console instead of QEMU’s graphical window.")
    options = parser.parse_args()
    try:
        if options.command == "import":
            import_archive(options.archive, options.machine)
            return 0
        if options.command == "export":
            export_archive(options.machine, options.archive, options.include_iso)
            return 0
        config = options.machine / "profile.json"
        profile = json.loads(config.read_text(encoding="utf-8")) if config.is_file() else {}
        memory = options.ram if options.ram is not None else max(16, profile.get("ram", 512))
        cd_first = options.boot == "cd" if options.boot else configured_cd_first(options.machine, profile)
        architecture = options.architecture or configured_architecture(profile)
        args = qemu_arguments(options.machine, architecture, memory, options.cpus, options.accelerator, cd_first)
        if options.headless:
            args += ["-display", "none", "-serial", "stdio"]
        return subprocess.run(args, cwd=options.machine, check=False).returncode
    except (OSError, ValueError) as error:
        parser.exit(1, f"WEBCORE: {error}\n")


if __name__ == "__main__":
    raise SystemExit(main())
