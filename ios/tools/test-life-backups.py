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


    def test_retry(self):
        timeout = b.subprocess.TimeoutExpired("ssh", 180)
        with patch.object(b.subprocess, "run", side_effect=[
                timeout, b.subprocess.CompletedProcess([], 0, stdout=b"reply")]) as run, \
             patch.object(b.time, "sleep") as sleep:
            self.assertEqual(b.ssh_read("fixture"), b"reply")
            self.assertEqual(run.call_count, 2)
            sleep.assert_called_once_with(15)
        with patch.object(b.subprocess, "run", side_effect=timeout), patch.object(b.time, "sleep"):
            with self.assertRaises(b.subprocess.TimeoutExpired):
                b.ssh_read("fixture")

    def test_media_recovery(self):
        media, originals, drive = (self.folder/k for k in ("Mac", "Original", "Drive"))
        for d in (media, originals, drive):
            d.mkdir()
        name = "00000000-0000-0000-0000-000000000000.mov"
        other = name.replace(".mov", ".jpeg")
        payload = b"private video contents"
        (media/name).write_bytes(payload)
        (originals/name).write_bytes(payload)
        self.data["events"][0].update(appleResources=["Resources/"+name], journalFiles=[other])
        digest = b.digest(b.encode(self.doc))
        self.raw = b.encode(dict(self.doc, sha256=digest))
        archive = b.backup(self.folder, self.key, self.day)
        with patch.multiple(b, BASE=self.folder, MEDIA=media, ORIGINALS=originals, CLOUD=drive), \
             patch.object(b, "server_media", return_value={other:dict(size=3, sha256=b.digest(b"pic"))}), \
             patch.object(b,"ssh_read",return_value=b"pic"):
            result = b.full_backup(archive,self.key)
            self.assertEqual(result["files"],2)
            self.assertEqual(b.full_backup(archive,self.key), result)
            cloud = drive/"Life Compass Backups"
            catalog = next(cloud.glob("*.lcindex"))
            output = self.folder/"restore"
            self.assertEqual(b.verify_full(catalog,self.key,output), result)
            self.assertEqual((output/"AppleMedia"/name).read_bytes(),payload)
            self.assertEqual((output/"AppleMedia"/other).read_bytes(),b"pic")
            with self.assertRaises(FileExistsError):
                b.verify_full(catalog,self.key,output)
            self.assertNotIn(name.encode(),catalog.read_bytes())
            obj = next((cloud/"Objects").glob("*.sealed"))
            self.assertNotIn(payload, obj.read_bytes())
            obj.write_bytes(obj.read_bytes()[:-1])
            with self.assertRaises(InvalidTag):
                b.verify_full(catalog,self.key)
            self.assertEqual(b.verify_full(self.folder/"Full"/catalog.name,self.key),result)
            with self.assertRaises(ValueError):
                b.check_links(self.doc, {name: {}})

    def test_unconfirmed_upload(self):
        pending = b.subprocess.CompletedProcess([], 1, stdout="expected=2 uploaded=1 errors=1 conflicts=0")
        with patch.object(b.subprocess, "run", return_value=pending), patch.object(b.time, "sleep"), \
             patch.object(b, "BASE", self.folder):
            with self.assertRaises(RuntimeError):
                b.confirm_upload({})
            self.assertEqual(json.loads((self.folder/"backup-status.json").read_bytes())["stage"], "upload_pending")


if __name__ == "__main__":
    unittest.main()
