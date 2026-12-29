"""Synthetic ledgers. No Keychain, files or provider calls."""
from copy import deepcopy
from datetime import datetime, timedelta
import json
import unittest
from unittest.mock import call, patch

from . import viewer


NOW = datetime(2026, 3, 3, 6, 30, tzinfo=viewer.EASTERN)
BANK = "ins_128026"


class ViewerTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.object(viewer.monarch_history.History, "load", return_value=None))
        store = self.enterContext(patch.object(viewer.reviews, "ReviewStore"))
        store.return_value.load.return_value = {
            "format": "transaction-reviews-v1", "entries": {},
            "catalog": {"categories": [{"id": "food", "name": "Food", "group": "Expenses",
                                        "disabled": False}], "tags": []}}
        self.account = {"account_id": "private-account", "name": "Card", "mask": "3210",
                        "official_name": "Example Business Card", "type": "credit",
                        "balances": {"current": 51.23, "iso_currency_code": "USD"}}
        self.row = {"account_id": "private-account", "name": "Coffee 123456789",
                    "date": "2026-03-01", "authorized_date": "2026-02-28", "amount": 3.14,
                    "iso_currency_code": "USD", "pending": True,
                    "personal_finance_category": {"primary": "FOOD_AND_DRINK"}}
        self.status = {"last_successful_update": "2026-03-03T06:00:00Z"}
        self.data = {"accounts": [self.account], "transactions": {"private-row": self.row},
                     "cursor": "private-cursor", "status": {"transactions": self.status}}
        self.bank = {"ids": {BANK: "private-item"}, "sources": {BANK: self.data}, "attempts": {}}
        self.wallet = {"balances": {"Apple Cash": 2345, "Apple Card": -15432},
                       "source_ns": int(NOW.timestamp()) * 10**9,
                       "rows": {"private-receipt": {"account": "Apple Cash", "day": "2026-03-02",
                                                    "value": 300, "booked": False}}}

    def read(self, now=NOW):
        original = deepcopy((self.bank, self.wallet))
        with patch.object(viewer.storage, "PlaidStore") as bank, patch.object(viewer.storage, "WalletStore") as wallet:
            bank.return_value.load.return_value = self.bank
            wallet.return_value.load.return_value = self.wallet
            result = viewer.snapshot(now)
            for store in (bank, wallet):
                self.assertEqual(store.return_value.method_calls, [call.load()])
        self.assertEqual((self.bank, self.wallet), original)
        self.assertNotIn("private-", json.dumps(result))
        return result

    def test_provider_delay_signs_and_minimal_fields(self):
        self.status["last_failed_update"] = "2026-03-03T06:30:00Z"
        result = self.read()
        self.assertEqual(result["issues"], [])
        self.assertEqual(result["today"], "2026-03-03")
        bank, card, cash = result["accounts"]
        self.assertEqual(bank["institution"], "Capital One")
        self.assertTrue(bank["business"])
        self.assertEqual(bank["warning"], "Bank update delayed")
        self.assertEqual(bank["updatedAt"], "2026-03-03T01:00:00-05:00")
        self.assertEqual(bank["id"], self.read()["accounts"][0]["id"])
        self.assertEqual([bank["balance"], card["balance"], cash["balance"]], [-5123, -15432, 2345])
        self.assertTrue(cash["calculated"] and card["calculated"])
        apple, charge = result["transactions"]
        self.assertTrue(result["reviewsAvailable"])
        self.assertNotEqual(apple["id"], charge["id"])
        self.assertEqual(charge.pop("id"), self.read()["transactions"][1]["id"])
        self.assertTrue(charge.pop("revision"))
        self.assertIsNone(charge.pop("review"))
        self.assertFalse(charge.pop("reviewChanged"))
        self.assertEqual(apple["accountId"], cash["id"])
        self.assertEqual((apple["amount"], apple["pending"], apple["detail"]), (300, True, "Merchant unavailable"))
        self.assertEqual(charge, {"accountId": bank["id"], "name": "Coffee ••••",
                                  "date": "2026-03-01", "authorizedDate": "2026-02-28",
                                  "amount": -314, "pending": True, "detail": "Food and drink"})

    def test_same_native_key_is_scoped_to_account_and_source(self):
        self.data["transactions"] = {"private-receipt": self.row}
        apple, bank = self.read()["transactions"]
        self.assertNotEqual(apple["id"], bank["id"])
        self.row.update(amount=5.48, pending=False)
        posted = self.read()["transactions"][1]
        self.assertEqual(posted["id"], bank["id"])
        self.assertNotEqual(posted["revision"], bank["revision"])
        self.account["account_id"] = self.row["account_id"] = "private-other"
        self.assertNotEqual(self.read()["transactions"][1]["id"], bank["id"])

    def test_business_labels_are_explicit_and_independent_of_account_type(self):
        self.account.update(type="investment", name="Example, LLC", official_name=None)
        self.assertTrue(self.read()["accounts"][0]["business"])
        self.account["name"] = "Individual"
        self.assertFalse(self.read()["accounts"][0]["business"])

    def test_merrill_business_product_is_scoped_to_its_institution(self):
        self.account.update(type="investment", name="BIA-Edge", official_name=None)
        self.assertFalse(self.read()["accounts"][0]["business"])
        self.bank = {"sources": {"ins_115610": self.data}}
        self.assertTrue(self.read()["accounts"][0]["business"])
        self.account["name"] = "Individual"
        self.assertFalse(self.read()["accounts"][0]["business"])

    def test_inactive_requires_a_known_zero_and_no_position_or_saved_activity(self):
        self.account.update(type="credit", name="Personal", official_name=None)
        self.account["balances"]["current"] = 0
        self.data["transactions"] = {}
        self.assertFalse(self.read()["accounts"][0]["inactive"])
        self.account["type"] = "investment"
        self.assertFalse(self.read()["accounts"][0]["inactive"])
        self.data.update(holdings=[], status={"investments": self.status})
        self.assertTrue(self.read()["accounts"][0]["inactive"])
        self.assertFalse(self.read(NOW + timedelta(days=3))["accounts"][0]["inactive"])
        self.data["holdings"] = [{"account_id": self.account["account_id"]}]
        self.assertFalse(self.read()["accounts"][0]["inactive"])
        self.data["holdings"] = []
        self.data["transactions"] = {"row": self.row}
        self.assertFalse(self.read()["accounts"][0]["inactive"])
        self.data["transactions"] = {}
        for balance in (None, 0.01, 100):
            self.account["balances"]["current"] = balance
            self.assertFalse(self.read()["accounts"][0]["inactive"])
        self.account.update(name="Example LLC")
        self.account["balances"]["current"] = 0
        self.assertFalse(self.read()["accounts"][0]["inactive"])
        self.assertTrue(self.read()["accounts"][0]["business"])

    def test_investment_cash_movement(self):
        self.account.update(type="investment", name="Portfolio", official_name=None)
        self.data.update(holdings=[], status={"investments": self.status})
        self.row.update(amount=-3.46, subtype="sell", pending=False)
        self.bank = {"sources": {"ins_12": self.data}}
        result = self.read()
        account, sale = result["accounts"][0], result["transactions"][-1]
        self.assertEqual((account["kind"], account["balance"], account["warning"]), ("investment", 5123, ""))
        self.assertEqual((sale["amount"], sale["detail"]), (346, "Sell"))

    def test_unknown_currency_never_shown_as_usd(self):
        self.account["balances"]["iso_currency_code"] = "CAD"
        self.row["iso_currency_code"] = "CAD"
        result = self.read()
        self.assertIsNone(result["accounts"][0]["balance"])
        self.assertEqual(len(result["transactions"]), 1)
        self.assertEqual(len(result["issues"]), 1)

    def test_missing_connection_stale_and_failed_imports(self):
        self.bank["ids"]["ins_56"] = "private-item2"
        result = self.read(NOW + timedelta(days=3))
        self.assertEqual(result["issues"], ["Chase data is unavailable."])
        self.assertTrue(all(a["warning"] for a in result["accounts"]))
        self.bank["attempts"][BANK] = {"error": "private-error"}
        self.assertEqual(self.read()["accounts"][0]["warning"], "Latest import failed")

    def test_unavailable_store_preserves_other_accounts(self):
        with patch.object(viewer.storage, "PlaidStore") as bank, patch.object(viewer.storage, "WalletStore") as wallet:
            bank.return_value.load.side_effect = viewer.storage.StorageError("private-message")
            wallet.return_value.load.return_value = self.wallet
            result = viewer.snapshot(NOW)
        self.assertEqual(result["issues"], ["Bank data is unavailable."])
        self.assertEqual(len(result["accounts"]), 2)
        self.wallet = None
        result = self.read()
        self.assertEqual(result["issues"], ["Apple Wallet data is unavailable."])
        self.assertEqual(len(result["accounts"]), 1)
