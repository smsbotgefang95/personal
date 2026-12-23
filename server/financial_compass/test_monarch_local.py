"""Offline, private fixtures for Mac scheduling, consent and the end of the trial."""
from collections import Counter
from contextlib import contextmanager
from copy import deepcopy
from datetime import timedelta
import http.client
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import Mock, patch

from . import monarch_local as local, plaid_worker as w, storage
from .test_plaid_worker import FAKE, NOW, mock_fetch, packet

DAY = NOW.replace(hour=7) + timedelta(days=1)


class Memory:
    def __init__(self, value):
        self.value = value
        self.path = Mock()
        self.lock = False

    @contextmanager
    def locked(self):
        if self.lock:
            raise storage.Busy
        self.lock = True
        try:
            yield
        finally:
            self.lock = False

    def load(self):
        return deepcopy(self.value)

    def save(self, state):
        self.value = deepcopy(state)


class LocalTest(unittest.TestCase):
    def setUp(self):
        self.data = Memory(w.initialize(FAKE, NOW.date()))
        self.import_day(NOW)
        w.reconcile(self.data.value, packet(NOW), NOW)
        self.auth = Memory(dict(local.settings(self.data.value), client_id="private-client",
                                refresh="private-refresh", verified=w.stamp(NOW)))
        self.at = NOW
        def read(*args):
            self.assertFalse(self.data.lock)
            self.assertTrue(self.auth.lock)
            self.assertEqual(self.auth.value["refresh"], "replacement")
            return packet(self.at)
        self.exchange = self.enterContext(patch.object(local.mcp, "exchange",
                                                       return_value=("private-access", "replacement")))
        self.enterContext(patch.object(local.mcp, "Client"))
        self.fetch = self.enterContext(patch.object(local.reference, "fetch", side_effect=read))
        self.enterContext(patch.object(local, "now", side_effect=lambda: self.at))

    def import_day(self, at):
        with patch.object(w.source, "fetch", side_effect=mock_fetch):
            w.import_data(self.data, self.data.load(), FAKE, at, True, lambda c, item: item)

    def tick(self, at):
        self.at = at
        return local.scheduled(self.data, at, self.auth)

    def test_proof_is_read_only_no_baseline_or_early_duplicate(self):
        original = self.data.load()
        with self.auth.locked():
            self.assertEqual(local.attempt(self.auth, self.auth.load(), self.data, NOW, trial=True), 0)
        self.assertEqual(original, self.data.value)
        self.assertNotIn("checked", self.auth.value)
        for at in (NOW.replace(hour=20), DAY - timedelta(minutes=1)):
            self.assertEqual(self.tick(at), 0)
        self.fetch.assert_called_once()
        self.import_day(DAY)
        self.assertEqual(self.tick(DAY), 0)
        self.assertEqual(self.tick(DAY + timedelta(hours=6)), 0)
        self.assertEqual(len(self.data.value["checks"][str(DAY.date())]), 1)
        self.assertEqual(self.fetch.call_count, 2)
        status = local.local_status(self.auth.value)
        for secret in ("private-", "replacement", "test-ins_", "key-ins_", "mon'"):
            self.assertNotIn(secret, str(status))

    def test_waits_for_import_retries_and_caps_errors(self):
        self.assertEqual(self.tick(DAY), 1)
        self.exchange.assert_not_called()
        self.import_day(DAY)
        self.fetch.side_effect = ValueError("confidential")
        for minutes in (15, 60, 120, 180):
            self.tick(DAY + timedelta(minutes=minutes))
        self.assertEqual(self.exchange.call_count, 2)
        self.assertEqual(self.auth.value["issue"], "comparison-failed")
        self.assertNotIn("confidential", repr(self.auth.value))
        self.assertNotIn(str(DAY.date()), self.data.value["checks"])
        self.assertEqual(self.auth.value["refresh"], "replacement")

    def test_disappearing_account_and_scope_change_stop_commit(self):
        self.import_day(DAY)
        payload = packet(DAY)
        payload["accounts"][0]["id"] = "another"
        self.fetch.side_effect = None
        self.fetch.return_value = payload
        self.assertEqual(self.tick(DAY), 1)
        self.assertEqual(self.auth.value["issue"], "monarch-baseline-incomplete")
        self.data.value["ids"]["ins_56"] = "changed"
        self.assertEqual(self.tick(DAY + timedelta(hours=1)), 1)
        self.assertEqual(self.auth.value["issue"], "comparison-scope-changed")
        self.exchange.assert_called_once()
        self.assertNotIn(str(DAY.date()), self.data.value["checks"])

    def test_rollover_does_not_record_yesterday_or_tomorrow(self):
        self.import_day(DAY)
        def rollover(*args):
            self.at = DAY + timedelta(days=1)
            return packet(DAY)
        self.fetch.side_effect = rollover
        self.assertEqual(self.tick(DAY), 1)
        self.assertEqual(list(self.data.value["checks"]), [str(NOW.date())])

    def test_failed_setup_or_expired_grant_does_not_run(self):
        self.import_day(DAY)
        del self.auth.value["verified"]
        self.assertEqual(self.tick(DAY), 1)
        self.exchange.assert_not_called()
        self.auth.value["verified"] = w.stamp(NOW)
        self.exchange.side_effect = local.mcp.Error("reauthorization-required")
        self.assertEqual(self.tick(DAY), 1)
        self.assertNotIn("refresh", self.auth.value)
        self.assertEqual(self.tick(DAY + timedelta(hours=3)), 0)
        self.exchange.assert_called_once()

    def test_last_day_and_late_wake_finish_without_further_access(self):
        last = DAY + timedelta(days=29)
        self.import_day(last)
        original = self.auth.load()
        self.assertEqual(self.tick(last), 0)
        self.assertNotIn("refresh", self.auth.value)
        summary = self.auth.value["summary"]
        self.assertEqual(summary["observed_days"], 1)
        self.assertEqual(len(summary["missed_days"]), 29)
        self.assertEqual(summary["account_days"], {"matched": 1, "unpaired": 6})
        self.assertEqual(summary["recommendation"], "keep-monarch-and-review")
        self.auth.value = original
        self.assertEqual(self.tick(last + timedelta(days=1)), 0)
        self.assertNotIn("refresh", self.auth.value)
        self.assertEqual(self.auth.value["summary"], summary)
        self.exchange.assert_called_once()

    def test_existing_agent_no_grant_is_noop(self):
        with tempfile.TemporaryDirectory() as root:
            auth = local.Grant(Path(root))
            self.assertEqual(local.scheduled(self.data, DAY, auth), 0)
            self.assertFalse(auth.root.exists())

    def test_full_window_unpaired_rows_are_visible_but_do_not_veto_retirement(self):
        for n in range(w.DAY_COUNT):
            at = DAY + timedelta(days=n)
            self.import_day(at)
            if n == 5:
                del self.data.value["daily"][str(at.date())]["ins_12"]
            self.assertEqual(self.tick(at), 0)
        summary = self.auth.value["summary"]
        self.assertEqual(summary["recommendation"], "review-for-retirement")
        self.assertEqual(summary["partial_days"], [str((DAY + timedelta(days=5)).date())])
        self.assertEqual(summary["paired_accounts"], 1)
        self.assertEqual(summary["account_days"], {"matched": 30, "unpaired": 180})
        self.assertEqual(summary["last_day"], {"matched": 1, "unpaired": 6})
        self.assertNotIn("refresh", self.auth.value)


