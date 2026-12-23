"""Synthetic, offline tests for per-account Plaid and Monarch matching."""
from datetime import date, timedelta
import json
import unittest

from .plaid_compare import compare

TODAY = date(2026, 3, 8)
ACCOUNT = {"account_id": "test-bank", "type": "credit",
           "balances": {"current": 120.35, "iso_currency_code": "USD"}}
REF = {"id": "test-monarch", "balance": -120.35, "last_synced_at": "2026-03-08T13:00:00Z"}


def day(back):
    return (TODAY - timedelta(days=back)).isoformat()


def bank(key="test-bank-row", back=0, value=4.21, label="Example Bakery", **extra):
    return dict(transaction_id=key, date=day(back), amount=value, name=label,
                account_id="test-bank", **{"pending": False, **extra})


def ref(key="test-monarch-row", back=0, value=-4.21, label="Example Bakery", **extra):
    return dict(id=key, date=day(back), amount=value, merchant=label,
                account_id="test-monarch", **{"pending": False, **extra})


def check(p, m, **flags):
    return compare(ACCOUNT, p, dict(REF, **flags), m, TODAY)


class ComparisonTests(unittest.TestCase):
    def test_signed_amounts_and_exact_authorization(self):
        report = check([bank(authorized_date=day(3)), bank("refund", value=-1.2)],
                       [ref(back=3, is_split=True), ref("credit", value=1.2)])
        self.assertEqual(report["balance_delta_cents"], 0)
        self.assertEqual(report["posted_plaid_cents"], -301)
        self.assertEqual(report["posted_monarch_cents"], -301)
        self.assertEqual(report["matched"], 2)
        self.assertEqual(report["authorized_matches"], 1)
        for private in ("test-bank", "test-monarch", "Example Bakery", "12035"):
            self.assertNotIn(private, json.dumps(report))

    def test_signed_balance_deltas_and_unavailable_balances(self):
        self.assertEqual(check([], [], balance=-120.34)["balance_delta_cents"], -1)
        account = dict(ACCOUNT, type="depository")
        result = compare(account, [], dict(REF, balance=120.33), [], TODAY)
        self.assertEqual(result["balance_delta_cents"], 2)
        self.assertIsNone(check([], [], balance=None)["balance_delta_cents"])
        foreign = dict(ACCOUNT, balances={"current": 120.35, "iso_currency_code": "CAD"})
        self.assertIsNone(compare(foreign, [], REF, [], TODAY)["balance_delta_cents"])

    def test_pending_does_not_clear_posted(self):
        report = check([bank(pending=True)], [ref(), ref("pending", pending=True)])
        self.assertEqual(report["matched"], 0)
        self.assertEqual(report["monarch_only"], 1)
        self.assertEqual(report["pending_matched"], 1)
        self.assertEqual(report["pending_plaid"], 1)
        self.assertEqual(report["pending_monarch"], 1)
        self.assertEqual(report["posted_plaid_cents"], 0)
        self.assertEqual(report["plaid_pending_monarch_posted"], 0)
        shifting = check([bank(pending=True)], [ref()])
        self.assertEqual(shifting["plaid_pending_monarch_posted"], 1)
        self.assertEqual(shifting["monarch_only"], 1)
        self.assertEqual(shifting["matched"], 0)

    def test_differently_redacted_bank_descriptions(self):
        credit = bank(label="Test Company DES:PAY ID:00456")
        debit = ref(label="Direct deposit", cleansed_description="TEST COMPANY DES:PAY ID:*****")
        self.assertEqual(check([credit], [debit])["matched"], 1)
        self.assertEqual(check([credit], [dict(debit, amount=-6)])["matched"], 0)

    def test_ach_requires_same_originator_action_day_and_unique_amount(self):
        def deposit(p, m):
            return compare(dict(ACCOUNT, type="depository"), p, REF, m, TODAY)
        for action, value in (("PAYROLL", -4.21), ("PAYMENT", 4.21)):
            p = bank(label=f"Example Corp DES:{action} ID:XXXX CO ID:111", value=value)
            m = ref(label="Employer", value=-value,
                    cleansed_description=f"EXAMPLE CORP DES:{action} PPD ID:222")
            result = deposit([p], [m])
            self.assertEqual((result["matched"], result["ach_matches"]), (1, 1))
            self.assertEqual(result["merchant_conflicts"], 0)
            self.assertEqual(check([p], [m])["matched"], 0)
            self.assertEqual(deposit([p], [dict(m, date=day(1))])["matched"], 0)
            self.assertEqual(deposit([p, dict(p, transaction_id="dup")], [m])["matched"], 0)
            for text in (f"Other Corp DES:{action} PPD ID:123", "Example Corp DES:RENT PPD ID:123"):
                self.assertEqual(deposit([p], [dict(m, cleansed_description=text)])["matched"], 0)
            self.assertNotIn("example", json.dumps(result).lower())

    def test_credit_card_autopay_is_not_a_generic_refund(self):
        p = bank(value=-5, label="AUTOPAY 123 AUTO-PMT",
                 personal_finance_category={"detailed": "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT"})
        m = ref(value=5, label="Card issuer", cleansed_description="Credit Card Payment")
        result = check([p], [m])
        self.assertEqual((result["matched"], result["card_payment_matches"]), (1, 1))
        for other in (dict(p, name="Merchandise refund"), dict(p, personal_finance_category=None),
                      dict(p, amount=-5.01), dict(p, merchant_name="Unrelated seller")):
            self.assertEqual(check([other], [m])["matched"], 0)
        self.assertEqual(check([dict(p, amount=5)], [dict(m, amount=-5)])["matched"], 0)
        self.assertEqual(check([p], [dict(m, cleansed_description="Payment")])["matched"], 0)
        self.assertEqual(check([p], [m, dict(m, id="dup")])["matched"], 0)

    def test_posted_card_purchase_with_short_unique_merchant_date_shift(self):
        p = bank(merchant_name="Example Bakery")
        m = ref(back=2, label="EXAMPLE BAKERY")
        result = check([p], [m])
        self.assertEqual((result["matched"], result["posting_date_matches"]), (1, 1))
        self.assertEqual((result["plaid_only"], result["monarch_only"]), (0, 0))
        self.assertEqual((result["authorized_matches"], result["date_candidates"]), (0, 0))
        self.assertEqual(check([p], [m], balance=-121)["balance_delta_cents"], 65)
        for other in (dict(p, authorized_date=day(1)), dict(p, merchant_name=None),
                      dict(p, date=day(3)), dict(p, amount=4.22)):
            self.assertEqual(check([other], [m])["matched"], 0)
        for other in (ref(back=3), ref(back=2, label="Example Bakery Cafe"),
                      ref(back=2, label="Other merchant")):
            self.assertEqual(check([p], [other])["matched"], 0)
        for extra in (bank("again"), bank("hold", pending=True), bank("overlap", back=31)):
            self.assertEqual(check([p, extra], [m])["matched"], 0)
        self.assertEqual(check([p], [m, dict(m, id="dup")])["matched"], 0)
        self.assertEqual(check([dict(p, date=day(29))], [ref(back=30)])["matched"], 0)
        self.assertEqual(check([dict(p, amount=-4.21)], [dict(m, amount=4.21)])["matched"], 0)
        self.assertEqual(check([dict(p, pending=True)], [dict(m, pending=True)])["pending_matched"], 0)

    def test_pending_timing_requires_full_signed_gap_and_unique_evidence(self):
        p = bank(merchant_name="Example Bakery", pending=True)
        m = ref()
        r = check([p], [m], balance=-124.56)
        self.assertTrue(r["posting_delay"])
        self.assertEqual((r["balance_delta_cents"], r["monarch_only"], r["matched"]), (421, 1, 0))
        reverse = check([dict(p, pending=False)], [dict(m, pending=True)], balance=-116.14)
        self.assertTrue(reverse["posting_delay"])
        self.assertEqual((reverse["balance_delta_cents"], reverse["plaid_only"]), (-421, 1))
        for balance in (None, -124.55, -116.14, -120.35):
            self.assertFalse(check([p], [m], balance=balance)["posting_delay"])
        for other in (ref(back=1), ref(label="Example Bakery Cafe"), ref(label="Another")):
            self.assertFalse(check([p], [other], balance=-124.56)["posting_delay"])
        for extra in (bank("posted"), bank("duplicate", pending=True), bank("another", value=7)):
            self.assertFalse(check([p, extra], [m], balance=-124.56)["posting_delay"])
        self.assertTrue(check([p, bank("prior", back=31, value=12)], [m],
                              balance=-124.56)["posting_delay"])

    def test_no_netting_and_no_reuse(self):
        self.assertEqual(check([bank()], [ref(value=-2), ref("second", value=-2.21)])["matched"], 0)
        report = check([bank(), bank("second")], [ref()])
        self.assertEqual(report["matched"], 1)
        self.assertEqual(report["plaid_only"], 1)
        self.assertEqual(report["monarch_only"], 0)
        with self.assertRaises(ValueError):
            check([bank(), bank()], [])
        with self.assertRaises(ValueError):
            check([], [ref(), ref()])

    def test_date_shifts_require_evidence_and_remain_open(self):
        result = check([bank()], [ref(back=2, label="Example Bakery Co.")])
        self.assertEqual(result["date_candidates"], 1)
        self.assertEqual(result["matched"], 0)
        self.assertEqual(result["plaid_only"], 1)
        self.assertEqual(result["monarch_only"], 1)
        self.assertEqual(check([bank()], [ref(back=2, label="Unrelated")])["date_candidates"], 0)
        self.assertEqual(check([bank()], [ref(back=8)])["date_candidates"], 0)
        self.assertEqual(check([bank()], [ref(label="Unrelated")])["merchant_conflicts"], 1)
        ambiguous = check([bank()], [ref(back=2), ref("other", back=1)])
        self.assertEqual(ambiguous["ambiguous"], 1)
        self.assertEqual(ambiguous["date_candidates"], 0)

    def test_edge_dates_supply_counterparts_without_polluting_native_totals(self):
        p = [bank(back=29, authorized_date=day(36)), bank("old", back=30, value=-2),
             bank("outside", back=37), bank("future", back=-1)]
        m = [ref(back=36), ref("new", back=29, value=2), ref("old", back=35)]
        result = check(p, m)
        self.assertEqual(result["posted_plaid"], 1)
        self.assertEqual(result["posted_monarch"], 1)
        self.assertEqual(result["matched"], 1)
        self.assertEqual(result["edge_monarch"], 1)
        self.assertEqual(result["posted_plaid_cents"], -421)
        self.assertEqual(result["posted_monarch_cents"], 200)
        self.assertEqual(result["plaid_only"], 0)
        self.assertEqual(result["monarch_only"], 1)
        self.assertEqual(result["date_candidates"], 1)

    def test_provider_flags_and_eastern_midnight(self):
        result = check([], [], last_synced_at="2026-03-07T04:55:00Z", closed_at_provider=True,
                       needs_reconnect=True, sync_disabled=True)
        self.assertTrue(result["monarch_stale"])
        self.assertEqual(result["monarch_age_days"], 2)
        self.assertTrue(result["closed_at_provider"])
        self.assertTrue(result["needs_reconnect"])
        self.assertTrue(result["sync_disabled"])
        self.assertFalse(check([], [], last_synced_at="2026-03-07T05:05:00Z")["monarch_stale"])
        self.assertTrue(check([], [], last_synced_at=None)["monarch_stale"])

    def test_rejects_invalid_amounts_and_scope(self):
        for amount in (0.001, "not money", "NaN", None):
            with self.subTest(amount=amount), self.assertRaises(ValueError):
                check([bank(value=amount)], [])
        with self.assertRaises(ValueError):
            check([bank(iso_currency_code="EUR")], [])
        with self.assertRaises(ValueError):
            check([dict(bank(), account_id="different-account")], [])
        with self.assertRaises(ValueError):
            check([bank(pending=None)], [])
