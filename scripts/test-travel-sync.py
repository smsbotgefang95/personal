#!/usr/bin/env python3
"""Exercise the real travel handler against a temporary private store."""
import base64
import concurrent.futures
import contextlib
import hmac
import http.client
import importlib.util
import io
import json
import os
import tempfile
import threading
import unittest
from copy import deepcopy
from datetime import datetime
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("personal_api", ROOT / "server/vocabulary_api.py")
API = importlib.util.module_from_spec(SPEC)
ADMIN = "testing-only-unique-site-admin-key"
NOTES = "/api/traveling/notes"
with patch.dict(os.environ, {"VOCAB_ADMIN_KEY": ADMIN}, clear=True):
    SPEC.loader.exec_module(API)


class TravelSync(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = API.ThreadingHTTPServer(("127.0.0.1", 0), API.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "private/travel.json"
        API.TRAVEL_DATA_PATH = self.path
        self.trip = json.loads((ROOT / "ios/Traveling/Resources/italy-2027.json").read_text())
        self.trip["lodgingNote"] = "Check in at 3 pm"
        self.trip["days"][0].update(note="Evening flight", subheading="Airport")
        self.trip["days"][0]["visits"][0]["placeNote"] = "航站楼"

    def request(self, method, key=None, body=None, path="/api/traveling", *, expected_access=None, **headers):
        connection = http.client.HTTPConnection(*self.server.server_address, timeout=5)
        if key is not None:
            headers["Authorization"] = "Bearer " + key
        if isinstance(body, dict):
            body = json.dumps(body, ensure_ascii=False).encode()
        headers.setdefault("Content-Type", "application/json")
        try:
            connection.request(method, path, body, headers)
            response = connection.getresponse()
            raw = response.read()
            self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            if expected_access or method != "GET" or response.status != 200:
                self.assertEqual(response.getheader("X-Travel-Access"), expected_access)
            self.assertNotIn(ADMIN.encode(), raw)
            return response.status, json.loads(raw)
        finally:
            connection.close()

    def publish(self, key=ADMIN, revision=None, trip=None):
        return self.request("POST", key, {"baseRevision": revision, "trip": trip or self.trip})

    def sync(self, key, revision, base, plan, **extra):
        return self.request("POST", key, dict(baseRevision=revision, baseTrip=base, trip=plan, **extra))

    def note(self, key, text, base="", date="2027-04-12"):
        return self.request("POST", key, dict(date=date, base=base, text=text), NOTES)

    def test_owner_and_private_access(self):
        def expected(role):
            label = ("personal/traveling/italy-2027/v1/" + role).encode()
            return base64.urlsafe_b64encode(hmac.digest(ADMIN.encode(), label, "sha256")).decode().rstrip("=")

        read, write, edit = API.travel_keys()
        self.assertEqual((read, write, edit), tuple(expected(role) for role in ("read", "write", "edit")))
        owner = expected("owner")
        for key in (write, owner):
            self.assertEqual(self.request("GET", key, path=NOTES)[0], 404)
            self.assertEqual(self.note(key, "Not published")[0], 404)
        self.assertEqual(self.sync(owner, None, None, self.trip)[0], 403)
        self.assertFalse(self.path.parent.exists())
        _, first = self.sync(ADMIN, None, None, self.trip)
        self.assertNotIn(owner, json.dumps(first))
        with patch.object(API, "TRAVEL_ADMIN_KEY", ""):
            self.assertEqual(self.request("GET", write, path=NOTES)[0], 503)
        for key in (None, ADMIN, read, edit, "invalid"):
            self.assertEqual(self.request("GET", key, path=NOTES)[0], 401)
            self.assertEqual(self.note(key, "Do not store")[0], 401)
        self.assertEqual(self.request("OPTIONS", path=NOTES)[0], 405)
        self.assertEqual(self.request("GET", write, path=NOTES), (200, {"ownerKey": owner, "notes": {}}))
        self.assertEqual(self.request("GET", owner, path=NOTES), (200, {"notes": {}}))
        self.assertEqual(self.publish(owner, first["revision"])[0], 403)
        self.assertEqual(self.sync(edit, first["revision"], self.trip, dict(self.trip, lodgingNote=owner))[0], 400)
        changed = dict(self.trip, lodgingNote="Early arrival")
        status, result = self.request("POST", owner, {
            "baseRevision": first["revision"], "baseTrip": self.trip, "trip": changed
        }, expected_access="owner")
        self.assertEqual(status, 200)
        self.assertEqual(set(result), {"trip", "revision", "updatedAt"})
        self.assertEqual(result["trip"], changed)
        self.assertEqual(self.request("GET", owner, expected_access="owner"), (200, result))
        self.assertEqual(self.request("GET", read), (200, result))

    def test_private_notes_separate_atomic_and_idempotent(self):
        _, first = self.publish()
        write = first["writeKey"]
        owner = self.request("GET", write, path=NOTES)[1]["ownerKey"]
        shared = self.path.read_bytes()
        text = "Private text\n寄存行李"
        day, other = "2027-04-12", "2027-04-23"
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(self.request("GET", path=NOTES + "?code=" + owner)[0], 400)
            self.assertEqual(self.note(owner, text), (200, {"notes": {day: text}}))
            self.assertEqual(self.note(owner, text), (200, {"notes": {day: text}}))
            self.assertEqual(self.note(write, "different"), (409, {"notes": {day: text}}))
            self.assertEqual(self.note(write, "Return", date=other), (200, {"notes": {day: text, other: "Return"}}))
        self.assertEqual(output.getvalue(), "")
        private = self.path.with_name("travel-notes.json")
        self.assertEqual(private.stat().st_mode & 0o777, 0o600)
        self.assertEqual(json.loads(private.read_bytes()), {day: text, other: "Return"})
        self.assertEqual(self.path.read_bytes(), shared)
        for key in API.travel_keys():
            self.assertEqual(self.request("GET", key), (200, json.loads(shared)))
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda item: self.note(item[0], item[1], text),
                                     ((owner, "Phone"), (write, "Web"))))
        self.assertEqual(sorted(status for status, _ in outcomes), [200, 409])
        self.assertEqual(outcomes[0][1], outcomes[1][1])
        winner = outcomes[0][1]["notes"][day]
        self.assertIn(winner, ("Phone", "Web"))
        self.assertEqual(self.note(owner, "", text), (409, outcomes[0][1]))
        for _ in range(2):
            self.assertEqual(self.note(write, "", winner), (200, {"notes": {other: "Return"}}))
        self.assertEqual(self.request("GET", owner, path=NOTES), (200, {"notes": {other: "Return"}}))
        self.assertEqual(json.loads(private.read_bytes()), {other: "Return"})
        self.assertEqual(self.path.read_bytes(), shared)

    def test_private_note_validation_and_storage_failures(self):
        _, first = self.publish()
        write = first["writeKey"]
        owner = self.request("GET", write, path=NOTES)[1]["ownerKey"]
        for key in (ADMIN, *API.travel_keys(), owner):
            self.assertEqual(self.note(write, "Code " + key)[0], 400)
        for date in ("2027-04-11", "2027-04-24", "2026-04-12", "2027-04-12 ", None):
            self.assertEqual(self.note(write, "outside", date=date)[0], 400)
        for invalid in ({"date": "2027-04-12", "text": ""}, {"date": "2027-04-12", "base": "", "text": 1},
                        {"date": "2027-04-12", "base": "", "text": "", "extra": True},
                        b'{"date":"2027-04-12","text":"x","text":"y","base":""}', b'[]', b'\xff'):
            self.assertEqual(self.request("POST", owner, invalid, NOTES)[0], 400)
        limit = "🚄" * 4096
        self.assertEqual(self.note(owner, limit + "x")[0], 413)
        self.assertEqual(self.note(owner, "", limit + "x")[0], 413)
        self.assertEqual(self.note(owner, limit)[0], 200)
        self.assertEqual(self.note(write, "ok", limit)[0], 200)
        private = self.path.with_name("travel-notes.json")
        private.write_text("truncated")
        self.assertEqual(self.note(write, "do not overwrite")[0], 503)
        self.assertEqual(self.request("GET", owner, path=NOTES)[0], 503)
        self.assertEqual(private.read_text(), "truncated")
        self.assertEqual(self.request("GET", first["readKey"])[0], 200)

    def test_two_way_access_and_compatibility(self):
        status, first = self.sync(ADMIN, None, None, self.trip)
        self.assertEqual(status, 200)
        self.assertEqual(set(first), {"trip", "updatedAt", "revision", "readKey", "writeKey", "editKey"})
        read, write, edit = first["readKey"], first["writeKey"], first["editKey"]
        self.assertEqual(len({read, write, edit}), 3)
        self.assertRegex(edit, r"^[A-Za-z0-9_-]{43}$")
        initial = json.loads(self.path.read_bytes())
        for key, access in ((read, "read"), (write, "publish"), (edit, "edit")):
            self.assertEqual(self.request("GET", key, expected_access=access), (200, initial))
            self.assertNotIn(key, self.path.read_text())
        rev = first["revision"]
        self.assertEqual(self.sync(read, rev, self.trip, self.trip)[0], 401)
        self.assertEqual(self.publish(edit, rev)[0], 403)
        self.assertEqual(self.sync(edit, None, None, self.trip)[0], 403)
        self.assertEqual(self.sync(edit, rev, {}, self.trip)[0], 400)
        self.assertEqual(self.sync(edit, rev, self.trip, dict(self.trip, lodgingNote=edit))[0], 400)
        self.assertEqual(self.sync(edit, rev, self.trip, self.trip, writeKey=write)[0], 400)
        self.assertEqual(self.sync(edit, rev, self.trip, self.trip, preferLocal=1)[0], 400)
        self.assertEqual(self.sync(edit, rev, None, self.trip, preferLocal=True)[0], 400)
        self.assertEqual(self.sync(edit, rev, self.trip, self.trip), (200, initial))
        self.assertEqual(self.sync(write, rev, self.trip, self.trip), (200, first))
        _, old = self.publish(write, rev)
        self.assertEqual(old, {k: v for k, v in first.items() if k not in {"trip", "editKey"}})
        self.path.unlink()
        self.assertEqual(self.sync(edit, rev, self.trip, self.trip)[0], 409)
        self.assertFalse(self.path.exists())

    def test_offline_edits_survive_concurrent_site_update(self):
        _, first = self.publish()
        rev, write = first["revision"], first["writeKey"]
        _, paired = self.sync(write, rev, self.trip, self.trip)
        edit = paired["editKey"]
        web = deepcopy(self.trip)
        web["days"][0]["note"] = "new on desktop"
        web["stays"][0]["notes"]["2027-04-14"] = "Hotel"
        web["days"][1]["visits"][2]["arrive"] = "17:00"
        base = API.travel_normalized(self.trip)
        phone = deepcopy(base)
        phone["days"][0]["subheading"] = "from phone"
        phone["days"][0]["visits"][0]["placeNote"] = "机场"
        phone["days"][0]["visits"][1]["depart"] = None
        phone["stays"][0]["notes"]["2027-04-15"] = "Dinner"
        _, updated = self.sync(write, rev, self.trip, web)
        status, merged = self.sync(edit, rev, base, phone)
        self.assertEqual(status, 200)
        self.assertEqual(set(merged), {"trip", "updatedAt", "revision"})
        self.assertNotEqual(merged["revision"], updated["revision"])
        day = merged["trip"]["days"][0]
        self.assertEqual(day["note"], "new on desktop")
        self.assertEqual(day["subheading"], "from phone")
        self.assertEqual(day["visits"][0]["placeNote"], "机场")
        self.assertEqual(merged["trip"]["days"][1]["visits"][2]["arrive"], "17:00")
        self.assertEqual(merged["trip"]["stays"][0]["notes"], {"2027-04-14": "Hotel", "2027-04-15": "Dinner"})
        self.assertEqual(self.sync(edit, rev, base, phone), (200, merged))
        self.assertEqual(self.request("GET", first["readKey"]), (200, merged))

    def test_review_and_revision_race(self):
        _, first = self.sync(ADMIN, None, None, self.trip)
        edit, write = first["editKey"], first["writeKey"]
        remote = deepcopy(self.trip)
        remote["days"][0].update(note="desktop", tip="desktop tip")
        phone = deepcopy(self.trip)
        phone["days"][0].update(note="phone", subheading="phone heading")
        phone["days"][1]["note"] = "additional phone note"
        for prefer in (False, True):
            _, current = self.request("GET", edit)
            _, site = self.sync(write, current["revision"], None, remote)
            status, conflict = self.sync(edit, first["revision"], self.trip, phone)
            self.assertEqual(status, 409)
            self.assertEqual(set(conflict), {"revision", "updatedAt", "trip", "conflicts"})
            self.assertEqual(conflict["trip"], remote)
            self.assertEqual(conflict["conflicts"], ["2027-04-12 · Day note"])
            latest = deepcopy(remote)
            latest["title"] = "newer"
            latest["days"][1]["note"] = "new desktop note"
            _, newer = self.sync(write, site["revision"], None, latest)
            status, review = self.sync(edit, site["revision"], self.trip, phone, preferLocal=prefer)
            self.assertEqual(status, 409)
            self.assertEqual(review["conflicts"], ["Trip changed during review",
                                                     "2027-04-12 · Day note", "2027-04-13 · Day note"])
            self.assertEqual(review["revision"], newer["revision"])
            self.assertEqual(self.request("GET", edit)[1]["trip"], latest)
            status, resolved = self.sync(edit, newer["revision"], self.trip, phone, preferLocal=prefer)
            self.assertEqual(status, 200)
            day = resolved["trip"]["days"][0]
            self.assertEqual(day["note"], "phone" if prefer else "desktop")
            self.assertEqual(day["tip"], "desktop tip")
            self.assertEqual(day["subheading"], "phone heading")
            self.assertEqual(resolved["trip"]["title"], "newer")
            self.assertEqual(resolved["trip"]["days"][1]["note"],
                             "additional phone note" if prefer else "new desktop note")

    def test_distinct_additions_warn_before_selecting_one_stop_list(self):
        _, first = self.sync(ADMIN, None, None, self.trip)
        edit, write = first["editKey"], first["writeKey"]
        phone, desktop = deepcopy(self.trip), deepcopy(self.trip)
        for trip, name in ((phone, "Museum"), (desktop, "Cafe")):
            trip["days"][0]["visits"].append({
                "id": "apr12:added:" + name, "en": name, "zh": name, "kind": "sight",
                "before": [], "after": [], "transfer": False, "indoor": False,
            })
        desktop["days"][0]["note"] = "independent note"
        _, remote = self.sync(write, first["revision"], self.trip, desktop)
        status, review = self.sync(edit, first["revision"], self.trip, phone)
        self.assertEqual(status, 409)
        self.assertEqual(review["conflicts"], [
            "2027-04-12 · Order or membership. Stops missing from the selected list will be discarded"
        ])
        self.assertEqual(review["trip"], desktop)
        status, resolved = self.sync(edit, remote["revision"], self.trip, phone, preferLocal=True)
        self.assertEqual(status, 200)
        self.assertEqual(resolved["trip"]["days"][0]["note"], "independent note")
        self.assertEqual(resolved["trip"]["days"][0]["visits"][-1]["en"], "Museum")

    def test_order_routes_and_clock_groups(self):
        base = deepcopy(self.trip)
        changed = deepcopy(base)
        visits = changed["days"][1]["visits"]
        visits[1]["after"] = []
        visits[2]["before"] = []
        visits[2]["inboundMode"] = "Taxi"
        visits[2].pop("duration", None)
        clock = deepcopy(base)
        clock["days"][1]["visits"][2]["depart"] = "19:00"
        merged, conflicts = API.merge_travel_plans(base, clock, changed)
        self.assertFalse(conflicts)
        visits = merged["days"][1]["visits"]
        self.assertEqual(visits[2]["depart"], "19:00")
        self.assertEqual(visits[2]["inboundMode"], "Taxi")
        self.assertFalse(visits[1]["after"])
        other = deepcopy(base)
        other["days"][1]["visits"][2]["arrive"] = "19:20"
        self.assertTrue(API.merge_travel_plans(base, other, clock)[1])
        reordered = deepcopy(base)
        stops = reordered["days"][1]["visits"]
        stops[2], stops[3] = stops[3], stops[2]
        stops[1]["after"] = []
        for stop in stops[2:5]:
            stop.update(before=[], after=[], inboundMode=None, duration=None)
        self.assertTrue(API.merge_travel_plans(base, reordered, changed)[1])
        self.assertEqual(API.merge_travel_plans(base, reordered, changed)[0], API.travel_normalized(reordered))
        self.assertEqual(API.merge_travel_plans(base, reordered, changed, False)[0], API.travel_normalized(changed))
        other_route = deepcopy(reordered)
        other_route["days"][1]["visits"][2]["inboundMode"] = "Metro"
        self.assertTrue(API.merge_travel_plans(base, reordered, other_route)[1])
        note = deepcopy(base)
        note["days"][1]["visits"][2]["placeNote"] = "nearby"
        result, conflicts = API.merge_travel_plans(base, reordered, note)
        self.assertFalse(conflicts)
        self.assertEqual(result["days"][1]["visits"][3]["placeNote"], "nearby")
        del stops[3]
        self.assertTrue(API.merge_travel_plans(base, reordered, note)[1])

    def test_lost_ack_reverts_and_retains_unrelated_edits(self):
        for partial in (False, True):
            with self.subTest(partial=partial):
                self.path.unlink(missing_ok=True)
                _, initial = self.sync(ADMIN, None, None, self.trip)
                edit, write, rev = initial["editKey"], initial["writeKey"], initial["revision"]
                attempted = deepcopy(self.trip)
                attempted["days"][0]["note"] = "first attempt"
                attempted["days"][0]["visits"][0]["placeNote"] = "also changed"
                _, published = self.sync(edit, rev, self.trip, attempted)
                # Only the server received the first update. The browser then
                # edited a third field before the phone retried with a revert.
                web = deepcopy(attempted)
                web["days"][0]["subheading"] = "another device"
                self.assertEqual(self.sync(write, published["revision"], attempted, web)[0], 200)
                latest = deepcopy(self.trip)
                if partial:
                    latest["days"][0]["visits"][0]["placeNote"] = "also changed"
                    latest["days"][1]["note"] = "later edit"
                status, result = self.sync(edit, rev, self.trip, latest, previousTrip=attempted)
                self.assertEqual(status, 200)
                expected = deepcopy(latest)
                expected["days"][0]["subheading"] = "another device"
                self.assertEqual(result["trip"], API.travel_normalized(expected))
                self.assertEqual(self.sync(edit, rev, self.trip, latest, previousTrip=attempted), (200, result))

    def test_unreceived_attempt_and_newer_overlapping_edit(self):
        _, initial = self.sync(ADMIN, None, None, self.trip)
        edit, write, rev = initial["editKey"], initial["writeKey"], initial["revision"]
        attempted = dict(self.trip, lodgingNote="never reached server")
        self.assertEqual(self.sync(edit, rev, self.trip, self.trip, previousTrip=attempted),
                         self.request("GET", edit))
        self.assertEqual(self.request("GET", edit)[1]["revision"], rev)
        remote = dict(self.trip, title="desktop", lodgingNote="newer remote note")
        _, current = self.sync(write, rev, self.trip, remote)
        status, review = self.sync(edit, rev, self.trip, self.trip, previousTrip=attempted)
        self.assertEqual(status, 409)
        self.assertIn("Trip · Lodging note", review["conflicts"])
        self.assertEqual(self.request("GET", edit)[1]["trip"], remote)
        status, keep = self.sync(edit, current["revision"], self.trip, self.trip,
                                 previousTrip=attempted, preferLocal=False)
        self.assertEqual(status, 200)
        self.assertEqual(keep["trip"], remote)
        status, revert = self.sync(edit, current["revision"], self.trip, self.trip,
                                   previousTrip=attempted, preferLocal=True)
        self.assertEqual(status, 200)
        self.assertEqual(revert["trip"]["lodgingNote"], self.trip["lodgingNote"])
        self.assertEqual(revert["trip"]["title"], "desktop")

    def test_lost_ack_reverting_insert_does_not_delete_newer_edits(self):
        _, initial = self.sync(ADMIN, None, None, self.trip)
        edit, write, rev = initial["editKey"], initial["writeKey"], initial["revision"]
        attempted = deepcopy(self.trip)
        attempted["days"][0]["visits"].append({
            "id": "apr12:added:lost", "en": "Cafe", "zh": "咖啡馆", "kind": "sight",
            "before": [], "after": [], "transfer": False, "indoor": False,
        })
        _, published = self.sync(edit, rev, self.trip, attempted)
        newer = deepcopy(attempted)
        newer["days"][0]["visits"][-1]["arrive"] = "18:45"
        _, changed = self.sync(write, published["revision"], attempted, newer)
        status, review = self.sync(edit, rev, self.trip, self.trip, previousTrip=attempted)
        self.assertEqual(status, 409)
        self.assertTrue(any("Removed item was edited" in label for label in review["conflicts"]))
        self.assertEqual(self.request("GET", edit)[1]["trip"], newer)
        self.assertEqual(self.sync(edit, changed["revision"], self.trip, self.trip,
                                  previousTrip=attempted, preferLocal=False)[1]["trip"], newer)

    def test_large_three_snapshot_payload_and_validation(self):
        big = dict(self.trip, lodgingNote="x" * 400000)
        _, initial = self.sync(ADMIN, None, None, big)
        edit, rev = initial["editKey"], initial["revision"]
        self.assertEqual(self.sync(edit, rev, big, big, previousTrip=big)[0], 200)
        too_big = dict(big, lodgingNote="y" * 524288)
        self.assertEqual(self.sync(ADMIN, None, None, too_big)[0], 413)
        self.assertEqual(self.publish(trip=too_big)[0], 413)
        self.assertEqual(self.sync(edit, rev, self.trip, self.trip, previousTrip=too_big)[0], 413)
        self.assertEqual(self.sync(edit, rev, None, self.trip, previousTrip=self.trip)[0], 400)
        for invalid in (None, {}, dict(self.trip, title=edit)):
            self.assertEqual(self.sync(edit, rev, self.trip, self.trip, previousTrip=invalid)[0], 400)

    def test_auth_and_privacy(self):
        with patch.object(API, "TRAVEL_ADMIN_KEY", ""):
            self.assertEqual(self.publish()[0], 503)
            self.assertEqual(self.request("GET")[0], 503)
        self.assertEqual(self.request("GET")[0], 401)
        self.assertEqual(self.request("GET", ADMIN)[0], 401)
        self.assertEqual(self.request("GET", API.travel_keys()[0])[0], 404)
        self.assertEqual(self.request("OPTIONS")[0], 405)
        self.assertEqual(self.publish("incorrect")[0], 401)
        self.assertFalse(self.path.exists())
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            status, meta = self.publish()
            self.assertEqual(status, 200)
            self.assertEqual(set(meta), {"updatedAt", "revision", "readKey", "writeKey"})
            datetime.strptime(meta["updatedAt"], "%Y-%m-%dT%H:%M:%SZ")
            read, write = meta["readKey"], meta["writeKey"]
            self.assertNotEqual(read, write)
            self.assertEqual(self.publish(read)[0], 401)
            self.assertEqual(self.request("GET", path="/api/traveling?key=" + read)[0], 400)
            self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)
            saved = json.loads(self.path.read_bytes())
            self.assertEqual(set(saved), {"revision", "updatedAt", "trip"})
            self.assertEqual(saved["trip"], self.trip)
            for key in (read, write):
                self.assertRegex(key, r"^[A-Za-z0-9_-]{43}$")
                self.assertEqual(self.request("GET", key), (200, saved))
        for credential in (ADMIN, read, write):
            self.assertNotIn(credential, self.path.read_text())
            self.assertNotIn(credential, output.getvalue())
        with patch.object(API, "TRAVEL_ADMIN_KEY", "new-testing-only-key"):
            self.assertEqual(self.request("GET", read)[0], 401)
            self.assertEqual(self.publish(write)[0], 401)

    def test_revision_and_concurrency(self):
        _, first = self.publish()
        key, revision = first["writeKey"], first["revision"]
        self.assertEqual(self.publish(key, "stale"), (200, first))
        plans = [dict(self.trip, title=name) for name in ("A", "B")]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda plan: self.publish(key, revision, plan), plans))
        self.assertEqual(sorted(status for status, _ in results), [200, 409])
        success = next(meta for status, meta in results if status == 200)
        self.assertNotEqual(success["revision"], revision)
        self.assertEqual(success["writeKey"], key)
        self.assertEqual(success["readKey"], first["readKey"])
        conflict = {k: success[k] for k in ("updatedAt", "revision")}
        self.assertIn((409, conflict), results)
        self.assertEqual(self.publish(key), (409, conflict))
        saved = self.request("GET", key)[1]
        self.assertEqual(saved["trip"], plans[results.index((200, success))])

    def test_bad_requests_and_private_storage_failures(self):
        _, first = self.publish()
        before = self.path.read_bytes()
        for raw in (b"\xff", b"null", b"[]", b"{}", b'{"a":1,"a":2}', b'{"trip":'):
            self.assertEqual(self.request("POST", ADMIN, raw)[0], 400)
        self.assertEqual(self.request("POST", ADMIN, b"", **{"Content-Length": "-1"})[0], 400)
        self.assertEqual(self.request("POST", ADMIN, b"", **{"Content-Length": "1638401"})[0], 413)
        self.assertEqual(self.request("POST", ADMIN, b"{}", **{"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.publish(ADMIN, 1)[0], 400)
        day = self.trip["days"][0]
        visit = day["visits"][0]
        for item, changes in (
            (self.trip, {"schemaVersion": True}), (self.trip, {"id": "wrong"}),
            (self.trip, {"days": []}), (self.trip, {"stays": False}),
            (day, {"date": "2027-02-29"}), (day, {"note": []}),
            (day, {"visits": [visit, visit]}), (visit, {"en": ""}),
            (visit, {"transfer": 0}), (visit, {"stayID": "unknown"}),
            (visit, {"coordinate": {"longitude": 10, "latitude": 91}}),
            (visit, {"before": [{}]}), (visit, {"ticketURL": "javascript:alert(1)"}),
            (visit, {"ticketURL": "https:///missing"}), (visit, {"ticketURL": "https://user@host/"}),
            (visit, {"ticketURL": "https://bad%20host/path"}),
            (visit, {"placeNote": first["writeKey"]}),
        ):
            with self.subTest(fields=list(changes)), patch.dict(item, changes):
                self.assertEqual(self.publish(ADMIN, first["revision"])[0], 400)
        self.assertEqual(self.path.read_bytes(), before)
        self.path.write_text("truncated")
        self.assertEqual(self.request("GET", first["readKey"])[0], 503)
        self.assertEqual(self.publish()[0], 503)
        self.assertEqual(self.path.read_text(), "truncated")


if __name__ == "__main__":
    unittest.main()
