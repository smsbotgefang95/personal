"""Exercise the sandbox connection lifecycle without Keychain or Intuit."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from .intuit import IntuitError
from .storage import Store, StorageError
from .sync import Sync, summary
from .test_sync import FakeVault, grant


REALM = "123456789"
REDIRECT = "http://localhost:8765/quickbooks/callback"
STATE = "a" * 32
KEYS = ("private-client", "private-secret")


class DisconnectTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = Store(Path(tmp.name).resolve() / "state", FakeVault())
        self.now = 1_800_000_000
        self.api = Mock()
        self.api.exchange.return_value = grant(1)
        self.api.refresh.return_value = grant(2)
        self.api.read.return_value = ({"CompanyInfo": {"CompanyName": "private-name"},
                                      "Rows": {"Row": [{"value": "private-value"}]}}, "private-tid")
        self.api.revoke.return_value = "private-revocation"
        self.api.authorization_url.return_value = "https://example.invalid/private-start"
        self.client = Mock(return_value=self.api)
        self.worker = Sync(self.store, self.client, lambda: self.now)

    def enroll(self):
        self.worker.connect(*KEYS, REALM, "private-code", REDIRECT)
        self.client.reset_mock()

    def assertRedacted(self, lines):
        self.assertNotIn("private-", str(lines))
        self.assertNotIn(REALM, str(lines))

    def assertPaused(self, expected):
        other = Store(self.store.root, self.store.vault)
        client = Mock()
        restarted = Sync(other, client, lambda: self.now + 86400)
        self.assertEqual(restarted.run(), expected)
        self.assertEqual(restarted.run(force=True), expected)
        client.assert_not_called()
        state = other.load()
        self.assertEqual(state["connection"], expected)
        self.assertRedacted(summary(state))
        if expected == "disconnected":
            self.assertNotIn("tokens", state)
            self.assertNotIn("private-refresh-", str(state))
        self.assertNotIn("private-access-", str(state))

    def assertReconnectBlocked(self):
        with self.assertRaises(ValueError):
            self.worker.reconnect_url(STATE, REDIRECT)
        with self.assertRaises(ValueError):
            self.worker.reconnect(REALM, "private-new-code", REDIRECT)

    def test_unconfigured_and_active_guards(self):
        self.assertEqual(self.worker.disconnect(), "unconfigured")
        self.assertReconnectBlocked()
        self.client.assert_not_called()
        self.enroll()
        self.assertReconnectBlocked()
        self.client.assert_not_called()

    def test_pause_before_revoking_latest_token_then_idempotent_disconnect(self):
        self.enroll()
        self.now += 86400
        self.assertEqual(self.worker.run(), "synced")
        old = self.store.load()

        def revoke(token):
            self.assertEqual(token, grant(2)["refresh_token"])
            pending = self.store.load()
            self.assertEqual(pending["connection"], "disconnect_pending")
            self.assertEqual(pending["tokens"], {"refresh": token})
            self.assertNotIn("private-access-", str(pending))
            return "private-revocation"

        self.api.revoke.side_effect = revoke
        self.assertEqual(self.worker.disconnect(), "disconnected")
        self.assertPaused("disconnected")
        saved = self.store.load()
        for key in ("client_id", "client_secret", "realm", "snapshot"):
            self.assertEqual(saved[key], old[key])
        self.assertEqual(self.worker.disconnect(), "disconnected")
        self.api.revoke.assert_called_once()

    def test_pending_prevents_sync_and_enrollment_until_explicit_retry(self):
        self.enroll()
        self.api.revoke.side_effect = IntuitError("transient")
        self.assertEqual(self.worker.disconnect(), "disconnect_pending")
        self.assertPaused("disconnect_pending")
        self.assertReconnectBlocked()
        with self.assertRaises(ValueError):
            self.worker.connect(*KEYS, REALM, "private-new-code", REDIRECT)
        self.api.revoke.assert_called_once_with("private-refresh-1")
        self.api.exchange.assert_not_called()
        self.api.revoke.side_effect = None
        self.assertEqual(self.worker.disconnect(), "disconnected")
        self.api.revoke.assert_called_with("private-refresh-1")
        self.assertEqual(self.api.revoke.call_count, 2)
        self.assertPaused("disconnected")

    def test_failed_first_commit_does_not_revoke(self):
        self.enroll()
        previous = self.store.path.read_bytes()
        with patch.object(self.store, "save", side_effect=StorageError), self.assertRaises(StorageError):
            self.worker.disconnect()
        self.api.revoke.assert_not_called()
        self.assertEqual(self.store.path.read_bytes(), previous)

    def test_failed_final_commit_keeps_pause_durable(self):
        self.enroll()
        save = self.store.save

        def fail_after_revoke(state):
            if self.api.revoke.called:
                raise StorageError
            save(state)

        with patch.object(self.store, "save", side_effect=fail_after_revoke), self.assertRaises(StorageError):
            self.worker.disconnect()
        self.api.revoke.assert_called_once()
        self.assertPaused("disconnect_pending")
        self.assertEqual(self.worker.disconnect(), "disconnected")
        self.assertPaused("disconnected")

    def test_reconnect_uses_stored_keys_and_resumes_daily_runs(self):
        self.enroll()
        self.worker.disconnect()
        self.client.reset_mock()
        self.assertEqual(self.worker.reconnect_url(STATE, REDIRECT), self.api.authorization_url.return_value)
        self.client.assert_called_once_with(*KEYS)
        self.api.authorization_url.assert_called_once_with(STATE, REDIRECT)
        self.client.reset_mock()
        self.api.exchange.return_value = grant(3)
        lines = self.worker.reconnect(REALM, "private-new-code", REDIRECT)
        self.assertRedacted(lines)
        self.client.assert_called_once_with(*KEYS)
        self.api.exchange.assert_called_once_with("private-new-code", REDIRECT)
        self.assertNotIn("private-new-code", str(self.store.load()))
        self.assertEqual(self.worker.run(), "current")
        self.now += 86400
        self.assertEqual(self.worker.run(), "synced")
        self.api.refresh.assert_called_once_with("private-refresh-3")
        self.assertEqual(self.api.read.call_count, 6)

    def test_reconnect_rejects_wrong_company_or_failed_profile(self):
        self.enroll()
        self.worker.disconnect()
        previous = self.store.path.read_bytes()
        with self.assertRaises(ValueError):
            self.worker.reconnect("77777", "private-new-code", REDIRECT)
        self.api.exchange.assert_not_called()
        self.api.read.side_effect = IntuitError("unauthorized")
        with self.assertRaises(IntuitError):
            self.worker.reconnect(REALM, "private-new-code", REDIRECT)
        self.assertEqual(self.store.path.read_bytes(), previous)
        self.assertPaused("disconnected")

    def test_expired_grant_can_reconnect_with_saved_client(self):
        self.enroll()
        self.api.refresh.side_effect = IntuitError("reauthorize")
        self.now += 86400
        self.assertEqual(self.worker.run(), "reconnect")
        self.worker.reconnect_url(STATE, REDIRECT)
        self.api.exchange.return_value = grant(3)
        self.worker.reconnect(REALM, "private-new-code", REDIRECT)
        self.assertEqual(self.worker.run(), "current")
        self.assertNotIn("failure", self.store.load())
        self.api.revoke.assert_not_called()


if __name__ == "__main__":
    unittest.main()
