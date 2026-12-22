"""Opt-in integration test. Use the installed Mac helper with disposable test state."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock

from .storage import ROOT, KeychainVault, Store, StorageError
from .sync import Sync
from .test_sync import grant


@unittest.skipUnless(sys.platform == "darwin" and (ROOT / "vault").is_file(),
                     "requires an installed sandbox helper")
class InstalledVaultTest(unittest.TestCase):
    def test_authenticated_storage_across_restarts(self):
        # Never open the real sandbox state, create a key, or contact Intuit.
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary).resolve() / "private"
            def storage():
                return Store(path, KeychainVault(ROOT / "vault"))
            api = Mock()
            api.exchange.return_value = grant(1)
            api.refresh.return_value = grant(2)
            api.read.side_effect = lambda realm, token, resource: (
                {"Rows": {"Row": [{"sample": "synthetic-report-value"}]}}, "fake-trace")
            worker = Sync(storage(), lambda *args: api, lambda: 1800000000)
            worker.connect("synthetic-client", "synthetic-secret", "123456789", "fake-code", "uri")
            del worker
            store = storage()
            self.assertEqual(Sync(store, lambda *args: api, lambda: 1800086400).run(), "synced")
            api.refresh.assert_called_once_with("private-refresh-1")
            self.assertEqual(storage().load()["tokens"]["refresh"], "private-refresh-2")
            api.revoke.return_value = "fake-trace"
            def restarted():
                return Sync(storage(), lambda *args: api, lambda: 1800086400)
            self.assertEqual(restarted().disconnect(), "disconnected")
            api.revoke.assert_called_once_with("private-refresh-2")
            self.assertNotIn("tokens", storage().load())
            self.assertEqual(restarted().run(force=True), "disconnected")
            api.exchange.return_value = grant(3)
            reconnect = restarted()
            reconnect.prepare_authorization(reconnect=True)
            reconnect.reconnect("123456789", "fake-code-new", "uri")
            self.assertEqual(storage().load()["tokens"]["refresh"], "private-refresh-3")
            self.assertEqual(restarted().run(), "current")
            encrypted = store.path.read_bytes()
            for marker in (b"synthetic-", b"123456789", b"private-", b"fake-trace"):
                self.assertNotIn(marker, encrypted)
            store.path.write_bytes(encrypted[:-1] + bytes([encrypted[-1] ^ 1]))
            with self.assertRaises(StorageError):
                store.load()
