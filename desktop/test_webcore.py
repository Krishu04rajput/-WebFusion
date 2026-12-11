import json
import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from webcore import configured_architecture, export_archive, import_archive, qemu_arguments


class DesktopTests(unittest.TestCase):
    def test_import_and_qemu_arguments(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "backup.webcore"
            disk = b"WEBCORE" + b"\0" * (1048576 - 7)
            manifest = json.dumps({
                "version": 1, "profile": {"ram": 32, "diskMiB": 1}, "diskBytes": len(disk),
                "isoBytes": 3, "isoName": "../../outside.iso",
            }).encode()
            archive.write_bytes(struct.pack(">II", 0x5743424B, len(manifest)) + manifest + disk + b"iso")
            machine = root / "machine"
            import_archive(archive, machine)
            self.assertEqual((machine / "disk.img").read_bytes(), disk)
            self.assertEqual((machine / "install.iso").read_bytes(), b"iso")
            with self.assertRaises(ValueError):
                import_archive(archive, machine)
            with patch("webcore.shutil.which", return_value="/usr/bin/qemu-system-i386"):
                args = qemu_arguments(machine, "x86", 32, 1, "software", True)
            self.assertIn("file=disk.img,format=raw,if=ide", args)
            self.assertIn("none", args)
            self.assertIn("order=dc", args)

    def test_import_preserves_x64_profile_for_native_qemu(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive = root / "x64.webcore"
            profile = {"name": "Native x64", "engine": "x64", "firmware": "BIOS", "ram": 2047, "diskMiB": 512}
            manifest = json.dumps({"version": 1, "profile": profile, "diskBytes": 0, "isoBytes": 0}).encode()
            archive.write_bytes(struct.pack(">II", 0x5743424B, len(manifest)) + manifest)
            machine = root / "machine"
            import_archive(archive, machine)
            saved = json.loads((machine / "profile.json").read_text())
            self.assertEqual(saved, profile)
            with patch("webcore.shutil.which", return_value="/usr/bin/qemu-system-x86_64") as which:
                args = qemu_arguments(machine, configured_architecture(saved), saved["ram"], 1, "software", False)
            which.assert_called_once_with("qemu-system-x86_64")
            self.assertIn("2047", args)
            self.assertEqual((machine / "disk.img").stat().st_size, 512 * 1048576)
            with self.assertRaisesRegex(ValueError, "BIOS x86 profile"):
                export_archive(machine, root / "browser.webcore")

    def test_export_without_iso_is_bootable_from_disk_and_never_replaces_backup(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            machine = root / "Example"
            machine.mkdir()
            (machine / "disk.img").write_bytes(bytes(1048576))
            (machine / "install.iso").write_bytes(b"installer")
            destination = root / "output.webcore"
            export_archive(machine, destination)
            data = destination.read_bytes()
            magic, length = struct.unpack(">II", data[:8])
            manifest = json.loads(data[8:8 + length])
            self.assertEqual(magic, 0x5743424B)
            self.assertEqual(manifest["isoBytes"], 0)
            self.assertEqual(manifest["profile"]["bootOrder"], "disk")
            self.assertEqual(len(data) - 8 - length, 1048576)
            with self.assertRaises(ValueError):
                export_archive(machine, destination, include_iso=True)
            self.assertEqual(destination.read_bytes(), data)

    def test_unaligned_disk_leaves_no_destination(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "disk.img").write_bytes(bytes(1048577))
            destination = root / "output.webcore"
            with self.assertRaisesRegex(ValueError, "sector-aligned"):
                export_archive(root, destination)
            self.assertFalse(destination.exists())


if __name__ == "__main__":
    unittest.main()
