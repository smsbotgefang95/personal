"""Offline end-to-end worker tests. All balances, transactions and identities are synthetic."""
from copy import deepcopy
from datetime import datetime, timedelta
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from . import plaid_worker as w

NOW = datetime(2026, 3, 7, 6, 15, tzinfo=w.EASTERN)
BANK = "ins_128026"
FAKE = {"env": "production", "environments": {"production": {
    "items": [{"item_id": "test-" + i, "institution_id": i} for i in w.PROVIDERS]}}}


class Memory:
    def save(self, state):
        self.record = deepcopy(state)


def mock_fetch(item, previous, kind, day):
    i = item["institution_id"]
    return {"item": item, "accounts": [{"account_id": "key-" + i, "mask": "1234",
                                        "type": "credit", "subtype": "credit card",
                                        "balances": {"current": 5}}],
            "status": {kind: {"last_successful_update": str(day) + "T10:00:00Z"}},
            "transactions": {"x": {"account_id": "key-" + i, "transaction_id": "x",
                                    "date": str(day), "pending": False, "amount": 5,
                                    "merchant_name": "Example shop"}}}


def packet(now=NOW):
    return {"start": str(now.date() - timedelta(days=36)), "end": str(now.date()), "total": 1,
            "accounts": [{"id": "mon", "institution": "Capital One", "mask": "1234",
                          "type": "Credit Card", "balance": -5, "last_synced_at": now.isoformat()}],
            "transactions": [{"account_id": "mon", "id": "tx", "date": str(now.date()),
                              "pending": False, "amount": -5, "merchant": "Example shop",
                              "is_split": True, "parts": [-3.75, -1.25]}]}


