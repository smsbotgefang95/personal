"""Synthetic Apple Wallet exports. No iCloud, live Keychain or network needed."""
from contextlib import nullcontext
from copy import deepcopy
from datetime import datetime, timedelta
import os
from pathlib import Path
import tempfile
import unittest

from . import wallet, wallet_ledger as ledger

NOW = datetime(2026, 3, 7, 6, 30, tzinfo=ledger.EASTERN)
NEXT = NOW + timedelta(days=1)
OBS = ledger.observation("12.34 50")
HEADER = "Date,Clearing Date,Inflow,Transaction ID,Outflow,Purchased By,Type"
CARD = "2026-03-01,2026-03-02,,cp,3.15,Apple\u00a0Card,Point of Sale - Booked"
CASH = "2026-03-01,2026-03-01,1.00,cr,,Apple\u00a0Cash,Deposit - Booked"
BUY = "2026-03-08,,,pending,9.75,Apple Card,Point of Sale - Pending"
CREDIT = "2026-03-08,2026-03-08,5.00,reward,,Apple Card,Refund - Booked"
SPEND = "2026-03-08,2026-03-08,,p2p,2.00,Apple Cash,Point of Sale - Booked"


def source(*rows):
    return ("\r\n".join([HEADER, *rows]) + "\r\n").encode("utf-8-sig")


def stamp(t):
    return int((t.timestamp() - 60) * 1_000_000_000)


class WalletLedgerTest(unittest.TestCase):
    def setUp(self):
        self.state = ledger.enroll(source(CARD, CASH), stamp(NOW), OBS, NOW)

    def refresh(self, *rows, when=NEXT):
        return ledger.refresh(self.state, source(*rows), stamp(when), when)

    def test_changes_only_once(self):
        self.state = self.refresh(CASH, CARD, BUY, CREDIT, SPEND)
        self.assertEqual(self.state["balances"], ledger.observation("17.09 48"))
        self.assertEqual(self.state, self.refresh(CASH, CARD, BUY, CREDIT, SPEND))
        self.assertEqual(self.refresh(SPEND, BUY, CASH, CARD, CREDIT, when=NEXT + timedelta(days=1))
                         ["balances"], self.state["balances"])

    def test_pending_correction_and_replacement(self):
        self.state = self.refresh(CARD, CASH, BUY)
        later = NEXT + timedelta(days=1)
        changed = (BUY.replace("9.75", "11.00").replace(",,,", ",2026-03-09,,")
                   .replace("Pending", "Booked"))
        self.assertEqual(self.refresh(CARD, CASH, changed, when=later)["balances"],
                         ledger.observation("23.34 50"))
        replaced = changed.replace("pending", "new-id")
        self.assertEqual(self.refresh(CARD, CASH, replaced, when=later)["balances"],
                         ledger.observation("23.34 50"))

    def test_reject_invalid_partial_and_duplicate(self):
        for rows in [(CARD,), (CASH, CARD, CARD), (CASH, CARD, BUY.replace("9.75", "0.001")),
                     (CASH, CARD, SPEND.replace("Apple Cash", "Savings")), (CASH, CARD, "bad"),
                     (CASH, CREDIT), (CASH, CARD, BUY.replace("pending", ""))]:
            with self.subTest(rows=rows), self.assertRaises(ledger.Review):
                self.refresh(*rows)
        self.assertEqual(self.state["balances"], OBS)

    def test_account_mapping_and_unsupported_changes(self):
        for invalid in (BUY.replace("Apple Card", "Wallet Card"),
                        BUY.replace("Pending", "Unknown"),
                        BUY.replace("Apple Card", "Apple Savings")):
            with self.assertRaises(ledger.Review):
                self.refresh(CARD, CASH, invalid)
        self.state = self.refresh(CARD, CASH, BUY)
        with self.assertRaisesRegex(ledger.Review, "unresolved-pending-change"):
            self.refresh(CARD, CASH, when=NEXT + timedelta(days=1))

    def test_detect_stale_and_conflicting_files(self):
        for day in (NOW, NOW - timedelta(days=1)):
            with self.assertRaises(ledger.Review):
                self.refresh(CARD, CASH, BUY, when=day)

    def test_verification_requires_current_snapshot_and_independent_evidence(self):
        for when in (NEXT, NOW):
            with self.assertRaises(ledger.Review):
                ledger.verify(self.state, when, OBS)
        self.state = self.refresh(CARD, CASH)
        self.assertEqual(ledger.verify(self.state, NEXT, OBS)["result"], "matched")
        self.assertEqual(ledger.verify(self.state, NEXT, OBS)["result"], "matched")
        self.assertEqual(len(self.state["checks"]), 1)
        drift = ledger.verify(self.state, NEXT, ledger.observation("12.35 51"))
        self.assertEqual(drift["delta_cents"], {"Apple Card": 1, "Apple Cash": -100})
        self.assertEqual(self.state["balances"], OBS)
        report = ledger.summary(self.state, NOW + timedelta(days=31), "report")
        self.assertEqual(report["days"], dict(matched=0, different=1, missing=29, pending=0))
        self.assertEqual(len(report["observations"]), 2)
        with self.assertRaises(ledger.Review):
            ledger.verify(self.state, NEXT + timedelta(hours=3), OBS)

    def test_no_financial_details_in_default_status(self):
        status = ledger.summary(self.state, NOW, "status")
        self.assertNotIn("calculated_cents", status)
        self.assertEqual(status["counts"], {"Apple Card": 1, "Apple Cash": 1})
        self.assertEqual(status["start"], "2026-03-08")
        self.assertEqual(status["end"], "2026-04-06")

    def test_thirty_daily_exports_preserve_baseline_and_count_missed_checks(self):
        for i in range(1, 31):
            when = NOW + timedelta(days=i)
            self.state = self.refresh(CARD, CASH, BUY, when=when)
            if i == 10:
                continue
            if i == 15:
                ledger.verify(self.state, when, OBS)
            ledger.verify(self.state, when, ledger.observation("22.09 50"))
        report = ledger.summary(self.state, when, "report")
        self.assertEqual(report["days"], dict(matched=29, different=0, missing=1, pending=0))
        self.assertEqual(report["days_with_any_difference"], 1)
        self.assertEqual(len(report["runs"]), 30)
        with self.assertRaises(ledger.Review):
            ledger.verify(self.state, when + timedelta(days=1), OBS)
        self.assertEqual(self.refresh(CARD, CASH, BUY, SPEND, when=when + timedelta(days=1))
                         ["balances"], ledger.observation("22.09 48"))


