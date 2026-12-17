"""Offline tests. Real SSH, launch agents and Keychain are never accessed."""
import datetime as dt
import json
from pathlib import Path
import secrets
import tempfile
import unittest
from unittest.mock import patch
from cryptography.exceptions import InvalidTag
import life_backup as b


class BackupTest(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.folder = Path(work.name)
        self.key = secrets.token_bytes(32)
        self.day = dt.date(2026, 12, 17)
        self.data = {"events": [{"id": "entry", "date": "2008-02-09", "notes": "Private text 记忆",
                                 "extra": [4, True], "archived": True}],
                     "reflections": {"2008": "private"}, "hiddenTopicRows": {}, "topicOrderByArea": {},
                     "deletedImportIds": ["old"]}
        self.doc = {"revision": 17, "data": self.data}
        self.digest = b.hashlib.sha256(b.encode(self.doc)).hexdigest()
        self.raw = b.encode(dict(self.doc, sha256=self.digest))
        self.receipts = []
        def fake(cmd, raw=None):
            if cmd == "backup-export":
                return self.raw
            self.assertEqual(cmd, "backup-verified")
            self.receipts.append(json.loads(raw))
        remote = patch.object(b, "remote", fake)
        remote.start()
        self.addCleanup(remote.stop)

    def test_backup_restart_and_disaster_restore(self):
        path = b.backup(self.folder, self.key, self.day)
        self.assertNotIn(b"Private text", path.read_bytes())
        self.assertEqual(b.unpack(path, self.key)[0], self.doc)
        self.assertEqual(self.receipts, [{"revision": 17, "sha256": self.digest}])
        self.assertEqual(b.backup(self.folder, self.key, self.day), path)
        key, output = self.folder / "recovery.key", self.folder / "new.json"
        b.create(key, self.key.hex().encode())
        with patch.object(b, "BASE", self.folder), patch.object(b.sys, "argv",
             ["backup", "restore", str(path), str(output), "--recovery-key", str(key)]):
            b.main()
            self.assertEqual(json.loads(output.read_bytes()), self.data)
            with self.assertRaises(FileExistsError):
                b.main()

    def test_tampering_and_wrong_key(self):
        path = b.backup(self.folder, self.key, self.day)
        with self.assertRaises(InvalidTag):
            b.unpack(path, secrets.token_bytes(32))
        raw = path.read_bytes()
        path.write_bytes(raw[:-1] + bytes([raw[-1] ^ 1]))
        with self.assertRaises(InvalidTag):
            b.backup(self.folder, self.key, self.day)
        self.assertEqual(len(self.receipts), 1)
        self.raw = b'{}'
        with self.assertRaises(ValueError):
            b.backup(self.folder, self.key, self.day)
        self.assertTrue(path.exists())

    def test_retention(self):
        paths = [Path(f"{self.day - dt.timedelta(days=i)}-r1.lebackup") for i in range(1100)]
        keep = b.retain(paths)
        self.assertTrue(set(paths[:30]) <= keep)
        self.assertNotIn(paths[30], keep)
        self.assertIn(Path("2026-01-31-r1.lebackup"), keep)
        self.assertIn(Path("2024-12-31-r1.lebackup"), keep)
        self.assertNotIn(Path("2024-11-30-r1.lebackup"), keep)


if __name__ == "__main__":
    unittest.main()
