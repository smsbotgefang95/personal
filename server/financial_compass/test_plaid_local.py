"""Synthetic launchd recovery checks. All network and persistence calls are fakes."""
from copy import deepcopy
from datetime import timedelta
import unittest
from unittest.mock import patch

from . import plaid_recovery as r, plaid_worker as w, test_plaid_recovery as fixtures

NOW = fixtures.NOW
BANK = fixtures.BANK


class LocalRecoveryTest(unittest.TestCase):
    def setUp(self):
        # Compose the existing fixtures without inheriting or rediscovering their tests.
        f = self.f = fixtures.RecoveryTest()
        self.addCleanup(f.doCleanups)
        f.setUp()
        f.cfg["team_id"] = "b" * 24
        self.observation = {"plan": "Free trial", "client_suffix": f.cfg["client_id"][-12:],
                            "checked_at": w.stamp(NOW)}

    def enable(self):
        f = self.f
        r.enable_local(f.store, f.state, f.cfg, NOW, self.observation)
        self.assertIn("local_recovery", f.store.record)
        self.assertNotIn("offline-token", repr(f.store.record["local_recovery"]))
        self.assertNotIn("offline-secret", repr(f.store.record["local_recovery"]))

    def tick(self, now=NOW):
        f = self.f
        return r.run_local(f.store, f.state, f.cfg, now)

    def test_initial_verification_is_required(self):
        f = self.f
        for change in ({"plan": "Paid"}, {"client_suffix": "f" * 12},
                       {"checked_at": w.stamp(NOW - timedelta(hours=1))}):
            with self.subTest(change=change), self.assertRaises(w.Error):
                r.enable_local(f.store, f.state, f.cfg, NOW, dict(self.observation, **change))
        self.assertNotIn("local_recovery", f.store.record)
        f.request.assert_not_called()

    def test_slots_and_missed_wake(self):
        f = self.f
        self.assertFalse(r.local_due(f.state, NOW))
        self.enable()
        self.assertTrue(r.local_due(f.state, NOW))
        report = self.tick()
        self.assertCountEqual(report["healthy"], fixtures.PRODUCTS)
        self.assertEqual(f.store.record["local_recovery"]["last_check"], report)
        self.assertIsNone(self.tick(NOW.replace(hour=12, minute=14)))
        self.assertTrue(r.local_due(f.state, NOW.replace(hour=12, minute=15)))
        self.assertIsNotNone(self.tick(NOW.replace(hour=17, minute=30)))
        self.assertFalse(r.local_due(f.state, NOW.replace(hour=18, minute=14)))
        self.assertTrue(r.local_due(f.state, NOW.replace(hour=18, minute=15)))
        f.request.assert_not_called()

    def test_all_products_once_without_a_new_dashboard_observation(self):
        f = self.f
        self.enable()
        self.tick()
        for i in w.PROVIDERS:
            f.delay(i)
        original = deepcopy(f.state)
        with patch.object(r, "run", wraps=r.run) as run:
            self.tick(NOW.replace(hour=12, minute=15))
            self.assertTrue(run.call_args.kwargs["local"])
            self.assertIsNone(run.call_args.kwargs.get("proof"))
        self.assertCountEqual(f.sent, fixtures.PRODUCTS.items())
        f.state = deepcopy(f.store.record)
        self.tick(NOW.replace(hour=18, minute=15))
        self.assertEqual(f.request.call_count, 7)
        for field in ("ids", "sources", "attempts", "daily", "links", "checks", "opened"):
            self.assertEqual(f.store.record[field], original[field])

    def test_overnight_confirmation_before_daily_import(self):
        f = self.f
        self.enable()
        f.delay()
        midnight = (NOW + timedelta(days=1)).replace(hour=0, minute=15)
        self.tick(midnight)
        self.assertFalse(r.local_due(f.state, midnight + timedelta(seconds=59)))
        self.assertTrue(r.local_due(f.state, midnight + timedelta(minutes=15)))
        f.status(BANK)["last_successful_update"] = w.stamp(midnight + timedelta(minutes=1))
        self.tick(midnight + timedelta(minutes=15))
        self.assertEqual(f.store.record["refreshes"][BANK]["result"], "recovered")
        self.assertEqual(f.store.record["daily"], {})
        f.fetch.assert_called_once()
        f.request.assert_called_once()

    def test_scope_changes_suspend_refresh(self):
        f = self.f
        self.enable()
        f.delay()
        for field in ("team_id", "client_id", "item_id"):
            cfg = deepcopy(f.cfg)
            if field == "item_id":
                for item in cfg["environments"]["production"]["items"]:
                    if item["institution_id"] == BANK:
                        item[field] = "changed"
            else:
                cfg[field] = "c" * 12 + cfg[field][-12:]
            with self.subTest(field=field):
                try:
                    r.run_local(f.store, deepcopy(f.state), cfg, NOW)
                except w.Error:
                    pass
                f.request.assert_not_called()

    def test_disabled_binding_cannot_be_bypassed(self):
        f = self.f
        self.enable()
        f.delay()
        r.disable_local(f.store, f.state)
        f.state = deepcopy(f.store.record)
        self.assertFalse(r.local_due(f.state, NOW))
        try:
            r.run(f.store, f.state, f.cfg, NOW, local=True)
        except w.Error:
            pass
        f.request.assert_not_called()

    def test_launchd_early_return_and_check_without_a_daily_import(self):
        f = self.f
        midnight = NOW.replace(hour=0, minute=15)
        with patch.object(w, "read_config", return_value=f.cfg) as config, \
                patch.object(w, "import_data") as importer:
            self.assertEqual(w.scheduled_run(f.store, f.state, midnight), 0)
            config.assert_not_called()
            self.enable()
            f.delay()
            next_day = midnight + timedelta(days=1)
            self.assertEqual(w.scheduled_run(f.store, f.state, next_day), 0)
            self.assertEqual(f.sent, [("Capital One", "transactions")])
            self.assertEqual(w.scheduled_run(f.store, f.state, next_day + timedelta(seconds=10)), 0)
            config.assert_called_once()
            importer.assert_not_called()
            self.assertEqual(f.state["daily"], {})

    def test_ordinary_import_can_discover_a_failure_between_slots(self):
        f = self.f
        self.enable()
        self.tick()
        def import_failed_source(store, state, config, now, scheduled):
            self.assertTrue(scheduled)
            f.delay()
            state["sources"][BANK]["read_at"] = w.stamp(now)
        with patch.object(w, "read_config", return_value=f.cfg), \
                patch.object(w, "import_data", side_effect=import_failed_source):
            w.scheduled_run(f.store, f.state, NOW + timedelta(minutes=15))
        self.assertEqual(f.sent, [("Capital One", "transactions")])

    def test_continuing_outage_does_not_loop_on_new_failure_timestamps(self):
        f = self.f
        self.enable()
        f.delay()
        self.tick()
        f.status(BANK)["last_failed_update"] = w.stamp(NOW + timedelta(minutes=1))
        self.tick(NOW + timedelta(hours=6))
        self.assertEqual(f.request.call_count, 1)
        f.status(BANK)["last_successful_update"] = w.stamp(NOW + timedelta(hours=7))
        f.status(BANK)["last_failed_update"] = w.stamp(NOW + timedelta(hours=8))
        self.tick(NOW + timedelta(hours=12))
        self.assertEqual(f.request.call_count, 2)

    def test_status_and_disable_do_not_expose_or_need_credentials(self):
        f = self.f
        self.enable()
        self.tick()
        self.assertTrue(r.local_status(f.state)["enabled"])
        for private in ("offline-token", f.cfg["team_id"], f.cfg["client_id"], f.items[BANK]["item_id"]):
            self.assertNotIn(private, repr(r.local_status(f.state)))
        with patch.object(w, "read_config", side_effect=AssertionError):
            r.disable_local(f.store, f.state)
            self.assertFalse(r.local_status(f.store.record)["enabled"])