class MockVault:
    state = None
    locked = staticmethod(nullcontext)

    def save(self, state):
        self.state = deepcopy(state)

    def load(self):
        return deepcopy(self.state)


class WalletWorkerTest(unittest.TestCase):
    def test_verify_rejects_export_changed_since_import(self):
        store = MockVault()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp).resolve() / "wallet.csv"
            path.write_bytes(source(CARD, CASH))
            os.utime(path, ns=(stamp(NOW), stamp(NOW)))
            wallet.run(store, path, "enroll", NOW, OBS)
            os.utime(path, ns=(stamp(NEXT), stamp(NEXT)))
            with self.assertRaisesRegex(ledger.Review, "sync-before-verifying"):
                wallet.run(store, path, "verify", NEXT, OBS)
            status = wallet.run(store, path, "scheduled", NEXT)
            self.assertTrue(status["agent_read_latest"])
            self.assertEqual(wallet.run(store, path, "verify", NEXT, OBS)["result"], "matched")

    def test_bad_input_and_recovery(self):
        store = MockVault()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp).resolve() / "wallet.csv"
            path.write_bytes(source(CARD, CASH))
            os.utime(path, ns=(stamp(NOW), stamp(NOW)))
            wallet.run(store, path, "enroll", NOW, OBS)
            with self.assertRaises(ledger.Review):
                wallet.run(store, path, "enroll", NOW, OBS)
            stale = NOW + timedelta(days=2)
            with self.assertRaises(ledger.Review):
                wallet.run(store, path, "scheduled", stale)
            self.assertEqual(store.state["issue"], "waiting-for-fresh-export")
            path.write_bytes(source(CARD))
            os.utime(path, ns=(stamp(stale), stamp(stale)))
            with self.assertRaises(ledger.Review):
                wallet.run(store, path, "scheduled", stale)
            self.assertEqual(store.state["balances"], OBS)
            path.write_bytes(source(CARD, CASH, BUY))
            os.utime(path, ns=(stamp(stale), stamp(stale)))
            record = wallet.run(store, path, "scheduled", stale)
            self.assertIsNone(record["issue"])
            self.assertTrue(record["agent_checked"])
            self.assertEqual(store.state["balances"], ledger.observation("22.09 50"))
            link = path.with_suffix(".link")
            link.symlink_to(path)
            with self.assertRaises(ledger.Review):
                wallet.snapshot(link, stale)
