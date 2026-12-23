"""Offline tests of local Monarch MCP reads. All responses are synthetic."""
import json
import unittest
from unittest.mock import patch

from . import monarch_reference as ref


SCOPE = {"start": "2026-01-01", "end": "2026-02-06",
         "targets": [["Citi", "1234"]], "aliases": {"Costco Credit Card": "Citi"}}
ACCOUNT = {"id": "one", "name": "Card (...1234)", "type": "Other",
           "institution": "Costco Credit Card", "is_manual": False,
           "needs_reconnect": False, "closed_at_provider": False, "sync_disabled": False,
           "balance": -5, "last_synced_at": "2026-02-06T10:00:00Z", "notes": "private"}
PARENT = {"id": "txn", "account_id": "one", "date": SCOPE["start"], "pending": False,
          "is_split": True, "amount": -5, "splits": [{"amount": -2.75}, {"amount": -2.25}],
          "merchant": "Store", "notes": "private"}
SECOND = {"id": "two", "account_id": "one", "date": SCOPE["end"], "pending": True,
          "amount": 4, "is_split": False, "splits": None}


class ReferenceTest(unittest.TestCase):
    def read(self, accounts=None, pages=None):
        if accounts is None:
            accounts = {"accounts": [ACCOUNT]}
        if pages is None:
            pages = [{"transactions": [], "transaction_count": 0, "next_offset": None}]
        replies = iter(pages)
        self.calls = []

        def call(name, args):
            self.calls.append((name, args))
            if name == "get_accounts":
                self.assertEqual(args, {})
                return accounts
            self.assertEqual(name, "get_transactions")
            return next(replies)

        return ref.fetch(call, SCOPE)

    def test_scoped_pages_parents_and_minimal_fields(self):
        rows = [ACCOUNT, dict(ACCOUNT, id="manual", is_manual=True),
                dict(ACCOUNT, id="bank", institution="Other Bank"),
                dict(ACCOUNT, id="other", name="Card (...0000)")]
        for total in (2, 3):
            result = self.read({"accounts": rows}, [
                {"transaction_count": total, "transactions": [PARENT],
                 "next_offset": 1, "truncated": True},
                {"transaction_count": total, "transactions": [SECOND], "next_offset": None},
            ])
            self.assertEqual(len(result["accounts"]), 1)
            self.assertEqual(result["accounts"][0]["mask"], "1234")
            self.assertNotIn("private", json.dumps(result))
            self.assertEqual(result["total"], 2)
            self.assertEqual(result["transactions"][0]["parts"], [-2.75, -2.25])
            self.assertTrue(result["transactions"][1]["pending"])
            self.assertEqual([a["offset"] for _, a in self.calls[1:]], [0, 1])
            for _, args in self.calls[1:]:
                self.assertEqual(json.loads(args["filters"]), {
                    "transaction_type": "All", "accounts": [ACCOUNT["name"]]})
                self.assertEqual(args["start_date"], SCOPE["start"])
                self.assertEqual(args["end_date"], SCOPE["end"])
                self.assertTrue(args["include_details"])

    def test_empty_period_and_unavailable_balance(self):
        reply = self.read({"accounts": [dict(ACCOUNT, balance=None, needs_reconnect=True)]})
        self.assertEqual(reply["total"], 0)
        self.assertIsNone(reply["accounts"][0]["balance"])
        self.assertTrue(reply["accounts"][0]["needs_reconnect"])

    def test_invalid_or_ambiguous_account_list_stops_before_transaction_query(self):
        for response in ({}, {"accounts": []}, {"accounts": [ACCOUNT, ACCOUNT]},
                         {"accounts": [dict(ACCOUNT, is_manual=True)]},
                         {"accounts": [dict(ACCOUNT, sync_disabled=None)]},
                         {"accounts": [dict(ACCOUNT, id="")]},
                         {"accounts": [ACCOUNT], "truncated": True}):
            with self.subTest(response=response), self.assertRaises(ref.Error):
                self.read(response)
            self.assertEqual(len(self.calls), 1)

    def test_reject_bad_transactions_without_disclosing_data(self):
        for change in ({"account_id": "other"}, {"pending": None}, {"id": ""},
                       {"date": "2026-02-07"}, {"date": "2026-02-30"},
                       {"amount": -5.004}, {"amount": float("nan")}, {"iso_currency_code": "GBP"},
                       {"is_split": False}, {"splits": []}, {"splits": [{"amount": -4}]}):
            with self.subTest(change=change), self.assertRaises(ref.Error) as problem:
                self.read(pages=[{"transaction_count": 1, "transactions": [dict(PARENT, **change)]}])
            self.assertNotIn("private", str(problem.exception))

    def test_page_integrity(self):
        first = {"transaction_count": 2, "transactions": [PARENT], "next_offset": 1}
        last = {"transaction_count": 2, "transactions": [SECOND], "next_offset": None}
        for pages in ([dict(first, next_offset=0)], [dict(first, next_offset=2)],
                      [first, dict(last, truncated=True)], [first, dict(last, transaction_count=3)],
                      [first, dict(last, transactions=[PARENT])], [last],
                      [{"transactions": [], "transaction_count": False}]):
            with self.subTest(pages=pages), self.assertRaises(ref.Error):
                self.read(pages=pages)
        with patch.object(ref, "MAX_PAGES", 1), self.assertRaisesRegex(ref.Error, "too-many"):
            self.read(pages=[first, last])
