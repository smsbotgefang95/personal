"""Offline examples of Plaid's incremental and date-window APIs."""
from copy import deepcopy
from datetime import date
import unittest
from unittest.mock import Mock, call

from .plaid_source import MUTATION, SourceError, fetch


TODAY = date(2026, 3, 1)
ITEM = {"item_id": "test", "institution_id": "bank", "products": ["transactions"]}
ACCOUNT = {"account_id": "A", "balances": {"current": 12.34}}
ROW = {"account_id": "A", "transaction_id": "early", "date": "2026-02-01",
       "amount": 1.23, "pending": False}
INVEST = dict(ITEM, products=["investments"])
TRADE = {"investment_transaction_id": "trade", "date": "2026-01-16", "amount": -20,
         "account_id": "A", "security_id": "stock"}
STOCK = {"security_id": "stock"}
POSITIONS = {"item": INVEST, "accounts": [ACCOUNT], "securities": [STOCK],
             "holdings": [dict(STOCK, account_id="A")]}


def bank_page(**kwargs):
    return dict({"has_more": False, "added": [], "removed": [], "modified": [],
                 "transactions_update_status": "HISTORICAL_UPDATE_COMPLETE",
                 "next_cursor": "first", "accounts": []}, **kwargs)


def bank(*pages):
    return Mock(side_effect=[
        {"item": dict(ITEM, webhook="private"), "status": {"transactions": {
            "last_failed_update": "2026-02-28T12:02:00Z"}}},
        {"item": ITEM, "accounts": [ACCOUNT]}, *pages,
    ])


def investment_page(*rows, total=1):
    return {"item": INVEST, "accounts": [ACCOUNT], "securities": [STOCK],
            "investment_transactions": list(rows), "total_investment_transactions": total}


def investments(*pages):
    return Mock(side_effect=[{"item": INVEST, "status": None}, POSITIONS, *pages])


class PlaidSourceTests(unittest.TestCase):
    def test_initial_sync_is_independent_and_uses_cached_balances(self):
        provider = bank(bank_page(added=[ROW]))
        initial = fetch(provider, None, "transactions", TODAY)
        self.assertEqual(initial["transactions"], {"early": ROW})
        self.assertEqual(initial["accounts"], [ACCOUNT])
        self.assertNotIn("webhook", initial["item"])
        self.assertTrue(initial["status"]["transactions"]["last_failed_update"])
        self.assertEqual(provider.call_args_list, [call("/item/get", {}), call("/accounts/get", {}),
                                                  call("/transactions/sync", {"count": 500})])
        self.assertEqual(fetch(bank(bank_page()), initial, "transactions", TODAY), initial)

    def test_incremental_pages_restart_from_the_original_cursor(self):
        previous = fetch(bank(bank_page(added=[ROW])), None, "transactions", TODAY)
        before = deepcopy(previous)
        new = dict(ROW, transaction_id="new")
        fixed = dict(new, amount=55)
        provider = bank(
            bank_page(added=[dict(ROW, transaction_id="discard")], next_cursor="bad", has_more=True),
            SourceError(MUTATION),
            bank_page(added=[new], next_cursor="good", has_more=True),
            bank_page(modified=[fixed], removed=[{"transaction_id": "early"}], next_cursor="final"),
        )
        result = fetch(provider, previous, "transactions", TODAY)
        self.assertEqual([c.args[1]["cursor"] for c in provider.call_args_list[2:]],
                         ["first", "bad", "first", "good"])
        self.assertEqual(result["transactions"], {"new": fixed})
        self.assertEqual(result["cursor"], "final")
        self.assertEqual(previous, before)

    def test_bad_page_does_not_advance_cursor_or_lose_data(self):
        previous = fetch(bank(bank_page(added=[ROW])), None, "transactions", TODAY)
        before = deepcopy(previous)
        for bad in [bank_page(added=[dict(ROW, account_id="foreign")]),
                    bank_page(transactions_update_status="NOT_READY"),
                    bank_page(transactions_update_status="INITIAL_UPDATE_COMPLETE"),
                    bank_page(next_cursor=""), bank_page(has_more=True, next_cursor="more"),
                    bank_page(removed=None), bank_page(added=[dict(ROW, amount="NaN")])]:
            provider = bank(bank_page(removed=[ROW], next_cursor="more", has_more=True), bad)
            with self.assertRaises(SourceError):
                fetch(provider, previous, "transactions", TODAY)
            self.assertEqual(previous, before)

    def test_reject_wrong_item_active_error_or_product(self):
        for item in [dict(ITEM, error={"error_code": "ITEM_LOGIN_REQUIRED", "message": "secret"}),
                     dict(ITEM, products=[]), dict(ITEM, item_id="other")]:
            provider = Mock(side_effect=[{"item": item}, {"item": ITEM, "accounts": [ACCOUNT]}])
            with self.assertRaises(SourceError) as error:
                fetch(provider, None, "transactions", TODAY)
            self.assertNotIn("secret", str(error.exception))
        with self.assertRaises(SourceError):
            fetch(Mock(side_effect=[{"item": ITEM}, {"item": ITEM, "accounts": [ACCOUNT]}]),
                  {"item": ITEM, "accounts": [ACCOUNT, dict(ACCOUNT, account_id="B")]},
                  "transactions", TODAY)

    def test_investments_use_offsets_and_replace_the_entire_window(self):
        later = dict(TRADE, investment_transaction_id="later", date="2026-03-01")
        provider = investments(investment_page(TRADE, total=2), investment_page(later, total=2))
        result = fetch(provider, None, "investments", TODAY)
        self.assertEqual(result["transactions"], {"trade": TRADE, "later": later})
        self.assertEqual(result["securities"], [STOCK])
        self.assertEqual(result["holdings"], POSITIONS["holdings"])
        self.assertEqual(provider.call_args, call("/investments/transactions/get", {
            "start_date": "2026-01-16", "end_date": "2026-03-01",
            "options": {"count": 500, "offset": 1}}))
        tomorrow = date(2026, 3, 2)
        revised = fetch(investments(investment_page(total=0)), result, "investments", tomorrow)
        self.assertEqual(revised["transactions"], {"trade": TRADE})
        self.assertIn("later", result["transactions"])

    def test_reject_partial_investments(self):
        for bad in [investment_page(total=2), investment_page(TRADE, total=2),
                    investment_page(TRADE, total=3),
                    investment_page(dict(TRADE, investment_transaction_id="x", date="2026-01-15"),
                                    total=2)]:
            with self.assertRaises(SourceError):
                fetch(investments(investment_page(TRADE, total=2), bad), None, "investments", TODAY)
