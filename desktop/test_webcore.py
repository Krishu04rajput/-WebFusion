import json
import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from webcore import import_archive, qemu_arguments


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


if __name__ == "__main__":
    unittest.main()