class WorkerTest(unittest.TestCase):
    def setUp(self):
        self.state = w.initialize(FAKE, NOW.date())
        self.store = Memory()

    def run_day(self, now, cfg=FAKE, fetch=mock_fetch):
        with patch.object(w.source, "fetch", side_effect=fetch) as read:
            w.import_data(self.store, self.state, cfg, now, True, lambda c, item: item)
        return read.call_count

    def test_daily_catchup_and_enrollment_scope(self):
        self.assertEqual(self.run_day(NOW - timedelta(minutes=1)), 0)
        self.assertEqual(self.run_day(NOW), 7)
        self.assertEqual(self.run_day(NOW + timedelta(hours=1)), 0)
        self.assertEqual(self.run_day(NOW + timedelta(days=1, hours=3)), 7)
        self.assertEqual(len(self.store.record["daily"]), 2)
        cfg = deepcopy(FAKE)
        cfg["environments"]["production"]["items"][-1]["item_id"] = "replaced"
        self.assertEqual(self.run_day(NOW + timedelta(days=2), cfg), 6)
        self.assertEqual(self.state["attempts"][BANK]["error"], "configured-item-changed")
        cfg["environments"]["production"]["items"].pop()
        with self.assertRaises(w.Error):
            w.initialize(cfg, NOW.date())

    def test_one_bad_item_does_not_erase_or_block_the_others(self):
        self.run_day(NOW)
        before = deepcopy(self.store.record["sources"][BANK])
        def partial(item, *args):
            if item["institution_id"] == BANK:
                raise w.Error("ITEM_LOGIN_REQUIRED")
            return mock_fetch(item, *args)
        t = NOW + timedelta(days=1)
        self.assertEqual(self.run_day(t, fetch=partial), 7)
        self.assertEqual(self.store.record["sources"][BANK], before)
        self.assertEqual(sum(v["today"] for v in w.status(self.state, t).values()), 6)
        self.assertEqual(self.run_day(t + timedelta(minutes=45)), 0)
        self.assertEqual(self.run_day(t + timedelta(hours=1)), 1)
        self.assertTrue(w.fresh(self.state, BANK, t))

    def test_delayed_is_distinct_from_successful_read(self):
        self.run_day(NOW)
        data = self.state["sources"][BANK]
        data["status"]["transactions"]["last_failed_update"] = str(NOW.date()) + "T10:01:00Z"
        self.assertEqual(w.source_health(data, NOW), "failed-after-success")
        self.assertTrue(w.fresh(self.state, BANK, NOW))
        self.assertEqual(w.reconcile(self.state, packet(), NOW)["accounts"]["Capital One 1234"]
                         ["result"], "check-source")
        self.assertEqual(self.run_day(NOW + timedelta(hours=4)), 1)
        self.assertEqual(w.source_health(self.state["sources"][BANK], NOW), "ok")

    def test_posting_delay_is_open_and_recheck_keeps_timing_history(self):
        at = NOW + timedelta(days=1)
        self.run_day(at)
        tx = self.state["sources"][BANK]["transactions"]["x"]
        tx["pending"] = True
        payload = packet(at)
        account = payload["accounts"][0]
        def outcome():
            return w.reconcile(self.state, payload, at)["accounts"]["Capital One 1234"]["result"]
        account["balance"] = -10
        self.assertEqual(outcome(), "posting-delay")
        account["closed_at_provider"] = True
        self.assertEqual(outcome(), "different")
        account["closed_at_provider"] = False
        account["balance"] = -10.01
        self.assertEqual(outcome(), "different")
        account["balance"] = -5
        tx["pending"] = False
        self.assertEqual(outcome(), "matched")
        counts = w.calendar(self.state, at)["by_account"]["Capital One 1234"]
        self.assertEqual(counts["ever_posting_delay_days"], 1)
        self.assertEqual(counts["ever_different_days"], 1)
        self.assertEqual(counts["matched"], 1)

    def test_parent_only_and_history(self):
        self.run_day(NOW)
        report = w.reconcile(self.state, packet(), NOW)
        self.assertEqual(report["outcomes"], {"matched": 1, "unpaired": 6})
        self.assertEqual(report["accounts"]["Capital One 1234"]["splits"], 1)
        w.reconcile(self.state, packet(), NOW)
        self.assertEqual(len(self.state["checks"][str(NOW.date())]), 1)
        for field in ("total", "parts", "date"):
            bad = packet()
            if field == "total":
                bad["total"] += 1
            else:
                bad["transactions"][0][field] = [] if field == "parts" else "2001-01-01"
            with self.assertRaises(w.Error):
                w.reconcile(self.state, bad, NOW)
        other = packet()
        other["accounts"][0]["id"] = other["transactions"][0]["account_id"] = "new"
        result = w.reconcile(self.state, other, NOW)
        self.assertEqual(result["accounts"]["Capital One 1234"]["result"], "review-link")

    def test_thirty_day_calendar_and_continuing_imports(self):
        for i in range(32):
            t = NOW + timedelta(days=i)
            self.assertEqual(self.run_day(t), 7)
            if i == 31:
                with self.assertRaises(w.Error):
                    w.reconcile(self.state, packet(t), t)
            elif i != 4:
                if i == 10:
                    changed = packet(t)
                    changed["accounts"][0]["balance"] = -6
                    w.reconcile(self.state, changed, t)
                w.reconcile(self.state, packet(t), t)
        report = w.calendar(self.state, t)
        self.assertEqual(len(report["days"]), 30)
        self.assertEqual(list(report["days"].values()).count("missing"), 1)
        self.assertEqual(report["by_account"]["Capital One 1234"]["matched"], 29)
        self.assertEqual(report["by_account"]["Capital One 1234"]["ever_different_days"], 1)

    def test_config_and_endpoint_guardrails(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder).resolve() / "test.json"
            path.write_text('{"env":"sandbox"}')
            os.chmod(path, 0o600)
            with self.assertRaisesRegex(w.Error, "unexpected-environment"):
                w.read_config(path)
            os.chmod(path, 0o644)
            with self.assertRaisesRegex(w.Error, "expected-private-config"):
                w.read_config(path)
        cfg = {"client_id": "fake", "environments": {"production": {"secret": "fake"}}}
        call = w.client(cfg, {"access_token": "fake"})
        for path in ("/transactions/refresh", "/accounts/balance/get", "/item/remove"):
            with self.assertRaisesRegex(w.Error, "unsupported-call"):
                call(path, {})
