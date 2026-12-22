"""Worker tests with real atomic files, a simulated vault and no network."""
from datetime import datetime
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from .intuit import IntuitError
from .storage import Busy, Store, StorageError
from .sync import EASTERN, RESOURCES, Sync, cycle, summary


class FakeVault:
    """Opaque handles of the native helper's output length. No actual keys."""
    def __init__(self):
        self.records = {}
        self.initializations = 0

    def __call__(self, operation, data=b""):
        if operation == "initialize":
            self.initializations += 1
        elif operation == "seal":
            blob = os.urandom(28 + len(data))
            self.records[blob] = data
            return blob
        elif operation == "open" and data in self.records:
            return self.records[data]
        else:
            raise StorageError("Unknown record")


def grant(number):
    return dict(access_token=f"private-access-{number}", refresh_token=f"private-refresh-{number}",
                expires_in=3600, x_refresh_token_expires_in=8640000)


class SyncTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.vault = FakeVault()
        self.store = Store(Path(tmp.name).resolve() / "state", self.vault)
        self.api = Mock()
        self.api.exchange.return_value = grant(1)
        self.api.refresh.return_value = grant(2)
        self.api.read.side_effect = self.read
        self.now = datetime(2026, 12, 22, 10, tzinfo=EASTERN).timestamp()
        self.worker = Sync(self.store, lambda *args: self.api, lambda: self.now)

    def read(self, realm, access, resource):
        self.assertEqual(realm, "123456789")
        data = {"CompanyInfo": {"CompanyName": "private-name"}} if resource == "CompanyInfo" else {
            "Rows": {"Row": [{"value": "private-amount"}]}}
        return data, "private-trace"

    def connect(self, realm="123456789"):
        return self.worker.connect("private-id", "private-secret", realm, "private-code", "uri")

    def test_restart_and_status(self):
        self.assertEqual(self.worker.run(), "unconfigured")
        lines = self.connect()
        other = Store(self.store.root, self.vault)
        self.assertEqual(other.path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(other.root.stat().st_mode & 0o777, 0o700)
        self.assertEqual(tuple(other.load()["snapshot"]["data"]), RESOURCES)
        self.assertEqual(self.api.read.call_count, 3)
        for marker in ("private-", "123456789"):
            self.assertNotIn(marker, str(lines))
            self.assertNotIn(marker.encode(), other.path.read_bytes())
        self.assertNotIn("private-code", str(other.load()))
        client = Mock(return_value=self.api)
        restarted = Sync(other, client, lambda: self.now)
        self.assertEqual(restarted.run(), "current")
        client.assert_not_called()
        self.now += 3 * 86400
        self.assertEqual(restarted.run(), "synced")
        self.assertEqual(restarted.run(), "current")
        client.assert_called_once_with("private-id", "private-secret")
        self.assertEqual(self.api.read.call_count, 6)

    def test_six_eastern_on_both_dst_changes(self):
        for day, utc_hour in (("2026-03-08", 10), ("2026-11-01", 11)):
            due = datetime.fromisoformat(f"{day}T{utc_hour}:00:00+00:00").timestamp()
            self.assertLess(cycle(due - 1), day)
            self.assertEqual(cycle(due), day)

    def test_renew_before_reads_and_preserve_snapshot_on_partial_failure(self):
        self.connect()
        previous = self.store.load()["snapshot"]
        self.now += 86400

        def fail_last(realm, access, resource):
            pair = self.store.load()["tokens"]
            self.assertEqual((pair["access"], pair["refresh"]), ("private-access-2", "private-refresh-2"))
            self.assertEqual(access, pair["access"])
            if resource == "BalanceSheet":
                raise IntuitError("transient")
            return self.read(realm, access, resource)

        self.api.read.side_effect = fail_last
        self.assertEqual(self.worker.run(), "retry")
        state = self.store.load()
        self.assertEqual(state["snapshot"], previous)
        self.assertNotIn("private-", str(summary(state)))
        self.assertEqual(self.worker.run(), "waiting")
        self.now = state["failure"]["retry_after"]
        self.api.read.side_effect = self.read
        self.assertEqual(self.worker.run(), "synced")
        self.assertNotIn("failure", self.store.load())
        self.api.refresh.assert_called_once_with("private-refresh-1")
        self.now += 86400
        self.assertEqual(self.worker.run(), "synced")
        self.api.refresh.assert_called_with("private-refresh-2")

    def test_one_refresh_after_401_then_pause_until_reconnected(self):
        self.connect()
        self.api.read.side_effect = IntuitError("unauthorized")
        self.assertEqual(self.worker.run(force=True), "reconnect")
        self.assertEqual(self.worker.run(force=True), "reconnect")
        self.api.refresh.assert_called_once()
        self.assertEqual(self.api.read.call_count, 5)
        self.api.read.side_effect = self.read
        self.connect()
        self.assertEqual(self.worker.run(), "current")

    def test_initial_report_permanent_failure_does_not_claim_success(self):
        self.api.read.side_effect = [self.read("123456789", "", "CompanyInfo"),
                                     IntuitError("unauthorized"), IntuitError("unauthorized")]
        with self.assertRaises(IntuitError):
            self.connect()
        self.assertEqual(self.worker.run(), "reconnect")
        self.assertIsNone(self.store.load()["snapshot"])

    def test_initial_report_outage_does_not_lose_authorization(self):
        self.api.read.side_effect = [self.read("123456789", "", "CompanyInfo"),
                                     IntuitError("transient")]
        self.assertIn("will retry", " ".join(self.connect()))
        self.assertIsNone(self.store.load()["snapshot"])
        self.now += 1900
        self.api.read.side_effect = self.read
        self.assertEqual(self.worker.run(), "synced")
        self.api.exchange.assert_called_once()

    def test_refresh_expiry_never_sends_expired_token(self):
        self.connect()
        self.now += 8640000
        self.assertEqual(self.worker.run(), "reconnect")
        self.api.refresh.assert_not_called()

    def test_old_setup_cannot_undo_a_disconnect_even_with_legacy_state(self):
        self.connect()
        legacy = self.store.load()
        del legacy["connection"], legacy["generation"]
        self.store.save(legacy)
        self.worker.prepare_authorization(reconnect=False)
        self.api.revoke.return_value = ""
        other = Sync(self.store, lambda *args: self.api, lambda: self.now)
        self.assertEqual(other.disconnect(), "disconnected")
        with self.assertRaises(ValueError):
            self.connect()
        self.api.exchange.assert_called_once()
        self.assertEqual(self.worker.run(), "disconnected")

    def test_stale_reconnect_cannot_undo_later_disconnect(self):
        self.connect()
        self.api.revoke.return_value = ""
        self.worker.disconnect()
        self.worker.prepare_authorization(reconnect=True)
        other = Sync(self.store, lambda *args: self.api, lambda: self.now)
        other.reconnect("123456789", "new-code", "uri")
        other.disconnect()
        with self.assertRaises(ValueError):
            self.worker.reconnect("123456789", "old-code", "uri")
        self.assertEqual(self.api.exchange.call_count, 2)
        self.assertEqual(self.worker.run(), "disconnected")

    def test_state_transitions_reject_ambiguous_or_unknown_token_shapes(self):
        self.connect()
        record = self.store.load()
        for fields in ({"connection": "disconnected"}, {"connection": "disconnect_pending"},
                       {"connection": "unknown"}, {"tokens": {"refresh": "value"}}):
            self.store.save({**record, **fields})
            with self.assertRaises(StorageError):
                self.worker.run(force=True)
        self.api.refresh.assert_not_called()

    def test_revoked_refresh_stops_retries_even_after_next_due_time(self):
        self.connect()
        self.api.refresh.side_effect = IntuitError("reauthorize")
        for _ in range(2):
            self.now += 86400
            self.assertEqual(self.worker.run(), "reconnect")
        self.api.refresh.assert_called_once()
        self.assertEqual(self.api.read.call_count, 3)

    def test_cannot_proceed_to_reports_if_rotated_pair_cannot_be_saved(self):
        self.connect()
        self.now += 86400
        before = self.store.path.read_bytes()
        with patch("os.replace", side_effect=OSError), self.assertRaises(OSError):
            self.worker.run()
        self.api.refresh.assert_called_once()
        self.assertEqual(self.api.read.call_count, 3)
        self.assertEqual(before, self.store.path.read_bytes())

    def test_failed_profile_or_different_company_cannot_replace_connection(self):
        self.connect()
        before = self.store.path.read_bytes()
        with self.assertRaises(ValueError):
            self.connect("123456780")
        self.api.exchange.assert_called_once()
        self.api.read.side_effect = IntuitError("unauthorized")
        with self.assertRaises(IntuitError):
            self.connect()
        self.assertEqual(self.store.path.read_bytes(), before)

    def test_lock_and_failed_commit(self):
        self.connect()
        before = self.store.path.read_bytes()
        with self.store.locked(), self.assertRaises(Busy):
            self.worker.run(force=True)
        with patch("os.replace", side_effect=OSError), self.assertRaises(OSError):
            self.worker.run(force=True)
        self.assertEqual(self.store.path.read_bytes(), before)
        self.assertFalse(list(self.store.root.glob(".sealed-*")))

    def test_tampered_or_public_state_fails_closed_without_regenerating_key(self):
        self.connect()
        self.store.path.chmod(0o644)
        with self.assertRaises(StorageError):
            self.worker.run()
        self.store.path.chmod(0o600)
        self.store.path.write_bytes(self.store.path.read_bytes() + b"x")
        with self.assertRaises(StorageError):
            self.store.prepare()
        self.assertEqual(self.vault.initializations, 0)


if __name__ == "__main__":
    unittest.main()