class RetirementTest(unittest.TestCase):
    def setUp(self):
        self.state = w.initialize(FAKE, NOW.date())
        for i, kind in (("ins_128026", "credit"), ("ins_12", "investment"), ("ins_5", "credit")):
            account = {"account_id": "key-" + i, "type": kind, "mask": "1234"}
            self.state["sources"][i] = {"accounts": [account]}
        self.state["links"] = {"key-ins_128026": "reference-a", "key-ins_12": "reference-b"}
        self.grant = deepcopy(local.settings(self.state))
        for i in range(w.DAY_COUNT):
            at = DAY + timedelta(days=i)
            self.state["checks"][str(at.date())] = [self.receipt()]
        self.last = at
        self.history = self.state["checks"][str(DAY.date())]

    @staticmethod
    def receipt(card="matched", investment="balance-only"):
        rows = {"Fidelity 1234": investment, "Citi 1234": "unpaired"}
        if card:
            rows["Capital One 1234"] = card
        return {"accounts": {name: {"result": result} for name, result in rows.items()},
                "outcomes": dict(Counter(rows.values())),
                "missing": []}

    def summary(self):
        grant = deepcopy(self.grant)
        local.finish(grant, self.state, self.last)
        return grant["summary"]

    def test_rechecks_count_once_and_balance_only_is_separate(self):
        self.history[:0] = [self.receipt("different"), self.receipt("posting-delay")]
        summary = self.summary()
        self.assertEqual(summary["recommendation"], "review-for-retirement")
        self.assertEqual(summary["account_days"], {"matched": 30, "balance-only": 30, "unpaired": 30})
        self.assertEqual(summary["ever_different_days"], 1)
        self.assertEqual(summary["ever_posting_delay_days"], 1)

    def test_day_must_cover_original_pairs_with_their_expected_comparison(self):
        for result in (None, "unpaired", "balance-only", "review-link", "posting-delay",
                       "different", "check-source", "missing-import"):
            with self.subTest(result=result):
                self.history[:] = [self.receipt(result)]
                self.assertEqual(self.summary()["recommendation"], "keep-monarch-and-review")
        self.history[:] = [self.receipt(investment="different")]
        self.assertEqual(self.summary()["recommendation"], "keep-monarch-and-review")
        self.history[:] = [self.receipt()]
        self.history[0]["missing"] = ["Citi"]
        self.assertEqual(self.summary()["recommendation"], "review-for-retirement")
        self.history[0]["missing"] = ["Fidelity"]
        self.assertEqual(self.summary()["recommendation"], "keep-monarch-and-review")

    def test_no_transaction_coverage_or_missing_original_pair_never_passes(self):
        self.state["links"]["key-ins_128026"] = "changed-reference"
        self.assertEqual(self.summary()["recommendation"], "keep-monarch-and-review")
        self.state["links"] = deepcopy(self.grant["links"])
        for history in self.state["checks"].values():
            history[:] = [self.receipt("unpaired")]
        self.assertEqual(self.summary()["recommendation"], "keep-monarch-and-review")
        del self.state["links"]["key-ins_128026"]
        self.grant = local.settings(self.state)
        self.assertEqual(self.summary()["recommendation"], "keep-monarch-and-review")


class ConsentTest(unittest.TestCase):
    def test_callback_rejects_invalid_state_host_and_replay(self):
        with local.LocalServer(("127.0.0.1", 0), local.Callback) as server:
            server.host = "127.0.0.1:" + str(server.server_port)
            server.state, server.entry, server.result = "valid", "/start", None
            server.accept_code = Mock(return_value=True)
            thread = threading.Thread(target=server.serve_forever, args=(0.02,))
            thread.start()
            try:
                def get(query, host=server.host):
                    conn = http.client.HTTPConnection(server.host, timeout=5)
                    try:
                        conn.request("GET", query, headers={"Host": host})
                        response = conn.getresponse()
                        self.assertNotIn(b"private", response.read())
                        return response.status
                    finally:
                        conn.close()
                good = "/callback?state=valid&code=private"
                self.assertEqual(get(good, "other"), 400)
                self.assertEqual(get(good + "&state=bad"), 400)
                self.assertEqual(get(good + "&iss=other"), 400)
                self.assertEqual(get(good), 303)
                self.assertEqual(get(good), 404)
                self.assertEqual(get("/result"), 200)
                server.accept_code.assert_called_once_with("private")
            finally:
                server.shutdown()
                thread.join()
