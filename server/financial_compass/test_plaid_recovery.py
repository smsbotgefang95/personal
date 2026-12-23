"""Offline recovery tests. No Keychain, live account data, HTTP or real credentials."""
from copy import deepcopy
from datetime import datetime, timedelta
import unittest
from unittest.mock import patch

from . import plaid_recovery as r, plaid_worker as w


original_request = r.request
NOW = datetime(2026, 3, 7, 10, 30, tzinfo=w.EASTERN)
SUCCESS = "2026-03-07T10:30:00Z"
FAILURE = "2026-03-07T13:00:00Z"
RECOVERED = "2026-03-07T15:30:30Z"
BANK = "ins_128026"
OTHER = "ins_56"
PRODUCTS = {
    "Fidelity": "investments", "Merrill": "investments",
    "CIT Bank": "transactions", "Bank of America": "transactions",
    "Chase": "transactions", "Citi": "transactions", "Capital One": "transactions",
}


class Memory:
    def save(self, state):
        self.record = deepcopy(state)


class RecoveryTest(unittest.TestCase):
    def setUp(self):
        self.items = {i: {"item_id": "test-" + i, "institution_id": i,
                          "access_token": "offline-token-" + i} for i in w.PROVIDERS}
        self.cfg = {"env": "production", "client_id": "0123456789abcdef01234567",
                    "environments": {"production": {"secret": "offline-secret",
                                                       "items": list(self.items.values())}}}
        self.live = {}
        for i, (name, kind) in w.PROVIDERS.items():
            self.live[i] = {
                "item": {"institution_id": i, "institution_name": name, "item_id": "test-" + i,
                         "products": [kind], "billed_products": [kind], "error": None},
                "status": {kind: {"last_successful_update": SUCCESS, "last_failed_update": None}},
            }
        self.state = w.initialize(self.cfg, NOW.date())
        self.store = Memory()
        self.state["checks"] = {"2026-03-06": [{"outcomes": {"matched": 1}}]}
        self.state["links"] = {"historical": "preserve"}
        self.state["sources"] = {i: self.snapshot(i) for i in w.PROVIDERS}
        self.store.save(self.state)
        self.checked = []
        self.sent = []
        self.client = self.mock(w, "client", self.make_client)
        self.fetch = self.mock(w.source, "fetch", self.read_after_recovery)
        self.request = self.mock(r, "request", self.submit)

    def mock(self, module, name, effect):
        p = patch.object(module, name, side_effect=effect)
        self.addCleanup(p.stop)
        return p.start()

    def status(self, i):
        return self.live[i]["status"][w.PROVIDERS[i][1]]

    def snapshot(self, i):
        data = deepcopy(self.live[i])
        kind = w.PROVIDERS[i][1]
        data.update(read_at=(NOW - timedelta(hours=1)).isoformat(),
                    accounts=[{"account_id": "example-" + i, "mask": "1111",
                               "type": "investment" if kind == "investments" else "credit",
                               "balances": {"current": 1, "iso_currency_code": "USD"}}],
                    transactions={})
        if kind == "investments":
            data["holdings"] = []
        else:
            data["cursor"] = "before-" + i
        return data

    def delay(self, i=BANK):
        self.status(i)["last_failed_update"] = FAILURE
        self.state["sources"][i] = self.snapshot(i)
        self.store.save(self.state)

    def make_client(self, cfg, item):
        i = item["institution_id"]
        def read(path, body):
            self.assertEqual((path, body), ("/item/get", {}))
            self.checked.append(i)
            return deepcopy(self.live[i])
        return read

    def read_after_recovery(self, client, previous, kind, day):
        i = previous["item"]["institution_id"]
        self.assertEqual(kind, w.PROVIDERS[i][1])
        result = self.snapshot(i)
        result["accounts"][0]["balances"]["current"] = 2
        if kind == "transactions":
            self.assertEqual(previous["cursor"], "before-" + i)
            result["cursor"] = "after-" + i
        return result

    def submit(self, cfg, item, kind):
        i = item["institution_id"]
        self.assertEqual(item["item_id"], self.state["ids"][i])
        self.assertIn(i, self.store.record.get("refreshes", {}), "reserve before submission")
        self.sent.append((w.PROVIDERS[i][0], kind))
        return {"request_id": "fake"}

    def check(self, proof=None, now=NOW):
        return r.run(self.store, self.state, self.cfg, now, proof=proof)

    def proof(self):
        check = self.check()
        self.assertFalse(self.request.called)
        self.assertEqual(datetime.fromisoformat(check["checked_at"]), NOW)
        return {"plan": "Free trial", "client_suffix": self.cfg["client_id"][-12:],
                "checked_at": check["checked_at"], "eligible": deepcopy(check["eligible"])}

    def blocked(self, proof):
        # A changed live Item may be skipped individually or fail the entire run.
        try:
            self.check(proof)
        except w.Error:
            pass
        self.request.assert_not_called()

    def test_all_seven_are_read_only_until_proven_and_use_the_right_product(self):
        for i in w.PROVIDERS:
            self.delay(i)
        proof = self.proof()
        self.assertCountEqual(self.checked, w.PROVIDERS.keys())
        self.assertEqual(proof["eligible"], dict.fromkeys(PRODUCTS, FAILURE))
        self.assertFalse(self.state.get("refreshes"))
        self.fetch.assert_not_called()
        self.check(proof)
        self.assertCountEqual(self.sent, PRODUCTS.items())
        self.assertEqual(set(self.store.record["refreshes"]), set(w.PROVIDERS))

    def test_healthy_and_superseded_failures_do_not_qualify(self):
        self.status(OTHER)["last_failed_update"] = "2026-03-07T09:00:00Z"
        self.status(BANK)["last_failed_update"] = SUCCESS
        self.assertEqual(self.proof()["eligible"], {})
        self.assertCountEqual(self.checked, w.PROVIDERS.keys())
        self.assertFalse(self.state.get("refreshes"))

    def test_new_failure_outside_the_proof_is_not_submitted(self):
        self.delay()
        proof = self.proof()
        self.assertEqual(proof["eligible"], {"Capital One": FAILURE})
        self.delay(OTHER)
        self.checked.clear()
        self.check(proof)
        self.assertEqual(self.checked, [BANK])
        self.assertEqual(self.sent, [("Capital One", "transactions")])
        self.assertNotIn(OTHER, self.store.record["refreshes"])

    def test_revalidate_live_failure_before_submission(self):
        self.delay()
        proof = self.proof()
        original = deepcopy(self.live[BANK])
        for changes in ({"last_successful_update": NOW.isoformat()},
                        {"last_failed_update": "2026-03-07T13:05:00Z"},
                        {"last_failed_update": None}):
            with self.subTest(changes=changes):
                self.live[BANK] = deepcopy(original)
                self.status(BANK).update(changes)
                self.blocked(proof)

    def test_login_required_wrong_item_institution_and_product_are_never_refreshed(self):
        self.delay()
        proof = self.proof()
        original = deepcopy(self.live[BANK])
        for changes in ({"error": {"error_code": "ITEM_LOGIN_REQUIRED"}},
                        {"error": {"error_code": "ITEM_LOCKED"}},
                        {"item_id": "test-replaced"}, {"institution_id": OTHER},
                        {"products": ["investments"], "billed_products": ["investments"]}):
            with self.subTest(changes=changes):
                self.live[BANK] = deepcopy(original)
                self.live[BANK]["item"].update(changes)
                self.blocked(proof)
        self.live[BANK] = deepcopy(original)
        self.items[BANK]["item_id"] = "test-replaced"
        self.blocked(proof)

    def test_invalid_plan_or_client_and_stale_proof_fail_closed(self):
        self.delay()
        proof = self.proof()
        for key, value in (("plan", "Pay as you go"), ("plan", None),
                           ("client_suffix", "000000000000"), ("checked_at", "not-a-date"),
                           ("checked_at", (NOW - timedelta(seconds=301)).isoformat())):
            with self.subTest(key=key, value=value), self.assertRaises(w.Error):
                self.check(dict(proof, **{key: value}))
        for key in proof:
            with self.subTest(missing=key), self.assertRaises(w.Error):
                self.check({k: v for k, v in proof.items() if k != key})
        self.cfg["client_id"] = "a" * 24
        with self.assertRaises(w.Error):
            self.check(proof)
        self.request.assert_not_called()
        self.assertFalse(self.state.get("refreshes"))

    def test_unknown_submission_result_stays_reserved_across_restart(self):
        self.delay()
        proof = self.proof()
        def timeout(*args):
            self.submit(*args)
            raise w.Error("network-or-response-error")
        self.request.side_effect = timeout
        try:
            self.check(proof)
        except w.Error:
            pass
        self.assertEqual(self.sent, [("Capital One", "transactions")])
        self.state = deepcopy(self.store.record)
        self.assertIn(BANK, self.state["refreshes"])
        self.request.reset_mock()
        self.request.side_effect = self.submit
        self.blocked(proof)
        self.assertEqual(self.sent, [("Capital One", "transactions")])

    def test_save_failure_cannot_send_a_request(self):
        self.delay()
        proof = self.proof()
        with patch.object(self.store, "save", side_effect=OSError("storage full")):
            try:
                self.check(proof)
            except (OSError, w.Error):
                pass
        self.request.assert_not_called()

    def test_recovery_requires_new_success_then_rereads_only_the_target(self):
        self.delay()
        before = deepcopy(self.state)
        proof = self.proof()
        self.check(proof)
        self.assertEqual(self.sent, [("Capital One", "transactions")])
        self.state = deepcopy(self.store.record)
        self.request.reset_mock()
        self.blocked(proof)
        self.check(now=NOW + timedelta(seconds=15))
        self.fetch.assert_not_called()
        self.assertEqual(self.state["sources"], before["sources"])
        self.status(BANK)["last_successful_update"] = RECOVERED
        later = NOW + timedelta(minutes=1)
        self.check(now=later)
        self.request.assert_not_called()
        self.fetch.assert_called_once()
        saved = self.store.record
        bank = saved["sources"][BANK]
        self.assertEqual(w.source_health(bank, later), "ok")
        self.assertEqual(bank["cursor"], "after-" + BANK)
        self.assertEqual(bank["accounts"][0]["balances"]["current"], 2)
        for i in set(w.PROVIDERS) - {BANK}:
            self.assertEqual(saved["sources"][i], before["sources"][i])
        for key in ("links", "checks", "ids", "opened", "format"):
            self.assertEqual(saved[key], before[key])
        self.assertEqual(saved["refreshes"][BANK]["result"], "recovered")
        self.assertEqual(saved["daily"], before["daily"])

    def test_one_early_read_still_honors_daily_cap(self):
        self.delay()
        self.state["attempts"][BANK] = {
            "at": (NOW - timedelta(minutes=10)).isoformat(), "day": str(NOW.date()),
            "scheduled": True, "tries": 1,
        }
        self.check(self.proof())
        later = NOW + timedelta(minutes=1)
        self.assertFalse(w.due(self.state, BANK, NOW + timedelta(seconds=59)))
        self.assertTrue(w.due(self.state, BANK, later))
        attempt = self.state["attempts"][BANK]
        attempt["tries"] = 4
        self.assertFalse(w.due(self.state, BANK, later))
        attempt.update(tries=2, at=later.isoformat())
        self.assertFalse(w.due(self.state, BANK, later + timedelta(minutes=15)))

    def test_same_day_recovery_preserves_scheduled_provenance(self):
        self.delay()
        day = str(NOW.date())
        self.state["daily"][day] = {BANK: {"scheduled": True}, OTHER: {"scheduled": False}}
        self.check(self.proof())
        self.status(BANK)["last_successful_update"] = RECOVERED
        self.check(now=NOW + timedelta(minutes=1))
        receipt = self.store.record["daily"][day]
        self.assertTrue(receipt[BANK]["scheduled"])
        self.assertTrue(receipt[BANK]["recovery"])
        self.assertEqual(receipt[BANK]["health"], "ok")
        self.assertEqual(receipt[OTHER], {"scheduled": False})

    def test_routing_never_leaks_to_regular_imports(self):
        # Exercise the real URL allowlist with no network transport.
        with patch.object(w, "_transport") as transport:
            for i, item in self.items.items():
                kind = PRODUCTS[w.PROVIDERS[i][0]]
                endpoint = "/" + kind + "/refresh"
                original_request(self.cfg, item, kind)
                transport.assert_called_with(self.cfg, item, {endpoint})
                transport.return_value.assert_called_with(endpoint, {})
                self.assertNotIn(endpoint, w.READS)
            with self.assertRaises(w.Error):
                original_request(self.cfg, self.items[BANK], "investments")

    def test_unavailable_investment_feed_does_not_block_other_banks(self):
        self.delay("ins_12")
        self.delay()
        proof = self.proof()
        def denied(cfg, item, kind):
            if kind == "investments":
                raise w.Error("PRODUCTS_NOT_SUPPORTED")
            return self.submit(cfg, item, kind)
        self.request.side_effect = denied
        result = self.check(proof)
        self.assertEqual(result["issues"], {"Fidelity": "PRODUCTS_NOT_SUPPORTED"})
        self.assertEqual(result["requested"], ["Capital One"])
        self.assertEqual(self.check()["eligible"], {})
        self.assertEqual(self.request.call_count, 2)

    def test_new_failure_cooldown_and_expired_consent(self):
        self.delay()
        self.check(self.proof())
        self.status(BANK)["last_failed_update"] = NOW.isoformat()
        self.assertEqual(self.check(now=NOW + timedelta(hours=1))["eligible"], {})
        later = NOW + timedelta(hours=5)
        self.assertIn("Capital One", self.check(now=later)["eligible"])
        self.live[BANK]["item"]["consent_expiration_time"] = NOW.isoformat()
        self.assertNotIn("Capital One", self.check(now=later)["eligible"])

    def test_accepted_request_needs_fresh_complete_import(self):
        self.delay()
        original = deepcopy(self.state["sources"])
        self.check(self.proof())
        self.status(BANK)["last_successful_update"] = RECOVERED
        self.fetch.side_effect = w.Error("accounts-changed")
        out = self.check(now=NOW + timedelta(minutes=1))
        self.assertEqual(out["issues"], {"Capital One": "accounts-changed"})
        self.assertEqual(self.store.record["sources"], original)
        self.assertEqual(self.store.record["refreshes"][BANK]["result"], "accepted")
        self.assertEqual(self.request.call_count, 1)
