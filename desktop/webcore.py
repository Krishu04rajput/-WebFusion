#!/usr/bin/env python3
"""Local QEMU runner for WEBCORE v1 machine archives."""
import argparse
import json
import os
import platform
import shutil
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
        if config.get("engine") == "x64" or config.get("firmware", "BIOS") != "BIOS":
            raise ValueError("The desktop archive importer currently accepts BIOS x86 profiles.")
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


def qemu_arguments(machine, architecture, memory, cpus, accelerator, cd_first):
    if not 16 <= memory <= 32768 or not 1 <= cpus <= 16:
        raise ValueError("Choose 16–32768 MiB of guest RAM and 1–16 virtual CPUs.")
    binary = shutil.which({"x86": "qemu-system-i386", "x64": "qemu-system-x86_64"}[architecture])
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
    start = commands.add_parser("start")
    start.add_argument("machine", type=Path)
    start.add_argument("--architecture", choices=["x86", "x64"], default="x86")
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
        config = options.machine / "profile.json"
        profile = json.loads(config.read_text(encoding="utf-8")) if config.is_file() else {}
        memory = options.ram if options.ram is not None else max(16, profile.get("ram", 512))
        cd_first = options.boot == "cd" if options.boot else profile.get("bootOrder") == "cdrom"
        args = qemu_arguments(options.machine, options.architecture, memory, options.cpus, options.accelerator, cd_first)
        if options.headless:
            args += ["-display", "none", "-serial", "stdio"]
        return subprocess.run(args, cwd=options.machine, check=False).returncode
    except (OSError, ValueError) as error:
        parser.exit(1, f"WEBCORE: {error}\n")


if __name__ == "__main__":
    raise SystemExit(main())
