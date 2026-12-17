#!/usr/bin/env python3
"""In-memory HTTP tests against a simulated worksheet and temporary event files."""

import base64
import concurrent.futures
import hashlib
import hmac
import http.client
import importlib.util
import io
import json
import tempfile
import unittest
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("personal_api", ROOT / "server/vocabulary_api.py")
API = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(API)
DAY = "2026-12-15"
NEXT_DAY = "2026-12-16"
KEY = "test-grant"
DAILY = "/api/kpi-day"
SLEEP = DAILY + "?sleepTracked=1"
WATER = "/api/water-entries"
BROWSER_SYNC = WATER + "/browser-sync"
URINE = "/api/urine-entries"
HEADER = "X-Water-Log-Admin-Key"
FIELDS = set("workout workoutNotes stretch footbath massage badMood moodReason wakeOnTime "
             "sleepOnTime sleepTracked sleepScore minutesAwake lateSleepReason water stopWaterTime nightUrination".split())
DRINK = {"date": DAY, "time": "10:32", "amountMl": 150, "id": "test-id", "source": "My Health"}
BROWSER_DRINK = {"id": "water-1797465600000-e617ac48da7af", "date": DAY, "time": "14:05",
                 "amountMl": 450, "createdAt": "2026-12-17T00:00:00.000Z"}
VISIT = {"date": DAY, "time": "05:15", "volumeMl": 180, "id": "urine-visit", "source": "site",
         "color": "Pale yellow", "urgency": "Mild"}
PAIRED = base64.urlsafe_b64encode(hmac.digest(KEY.encode(), b"personal/my-health/daily/v1", "sha256")).decode().rstrip("=")


def tag(item):
    return [f'If-Match: "{item["revision"]}"']


class ProductionHandler(API.Handler):
    def setup(self):
        self.rfile, self.wfile = self.request

    def finish(self):
        pass


class Handler(ProductionHandler):
    # Exercise historical storage and migration logic only in synthetic tests.
    parse_request = API.BaseHTTPRequestHandler.parse_request


class DayTest(unittest.TestCase):
    @property
    def row(self):
        return self.rows[DAY]

    @row.setter
    def row(self, value):
        self.rows[DAY] = value

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.rows = {}
        self.commits = []
        self.row = {"date": DAY, "water": 450, "stopWaterTime": "2:05 PM", "sleepScore": 0,
                    "nightUrination": 0, "minutesAwake": 0, "moodReason": "Busy", "workout": "NA"}
        self.reads = self.writes = 0
        self.fail = None
        config = patch.multiple(API, WATER_LOG_DATA_PATH=Path(temp.name) / "water.json",
                                URINE_LOG_DATA_PATH=Path(temp.name) / "urine.json",
                                WATER_LOG_ADMIN_KEY=KEY, URINE_LOG_ADMIN_KEY=KEY,
                                KPI_API_URL="https://test.invalid/kpi")
        config.start()
        self.addCleanup(config.stop)
        mock = patch.object(API.urllib.request, "urlopen", side_effect=self.upstream)
        mock.start()
        self.addCleanup(mock.stop)
        log = patch.object(API, "print", create=True, side_effect=AssertionError("Daily request logged"))
        log.start()
        self.addCleanup(log.stop)

    def upstream(self, url, **kwargs):
        self.assertTrue(API.WATER_LOG_LOCK.locked())
        self.assertNotIn(KEY, url)
        self.assertNotIn(PAIRED, url)
        query = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(url).query, keep_blank_values=True))
        action = query.pop("action")
        if action == "getData":
            self.assertEqual(query, {})
            self.reads += 1
            rows = [row for row in self.rows.values() if row is not None]
            return io.BytesIO(json.dumps(rows).encode())
        day = query["date"]
        self.assertIn(day, self.rows)
        row = self.rows[day]
        if action == "getForDate":
            self.reads += 1
            result = {"found": row is not None, **(row or {})}
            if self.fail == "bad_read":
                result = {"error": url}
            if self.fail == "wrong_day":
                result["date"] = "2001-04-01"
            if self.fail == "unreadable":
                return io.BytesIO(b"<html>unavailable</html>")
        else:
            self.assertEqual(action, "update")
            self.writes += 1
            if self.fail in ("before", ("before", day)):
                raise TimeoutError(url)
            if self.fail == "reject_creation" and row is None:
                return io.BytesIO(b'{"success":false}')
            if "previousWater" in query:
                self.assertEqual(set(query), {"date", "previousWater", "previousStopWaterTime", "water", "stopWaterTime"})
                if self.fail == "racing_drink":
                    row.update(water="500", stopWaterTime="3:12 PM")
                if (str(row["water"]) != query["previousWater"] or
                        API.kpi_clock(row["stopWaterTime"]) != query["previousStopWaterTime"]):
                    return io.BytesIO(b'{"success":false}')
                row["water"] = "" if query["water"] == "0" else query["water"]
                if self.fail != "ignored_stop":
                    row["stopWaterTime"] = ""
                result = {"success": True, "waterUpdated": True}
            else:
                self.assertEqual(set(query), (FIELDS - {"sleepTracked"}) | {"date"})
                self.rows[day] = query
                result = {"success": True}
            self.commits.append(day)
            if self.fail in ("after", ("after", day)):
                raise TimeoutError(url)
            if self.fail == "mismatch":
                self.rows[day]["badMood"] = "Yes"
        return io.BytesIO(json.dumps(result).encode())

    def request(self, body=None, *, status=200, path=None, key=KEY, headers=(), verb=None):
        verb = verb or ("POST" if body is not None else "GET")
        path = path or (DAILY + "?date=" + DAY if verb == "GET" else DAILY)
        header = "X-Urine-Log-Admin-Key" if path.startswith(URINE) else HEADER
        lines = [f"{verb} {path} HTTP/1.1", "Host: test.invalid", *headers]
        if key is not None:
            lines.append(f"{header}: {key}")
        data = b""
        if body is not None:
            data = body if isinstance(body, bytes) else json.dumps(body).encode()
            lines.extend(("Content-Type: application/json", f"Content-Length: {len(data)}"))
        source = io.BytesIO(("\r\n".join(lines) + "\r\n\r\n").encode() + data)
        output = io.BytesIO()
        Handler((source, output), ("127.0.0.1", 0), None)
        output.seek(0)
        response = http.client.HTTPResponse(SimpleNamespace(makefile=lambda mode: output))
        response.begin()
        self.assertIn(response.status, status if isinstance(status, tuple) else (status,))
        self.assertEqual(response.getheader("Cache-Control"), "no-store")
        if path.startswith(DAILY) or path == BROWSER_SYNC:
            self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
        raw = response.read()
        self.assertNotIn(b"test.invalid", raw)
        self.assertNotIn(KEY.encode(), raw)
        self.assertNotIn(PAIRED.encode(), raw)
        return json.loads(raw)

    def test_retired_endpoints(self):
        from unittest.mock import patch
        with patch.dict(globals(), Handler=ProductionHandler):
            for path in (DAILY + "?date=" + DAY, WATER, URINE, BROWSER_SYNC, WATER + "/item", URINE + "/item"):
                for verb in ("GET", "POST", "PUT", "DELETE", "OPTIONS"):
                    result = self.request(path=path, verb=verb, status=410)
                    self.assertEqual(result["error"], "health_tracker_retired")

    def test_access_denied(self):
        for path in (DAILY + "?date=" + DAY, SLEEP, WATER, URINE):
            self.request(path=path, key=None, status=401)
            self.request({}, path=path, key="wrong", status=401)
            with patch.multiple(API, WATER_LOG_ADMIN_KEY="", URINE_LOG_ADMIN_KEY=""):
                self.request(path=path, status=503)
        self.request(headers=[HEADER + ": another-key"], status=401)
        self.assertEqual(self.reads, 0)

    def test_daily_credential_scope(self):
        token = PAIRED
        self.request(key=token)
        self.request({"date": DAY, "base": {"sleepTracked": ""}, "changes": {"sleepTracked": "No"}}, key=token)
        self.assertEqual(self.request(path=SLEEP, key=token)["sleepTracked"], {DAY: "No"})
        for path, event in ((WATER, DRINK), (URINE, {"id": "test-id", "volumeMl": 250})):
            self.request(event, path=path, key=token)
            self.request({}, path=path + "/test-id", verb="PUT", key=token, status=428)
            self.request(path=path + "/test-id", verb="DELETE", key=token, status=428)
            self.assertEqual(len(self.request(path=path, key=token)["entries"]), 1)
        with patch.object(API, "URINE_LOG_ADMIN_KEY", "other"):
            for path in (DAILY + "?date=" + DAY, SLEEP, WATER, URINE):
                self.request(path=path, key=token, status=401)
            self.request(path=SLEEP, key=KEY)
            for path in (WATER, URINE):
                self.request(path=path + "/test-id", verb="DELETE", key=token, status=401)

    def test_paired_conditional_item_lifecycle(self):
        self.row.update(water="", stopWaterTime="")
        for path, event, body, store in [
            (WATER, DRINK, {"time": "15:00", "amountMl": 200}, API.WATER_LOG_DATA_PATH),
            (URINE, VISIT, {"time": "06:23", "volumeMl": 300, "urgency": "Strong", "color": ""}, API.URINE_LOG_DATA_PATH),
        ]:
            original = self.request(event, path=path, key=PAIRED)["entry"]
            item = path + "/" + original["id"]
            self.assertEqual(self.request(path=path)["entries"], [original])
            row = json.loads(store.read_text())["entries"][0]
            canonical = json.dumps(row, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()
            self.assertEqual(original, dict(row, revision=hashlib.sha256(canonical).hexdigest()))
            edit = self.request(body, path=item, verb="PUT", headers=tag(original), key=PAIRED)
            self.assertEqual(edit["totalMl"], 200 if path == WATER else None)
            self.assertNotEqual(edit["entry"]["revision"], original["revision"])
            self.assertEqual(edit["entry"], {**original, **body, "revision": edit["entry"]["revision"]})
            self.assertEqual(self.request(path=path)["entries"], [edit["entry"]])
            self.assertNotIn('"revision"', store.read_text())
            if path == WATER:
                self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("200", "3:00 PM"))
            for grant in (KEY, PAIRED):
                self.request(body, path=item, verb="PUT", headers=tag(original), key=grant, status=412)
                self.request(path=item, verb="DELETE", headers=tag(original), key=grant, status=412)
            self.assertEqual(self.request(path=path)["entries"], [edit["entry"]])
            removed = self.request(path=item, verb="DELETE", headers=tag(edit["entry"]), key=PAIRED)
            self.assertEqual(removed, {"ok": True, "deleted": True, "totalMl": 0 if path == WATER else None})
            if path == WATER:
                self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("", ""))
            self.request(path=item, verb="DELETE", headers=tag(edit["entry"]), key=PAIRED, status=412)
            self.request(body, path=item, verb="PUT", headers=tag(edit["entry"]), key=PAIRED, status=412)
            self.assertEqual(self.request(path=path)["entries"], [])

    def test_reject_bad_hydration_paths_headers_and_bodies(self):
        original = self.request(DRINK, path=WATER)["entry"]
        endpoint = WATER + "/" + original["id"]
        for invalid in ("", ".", "..", "../test-id", "a/b", "%2ftest-id", "test-id?other=1", "x"*161):
            self.request(path=WATER + "/" + invalid, verb="DELETE", headers=tag(original), key=PAIRED, status=400)
        for malformed in (tag(original)*2, ["If-Match: *"], ["If-Match: " + original["revision"]],
                          ['If-Match: "' + "A"*64 + '"'], ['If-Match: "x"'], tag(original) + ["Transfer-Encoding: chunked"]):
            self.request(path=endpoint, verb="DELETE", headers=malformed, key=PAIRED, status=400)
        self.request(path=endpoint, verb="DELETE", headers=tag(original) + [HEADER + ": wrong"], key=PAIRED, status=401)
        self.request({}, path=endpoint, verb="DELETE", headers=tag(original), key=PAIRED, status=400)
        self.request({}, path=endpoint, verb="PUT", headers=tag(original)+["Content-Length: 2"], key=PAIRED, status=400)
        body = {"time": "10:45", "amountMl": 200}
        for bad in [b'null', b'{"time":"09:00","amountMl":150,"amountMl":800}', b'[]', {}, {"time": "12:10"},
                    {**body, "id": original["id"]}, {**body, "time": "24:00"}, {**body, "time": "7:30"},
                    *({**body, "amountMl": v} for v in (False, 0, None, "102", 1.5, 5001))]:
            self.request(bad, path=endpoint, verb="PUT", headers=tag(original), key=PAIRED, status=400)
        self.assertEqual(self.request(path=WATER)["entries"], [original])
        self.assertEqual(self.writes, 1)

    def test_urine_date_move_keeps_identity_and_exact_local_clock(self):
        original = self.request(VISIT, path=URINE, key=PAIRED)["entry"]
        endpoint = URINE + "/" + original["id"]
        neighbor = self.request({**VISIT, "id": "earlier", "time": "06:00"}, path=URINE)["entry"]
        # The client applies the 06:00 grouping rule. Never shift the actual
        # date or time while moving between tracking days, including leap day.
        body = {"date": "2028-02-29", "time": "05:59", "volumeMl": 260, "color": "", "urgency": "Moderate"}
        moved = self.request(body, path=endpoint, verb="PUT", headers=tag(original), key=PAIRED)
        self.assertIsNone(moved["totalMl"])
        entry = moved["entry"]
        self.assertNotEqual(entry["revision"], original["revision"])
        self.assertEqual(entry, {**original, **body, "revision": entry["revision"]})
        self.assertEqual(self.request(path=URINE)["entries"], [neighbor, entry])
        self.request({**body, "date": DAY}, path=endpoint, verb="PUT", headers=tag(original), key=PAIRED, status=412)
        self.request(path=endpoint, verb="DELETE", headers=tag(original), key=PAIRED, status=412)
        self.assertEqual(self.request(path=URINE)["entries"], [neighbor, entry])
        earlier = {**body, "date": "2026-01-01", "time": "06:00"}
        restored = self.request(earlier, path=endpoint, verb="PUT", headers=tag(entry))["entry"]
        self.assertEqual(self.request(path=URINE)["entries"], [restored, neighbor])
        self.assertEqual(restored["id"], original["id"])
        self.assertEqual(self.reads + self.writes, 0)
        self.assertNotIn('"revision"', API.URINE_LOG_DATA_PATH.read_text())

    def test_move_requires_canonical_day_complete_edit_and_revision(self):
        for path, event, fields in (
            (WATER, DRINK, ("amountMl", "time")),
            (URINE, VISIT, ("volumeMl", "time", "color", "urgency")),
        ):
            original = self.request(event, path=path)["entry"]
            endpoint = path + "/" + original["id"]
            body = {k: original[k] for k in fields}
            for day in ("", None, False, 20261231, "2026-02-29", "2026-2-09", "2026-13-01", DAY + "T10:32"):
                self.request({**body, "date": day}, path=endpoint, verb="PUT", headers=tag(original),
                             key=PAIRED, status=400)
            different = {**body, "date": "2026-12-16"}
            self.request(different, path=endpoint, verb="PUT", status=400)
            self.request(different, path=endpoint, verb="PUT", key=PAIRED, status=428)
            for grant in (KEY, PAIRED):
                self.request({"date": different["date"], "time": "15:20"}, path=endpoint, verb="PUT",
                             headers=tag(original), key=grant, status=400)
                self.request(different, path=endpoint, verb="PUT", headers=['If-Match: "' + '0'*64 + '"'],
                             key=grant, status=412)
            self.assertEqual(self.request(path=path)["entries"], [original])
            # Old clients include the same date, sometimes with partial edits.
            unchanged = self.request({"date": DAY, "time": event["time"]}, path=endpoint, verb="PUT")
            self.assertEqual(unchanged["entry"], original)
            explicit = self.request({**body, "date": DAY}, path=endpoint, verb="PUT", headers=tag(original), key=PAIRED)
            self.assertEqual(explicit["entry"], original)

    def move_drink(self, original, *, status=200, **edits):
        body = {"date": NEXT_DAY, "time": "00:01", "amountMl": 300, **edits}
        return self.request(body, path=WATER + "/" + original["id"], verb="PUT", headers=tag(original),
                            key=PAIRED, status=status)

    def assert_balance(self, day, total, stop):
        fields = self.request(path=DAILY + "?date=" + day)["fields"]
        self.assertEqual((fields["water"], fields["stopWaterTime"]), (total, stop))
        return fields

    def test_water_move_preserves_both_legacy_balances_and_other_records(self):
        # Both days already have a legacy amount and one other itemized drink.
        self.rows[NEXT_DAY] = {"date": NEXT_DAY, "water": 225, "stopWaterTime": "5:30 PM",
                               "sleepScore": 95, "massage": "Yes", "nightUrination": 0}
        neighbor = self.request({**DRINK, "id": "stay", "time": "08:00", "amountMl": 100}, path=WATER)["entry"]
        other = self.request({**DRINK, "id": "other", "date": NEXT_DAY, "time": "11:00", "amountMl": 50},
                             path=WATER)["entry"]
        original = self.request({**DRINK, "time": "16:40"}, path=WATER)["entry"]
        self.request({"date": DAY, "base": {"sleepTracked": ""}, "changes": {"sleepTracked": "No"}})
        before = self.assert_balance(DAY, "700", "16:40")
        destination = self.assert_balance(NEXT_DAY, "275", "17:30")
        self.commits.clear()
        result = self.move_drink(original, time="14:10")
        self.assertEqual(result["totalMl"], 575)
        moved = result["entry"]
        self.assertNotEqual(original["revision"], moved["revision"])
        self.assertEqual(moved, {**original, "date": NEXT_DAY, "time": "14:10", "amountMl": 300,
                                 "revision": moved["revision"]})
        self.assertEqual(self.assert_balance(DAY, "550", "14:05"), {**before, "water": "550", "stopWaterTime": "14:05"})
        self.assertEqual(self.assert_balance(NEXT_DAY, "575", "17:30"), {**destination, "water": "575"})
        self.assertEqual(self.request(path=WATER)["entries"], [neighbor, other, moved])
        self.move_drink(original, time="14:10", status=412)
        self.assertEqual(self.commits, [NEXT_DAY, DAY])
        self.assertNotIn("pendingMove", API.load_water_log_payload())
        self.assertNotIn('"revision"', API.WATER_LOG_DATA_PATH.read_text())

    def test_move_sole_drink_to_new_date_then_return(self):
        self.row.update(water="", stopWaterTime="")
        self.rows[NEXT_DAY] = None
        original = self.request(DRINK, path=WATER)["entry"]
        unchanged = {k: v for k, v in self.row.items() if k not in ("water", "stopWaterTime")}
        result = self.move_drink(original)
        self.assertEqual(result["totalMl"], 300)
        self.assertEqual(self.row, {**unchanged, "water": "", "stopWaterTime": ""})
        self.assert_balance(NEXT_DAY, "300", "00:01")
        self.assertEqual(self.request(path=WATER)["entries"], [result["entry"]])
        returned = self.move_drink(result["entry"], date=DAY, time="23:59", amountMl=125)
        self.assert_balance(DAY, "125", "23:59")
        self.assert_balance(NEXT_DAY, "", "")
        self.assertEqual(self.request(path=WATER)["entries"], [returned["entry"]])
        self.assertEqual(returned["entry"]["id"], original["id"])

    def test_move_rejected_destination_leaves_original_day_alone(self):
        original = self.request(DRINK, path=WATER)["entry"]
        before = dict(self.row)
        self.rows[NEXT_DAY] = None
        self.commits.clear()
        self.fail = "reject_creation"
        self.move_drink(original, status=502)
        self.fail = None
        self.assertEqual(self.request(path=WATER)["entries"], [original])
        self.assertIsNone(self.rows[NEXT_DAY])
        self.assertNotIn("pendingMove", API.load_water_log_payload())
        self.rows[NEXT_DAY] = {"date": NEXT_DAY, "water": "0.45", "stopWaterTime": "7:00 PM"}
        self.move_drink(original, status=422)
        self.assertEqual(self.commits, [])
        self.assertEqual(self.row, before)
        self.assertEqual(self.request(path=WATER)["entries"], [original])

    def test_water_move_recovers_lost_replies_at_each_write(self):
        # No first write means no change. Once the destination is committed,
        # a normal read must finish the interrupted source exactly once.
        for phase, day in (("before", NEXT_DAY), ("after", NEXT_DAY), ("before", DAY), ("after", DAY)):
            store = API.WATER_LOG_DATA_PATH.with_name(f"move-{phase}-{day}.json")
            with self.subTest(phase=phase, day=day), patch.object(API, "WATER_LOG_DATA_PATH", store):
                self.row = {"date": DAY, "water": "", "stopWaterTime": "", "sleepScore": 0}
                self.rows[NEXT_DAY] = {"date": NEXT_DAY, "water": 120, "stopWaterTime": "10:12 AM"}
                original = self.request(DRINK, path=WATER)["entry"]
                self.commits.clear()
                self.fail = (phase, day)
                self.move_drink(original, status=502)
                self.fail = None
                self.row["moodReason"] = "Interleaved note"
                if phase == "before" and day == NEXT_DAY:
                    self.assertEqual(self.request(path=WATER)["entries"], [original])
                    self.assert_balance(DAY, "150", "10:32")
                    self.assert_balance(NEXT_DAY, "120", "10:12")
                    self.assertEqual(self.commits, [])
                else:
                    if day == DAY:
                        self.assert_balance(DAY, "", "")
                    history = self.request(path=WATER)
                    self.assertEqual(history.pop("retiredBrowserIds", []), [])
                    self.assertEqual(set(history), {"entries", "updatedAt"})
                    moved, = history["entries"]
                    self.assertEqual((moved["id"], moved["date"], moved["amountMl"], moved["time"]),
                                     (original["id"], NEXT_DAY, 300, "00:01"))
                    self.assert_balance(DAY, "", "")
                    self.assert_balance(NEXT_DAY, "420", "10:12")
                    self.move_drink(original, status=412)
                    self.assertEqual(self.commits, [NEXT_DAY, DAY])
                self.assertNotIn("pendingMove", API.load_water_log_payload())
                self.assertEqual(self.row["moodReason"], "Interleaved note")

    def test_destination_changes_while_saving_the_origin(self):
        self.rows[NEXT_DAY] = {"date": NEXT_DAY, "water": "", "stopWaterTime": ""}
        original = self.request(DRINK, path=WATER)["entry"]
        writer = API.write_water_balance

        def intervening_edit(day, current, after):
            receipt = writer(day, current, after)
            if day == DAY:
                self.rows[NEXT_DAY].update(water="", stopWaterTime="")
            return receipt

        self.commits.clear()
        with patch.object(API, "write_water_balance", side_effect=intervening_edit):
            self.move_drink(original, status=502)
        self.request(path=WATER, status=503)
        self.assertEqual(self.commits, [NEXT_DAY, DAY])
        self.assertEqual(self.rows[NEXT_DAY]["water"], "")

    def test_move_recovery_stops_if_a_day_changed(self):
        self.rows[NEXT_DAY] = {"date": NEXT_DAY, "water": "", "stopWaterTime": ""}
        original = self.request(DRINK, path=WATER)["entry"]
        self.commits.clear()
        self.fail = ("after", NEXT_DAY)
        self.move_drink(original, status=502)
        self.fail = None
        self.row.update(water="735", stopWaterTime="7:50 PM")
        self.request(path=WATER, status=503)
        self.assertEqual(self.commits, [NEXT_DAY])
        self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("735", "7:50 PM"))
        self.assertIn("pendingMove", API.load_water_log_payload())

    def test_legacy_site_and_unrecognized_urine_labels(self):
        original = self.request({**VISIT, "color": "Amber"}, path=URINE)["entry"]
        endpoint = URINE + "/" + original["id"]
        edits = {"time": "05:45", "volumeMl": 250, "color": "Amber", "urgency": "Mild"}
        for invalid in ({"color": "Red"}, {"urgency": "urgent"}, {"volumeMl": 4}, {"color": []}):
            self.request({**edits, **invalid}, path=endpoint, verb="PUT", headers=tag(original), key=PAIRED, status=400)
        edited = self.request(edits, path=endpoint, verb="PUT", headers=tag(original), key=PAIRED)["entry"]
        self.assertEqual(edited["color"], "Amber")
        self.request({**edited, "date": "2026-12-16"}, path=endpoint, verb="PUT", status=400)
        updated = self.request({**edited, "synced": True, "color": "Yellow"}, path=endpoint, verb="PUT")["entry"]
        self.assertEqual(updated["color"], "Yellow")
        self.assertNotIn("synced", updated)
        self.assertTrue(self.request(path=endpoint, verb="DELETE")["deleted"])

    def test_pending_water_update_does_not_accept_a_stale_revision(self):
        item = WATER + "/" + DRINK["id"]
        entry = self.request(DRINK, path=WATER)["entry"]
        self.fail = "after"
        self.request({"amountMl": 300, "time": "17:05"}, path=item, verb="PUT", headers=tag(entry), key=PAIRED, status=502)
        self.fail = None
        self.request(path=item, verb="DELETE", headers=tag(entry), key=PAIRED, status=412)
        fresh, = self.request(path=WATER)["entries"]
        self.assertEqual((fresh["amountMl"], self.row["water"], self.writes), (300, "750", 2))
        self.assertEqual(API.load_water_log_payload()["pending"], {})
        self.assertTrue(self.request(path=item, verb="DELETE", headers=tag(fresh), key=PAIRED)["deleted"])

    def test_parallel_edits_use_one_revision_once(self):
        original = self.request(DRINK, path=WATER)["entry"]
        def edit(amount):
            return self.request({"time": "15:20", "amountMl": amount}, path=WATER + "/test-id",
                                verb="PUT", headers=tag(original), key=PAIRED, status=(200, 412))
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(edit, (200, 300)))
        self.assertEqual(sum(r["ok"] for r in results), 1)
        self.assertEqual(self.writes, 2)

    def test_legacy_revision_stable_until_created_at_changes(self):
        for path, event, store in ((WATER, DRINK, API.WATER_LOG_DATA_PATH), (URINE, VISIT, API.URINE_LOG_DATA_PATH)):
            store.write_text(json.dumps({"entries": [event]}))
            first, = self.request(path=path)["entries"]
            self.assertEqual(first["createdAt"], "")
            self.assertEqual(self.request(path=path)["entries"], [first])
            store.write_text(json.dumps({"entries": [dict(event, createdAt=DAY + "T11:12:13Z")]}))
            current, = self.request(path=path)["entries"]
            self.assertNotEqual(first["revision"], current["revision"])
            self.request(path=path + "/" + event["id"], verb="DELETE", headers=tag(first), key=PAIRED, status=412)

    def test_sleep_overlay_private_and_independent(self):
        self.assertEqual(self.request(path=SLEEP), {"ok": True, "sleepTracked": {}})
        self.assertEqual(self.reads, 0)
        path = API.WATER_LOG_DATA_PATH.with_name("kpi-sleep-tracked.json")
        for old, new in (("", "No"), ("No", "Yes"), ("Yes", "")):
            response = self.request({"date": DAY, "base": {"sleepTracked": old}, "changes": {"sleepTracked": new}})
            self.assertEqual(response["fields"]["sleepTracked"], new)
            self.assertEqual(self.request()["fields"]["sleepTracked"], new)
            self.assertEqual(self.request(path=SLEEP)["sleepTracked"], {DAY: new} if new else {})
        self.assertEqual(self.writes, 0)
        self.assertFalse(API.WATER_LOG_DATA_PATH.exists())
        self.assertFalse(API.URINE_LOG_DATA_PATH.exists())
        self.assertEqual(path.stat().st_mode & 0o077, 0)
        path.write_text(json.dumps({DAY: "invalid"}))
        self.request(path=SLEEP, status=503)
        self.request({"date": DAY, "base": {"sleepTracked": ""}, "changes": {"sleepTracked": "No"}}, status=502)
        self.assertEqual(json.loads(path.read_text()), {DAY: "invalid"})

    def test_sleep_mixed_verify_before_overlay_and_hydration(self):
        change = {"date": DAY, "base": {"sleepTracked": "", "workout": "NA"},
                  "changes": {"sleepTracked": "Yes", "workout": "No"}}
        self.fail = "mismatch"
        self.request(change, status=502)
        self.assertEqual(self.request(path=SLEEP)["sleepTracked"], {})
        self.fail = None
        self.row["workout"] = "NA"
        self.assertEqual(self.request(change)["fields"]["sleepTracked"], "Yes")
        self.request({"date": DAY, "base": {"sleepTracked": ""}, "changes": {"sleepTracked": "No"}}, status=409)
        self.request(DRINK, path=WATER)
        self.assertNotIn("sleepTracked", self.row)
        self.assertEqual(self.request()["fields"]["sleepTracked"], "Yes")
        self.assertEqual(self.request(path=SLEEP)["sleepTracked"], {DAY: "Yes"})

    def test_live_clock_formats(self):
        for value, expected in (
            ("Sat Dec 30 1899 16:32:00 GMT-0500 (Eastern Standard Time)", "16:32"),
            ("Sat Dec 30 1899 08:11:00 GMT+0800 (China Standard Time)", "08:11"),
            ("1:22 pm", "13:22"), ("0:00 am", "00:00")
        ):
            self.row["stopWaterTime"] = value
            self.assertEqual(self.request()["fields"]["stopWaterTime"], expected)

    def test_legacy_water_is_preserved(self):
        for water in ("0.56", "1.0", 0.6):
            self.row.update(water=water, workout="NA")
            self.assertEqual(self.request()["fields"]["water"], str(water))
            self.request({"date": DAY, "base": {"workout": "NA"}, "changes": {"workout": "Yes"}})
            self.assertEqual(self.row["water"], str(water))
            self.assertEqual(self.request(DRINK, path=WATER, status=422)["error"], "legacy_water")
            rejected = self.request({"date": DAY, "base": {"water": str(water)}, "changes": {"water": "400"}}, status=422)
            self.assertEqual(rejected["error"], "legacy_water")
            self.assertEqual(self.row["water"], str(water))
        self.assertFalse(API.WATER_LOG_DATA_PATH.exists())
        self.row["water"] = "0.00"
        self.assertEqual(self.request()["fields"]["water"], "0.00")
        self.assertEqual(self.request(DRINK, path=WATER)["totalMl"], 150)

    def test_input_validation(self):
        for day in ("2026-02-29", "2026-1-01", "2026-11-12&other=1"):
            self.request(path=DAILY + "?date=" + day, status=400)
        for key, value in (("unknown", "1"), ("badMood", "NA"), ("sleepScore", "101"), ("stretch", 5),
                           ("nightUrination", "-1"), ("stopWaterTime", "24:20"), ("minutesAwake", "1.5"),
                           ("water", None), ("moodReason", "a"*501), ("moodReason", "=test()")):
            self.request({"date": DAY, "base": {key: ""}, "changes": {key: value}}, status=400)
        self.request({"date": DAY, "base": {}, "changes": {"massage": "Yes"}}, status=400)
        self.request(b'{"date":"2026-12-15","base":{},"changes":{},"changes":{}}', status=400)
        self.request(b"0" * 17000, status=413)
        self.assertEqual(self.reads, 0)

    def test_empty_day_and_clock(self):
        self.row = None
        fields = self.request()["fields"]
        self.assertEqual(fields, dict.fromkeys(FIELDS, ""))
        saved = self.request({"date": DAY, "base": fields, "changes": {
            "stopWaterTime": "00:09", "water": "0100", "badMood": "Yes", "moodReason": "出行",
            "sleepScore": "0", "stretch": "NA", "sleepTracked": "No"}})
        self.assertEqual(saved["fields"]["stopWaterTime"], "00:09")
        self.assertEqual(self.row["stopWaterTime"], "12:09 AM")
        self.assertEqual(self.row["water"], "100")
        self.assertEqual(self.row["moodReason"], "出行")
        self.row["stopWaterTime"] = "1899-12-30T17:05:00.000Z"
        self.assertEqual(self.request()["fields"]["stopWaterTime"], "12:05")

    def test_preserve_other_fields_conflict_and_retry(self):
        snapshot = self.request()
        self.assertEqual(snapshot["date"], DAY)
        self.assertEqual(snapshot["fields"]["stopWaterTime"], "14:05")
        self.assertEqual(set(snapshot["fields"]), FIELDS)
        self.row["sleepScore"] = 91
        change = {"date": DAY, "base": snapshot["fields"], "changes": {"workout": "No", "moodReason": ""}}
        saved = self.request(change)
        self.assertEqual(self.reads, 3)
        self.assertEqual(saved["fields"]["sleepScore"], "91")
        self.assertEqual(saved["fields"]["moodReason"], "")
        self.assertEqual(saved["fields"]["minutesAwake"], "0")
        self.assertEqual(self.request(change), saved)
        self.assertEqual(self.writes, 1)
        stale = {**change, "changes": {"sleepScore": "88", "footbath": "No"}}
        self.assertEqual(self.request(stale, status=409), {**saved, "ok": False, "error": "conflict"})
        self.assertEqual(self.writes, 1)

    def test_upstream_errors(self):
        change = {"date": DAY, "base": {"sleepScore": "0"}, "changes": {"sleepScore": "47"}}
        for mode in ("unreadable", "bad_read", "wrong_day"):
            self.fail = mode
            self.request(change, status=502)
        self.assertEqual(self.writes, 0)
        self.fail = "mismatch"
        self.request(change, status=502)

    def test_water_add_backfill_edit_delete(self):
        drink = self.request(DRINK, path=WATER)
        self.assertEqual(drink["totalMl"], 600)
        self.assertEqual(self.request(DRINK, path=WATER), drink)
        self.assertEqual(self.writes, 1)
        self.assertEqual(self.row["stopWaterTime"], "2:05 PM")
        self.assertEqual(self.request({"amountMl": 230}, verb="PUT", path=WATER + "/test-id")["totalMl"], 680)
        self.assertEqual(self.request(verb="DELETE", path=WATER + "/test-id")["totalMl"], 450)
        self.assertEqual(self.row["stopWaterTime"], "2:05 PM")
        self.assertEqual(self.row["nightUrination"], "0")
        self.assertEqual(self.row["sleepScore"], "0")
        self.assertEqual(self.request(path=WATER)["entries"], [])

    def test_water_with_missing_siri_clock(self):
        now = datetime(2026, 12, 16, 0, 55, tzinfo=timezone.utc)
        status, body = API.add_water_entry({"amountMl": 250}, now=now)
        self.assertEqual((status, body["entry"]["date"], body["entry"]["time"]), (200, DAY, "19:55"))
        self.assertEqual(self.row["stopWaterTime"], "7:55 PM")

    def test_water_delete_recovers_prior_unitemized_time(self):
        self.request({**DRINK, "time": "15:20"}, path=WATER)
        self.assertEqual(self.row["stopWaterTime"], "3:20 PM")
        self.request(verb="DELETE", path=WATER + "/test-id")
        self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("450", "2:05 PM"))

    def test_last_delete_and_earlier_replacement(self):
        self.row.update(water="", stopWaterTime="")
        self.request(DRINK, path=WATER)
        self.request({**DRINK, "id": "later", "time": "16:30"}, path=WATER)
        self.assertEqual(self.request(verb="DELETE", path=WATER + "/later")["totalMl"], 150)
        self.assertEqual(self.request()["fields"]["stopWaterTime"], "10:32")
        self.row["stopWaterTime"] = "Sat Dec 30 1899 10:32:00 GMT-0500 (Eastern Standard Time)"
        others = {k: v for k, v in self.row.items() if k not in ("water", "stopWaterTime")}
        self.assertEqual(self.request(verb="DELETE", path=WATER + "/test-id")["totalMl"], 0)
        self.assertEqual(self.row, {**others, "water": "", "stopWaterTime": ""})
        self.assertEqual(self.request(path=WATER)["entries"], [])
        self.assertEqual(API.load_water_log_payload()["pending"], {})
        self.assertFalse(self.request(verb="DELETE", path=WATER + "/test-id")["deleted"])
        self.request({**DRINK, "id": "new", "time": "07:15"}, path=WATER)
        self.assertEqual(self.request()["fields"]["stopWaterTime"], "07:15")

    def test_last_delete_keeps_legacy_amount_without_a_time(self):
        self.row.update(stopWaterTime="")
        self.request(DRINK, path=WATER)
        self.assertEqual(self.request(verb="DELETE", path=WATER + "/test-id")["totalMl"], 450)
        self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("450", ""))

    def test_delete_lost_response(self):
        self.row.update(water="", stopWaterTime="")
        self.request(DRINK, path=WATER)
        self.fail = "after"
        self.request(verb="DELETE", path=WATER + "/test-id", status=502)
        self.fail = None
        self.assertEqual(self.request(verb="DELETE", path=WATER + "/test-id")["totalMl"], 0)
        self.assertEqual(self.writes, 2)
        self.assertEqual(API.load_water_log_payload()["pending"], {})

    def test_delete_never_confirms_a_stale_stop(self):
        self.row.update(water="", stopWaterTime="")
        self.request(DRINK, path=WATER)
        self.fail = "ignored_stop"
        self.request(verb="DELETE", path=WATER + "/test-id", status=502)
        self.assertEqual(len(self.request(path=WATER)["entries"]), 1)

    def test_delete_fails_closed_if_sheet_changes(self):
        self.row.update(water="", stopWaterTime="")
        self.request(DRINK, path=WATER)
        self.fail = "racing_drink"
        self.request(verb="DELETE", path=WATER + "/test-id", status=502)
        self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("500", "3:12 PM"))
        self.assertEqual(len(self.request(path=WATER)["entries"]), 1)

    def test_retry_old_pending_zero_with_stale_time(self):
        self.row.update(water="", stopWaterTime="")
        self.request(DRINK, path=WATER)
        payload = API.load_water_log_payload()
        payload["pending"][DAY] = {"id": DRINK["id"], "entry": None,
                                   "before": ["150", "10:32"], "after": ["0", ""]}
        API.write_water_log(payload)
        self.row.update(water=0, stopWaterTime="2:30 PM")
        self.request(verb="DELETE", path=WATER + "/test-id", status=502)
        self.assertEqual(self.row["stopWaterTime"], "2:30 PM")
        self.row.update(stopWaterTime="10:32 AM")
        self.assertEqual(self.request(verb="DELETE", path=WATER + "/test-id")["totalMl"], 0)
        self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("", ""))
        self.assertEqual(API.load_water_log_payload()["pending"], {})

    def test_browser_only_last_drink(self):
        fields = self.request()["fields"]
        response = self.request({"date": DAY, "base": fields, "changes": {"water": "", "stopWaterTime": ""}})
        self.assertEqual(response["fields"], {**fields, "water": "", "stopWaterTime": ""})

    def browser_sync(self, entries, expected=None):
        body = {"mode": "preview", "entries": entries}
        if expected is not None:
            body.update(mode="import", expected=expected)
        writes = self.writes
        reply = self.request(body, path=BROWSER_SYNC)
        self.assertTrue(reply["ok"])
        self.assertEqual(self.writes, writes, "Reconciliation must never write to the sheet")
        days = {day["date"]: day for day in reply["days"]}
        self.assertEqual(len(days), len(reply["days"]))
        self.assertEqual(set(days), {item["date"] for item in entries})
        for day in days.values():
            if day["status"] == "ready":
                self.assertRegex(day["token"], r"^[a-f0-9]{64}$")
        return days

    def test_browser_sync_requires_admin_and_valid_original_records(self):
        body = {"mode": "preview", "entries": [BROWSER_DRINK]}
        for key, status in ((None, 401), ("wrong", 401), (PAIRED, 403)):
            self.request(body, path=BROWSER_SYNC, key=key, status=status)
        self.request(body, path=BROWSER_SYNC, headers=[HEADER + ": wrong"], status=401)
        self.request(b" " * 16385, path=BROWSER_SYNC, status=413)
        for invalid in (b'null', {"mode": "replace", "entries": []}, {**body, "entries": []},
                        {**body, "entries": [BROWSER_DRINK] * 2}, {**body, "mode": "import"},
                        {**body, "mode": "import", "expected": {DAY: "not-a-token"}}):
            self.request(invalid, path=BROWSER_SYNC, status=400)
        for bad in ({"id": "test-id"}, {"id": "water-1797465600000-xyz"}, {"id": "../water"},
                    {"createdAt": "not-a-timestamp"}, {"source": "site"}, {"synced": True},
                    {"date": "2026-02-29"}, {"time": "2:05"}, {"time": "24:00"},
                    *({"amountMl": v} for v in (False, 0, 1.2, "450", 5001))):
            with self.subTest(invalid=bad):
                self.request({**body, "entries": [{**BROWSER_DRINK, **bad}]}, path=BROWSER_SYNC, status=400)
        self.assertEqual(self.reads + self.writes, 0)
        self.assertFalse(API.WATER_LOG_DATA_PATH.exists())

    def test_browser_sync_reconciles_calendar_groups_without_changing_either_day(self):
        existing = self.request(DRINK, path=WATER, key=PAIRED)["entry"]
        self.row["stopWaterTime"] = "Sat Dec 30 1899 14:05:00 GMT-0500 (Eastern Standard Time)"
        self.rows[NEXT_DAY] = {"date": NEXT_DAY, "water": "75", "stopWaterTime": "12:01 AM"}
        # Two backdated drinks, one existing phone event, and a drink before
        # 06:00 the following morning. Sheet totals follow the calendar date.
        first = {**BROWSER_DRINK, "amountMl": 250}
        early = {**BROWSER_DRINK, "id": "water-1797465600001-abcdef1234567", "time": "05:59",
                 "amountMl": 200, "createdAt": "2026-12-17T00:00:00.001Z"}
        tomorrow = {**BROWSER_DRINK, "id": "water-1797465600002-fe30123456789", "date": NEXT_DAY,
                    "time": "00:01", "amountMl": 75, "createdAt": "2026-12-17T00:00:00.002Z"}
        items = [first, tomorrow, early]
        before = API.WATER_LOG_DATA_PATH.read_bytes()
        rows = json.dumps(self.rows)
        self.reads = 0
        preview = self.browser_sync(items)
        self.assertEqual(self.reads, 1)
        self.assertEqual(API.WATER_LOG_DATA_PATH.read_bytes(), before)
        self.assertEqual({day: (r["status"], r["count"]) for day, r in preview.items()},
                         {DAY: ("ready", 2), NEXT_DAY: ("ready", 1)})
        expected = {day: r["token"] for day, r in preview.items()}
        imported = self.browser_sync(items, expected)
        self.assertEqual(self.reads, 2)
        self.assertEqual({r["status"] for r in imported.values()}, {"imported"})
        history = self.request(path=WATER, key=PAIRED)
        self.assertFalse(history.get("retiredBrowserIds", []))
        saved = {e["id"]: e for e in history["entries"]}
        self.assertEqual(len(history["entries"]), 4)
        self.assertEqual(saved[existing["id"]], existing)
        for item in items:
            entry = saved[item["id"]]
            self.assertEqual({k: entry[k] for k in item}, item)
            self.assertRegex(entry["revision"], r"^[a-f0-9]{64}$")
        for tokens in (expected, None):
            replay = self.browser_sync(items, tokens)
            self.assertEqual({r["status"] for r in replay.values()}, {"known"})
        self.assertEqual(self.request(path=WATER)["entries"], history["entries"])
        self.assertEqual(json.dumps(self.rows), rows)

    def test_browser_sync_review_mismatch_or_missing_day(self):
        for water, stop in ((449, "14:05"), (450, "invalid"), ("0.45", "14:05"), ("", ""), (0, "")):
            with self.subTest(water=water, stop=stop):
                self.row.update(water=water, stopWaterTime=stop)
                self.assertEqual(self.browser_sync([BROWSER_DRINK])[DAY]["status"], "review")
        self.row.update(water=450, stopWaterTime="14:05")
        self.rows[NEXT_DAY] = dict(self.row)  # Two worksheet rows claim the same calendar date.
        self.assertEqual(self.browser_sync([BROWSER_DRINK])[DAY]["status"], "review")
        del self.rows[NEXT_DAY]
        self.row = None
        self.assertEqual(self.browser_sync([BROWSER_DRINK])[DAY]["status"], "review")
        self.assertFalse(API.WATER_LOG_DATA_PATH.exists())

    def test_browser_sync_keeps_untimed_water_after_moving_last_drink(self):
        self.row.update(water=850, stopWaterTime="5:30 PM")
        self.rows[NEXT_DAY] = None
        items = [BROWSER_DRINK]
        ready = self.browser_sync(items)[DAY]
        self.assertEqual((ready["savedMl"], ready["itemizedMl"], ready["savedStop"], ready["lastDrink"]),
                         (850, 450, "17:30", "14:05"))
        token = {DAY: ready["token"]}
        self.row["stopWaterTime"] = "5:35 PM"
        self.assertEqual(self.browser_sync(items, token)[DAY]["status"], "review")
        self.row["stopWaterTime"] = "5:30 PM"
        self.assertEqual(self.browser_sync(items, token)[DAY]["status"], "imported")
        self.assert_balance(DAY, "850", "17:30")
        original, = self.request(path=WATER, key=PAIRED)["entries"]
        self.move_drink(original, amountMl=450, time="14:05")
        self.assert_balance(DAY, "400", "17:30")
        self.assert_balance(NEXT_DAY, "450", "14:05")

    def test_browser_sync_distinct_stop_and_ambiguous_duplicate(self):
        items = [BROWSER_DRINK]
        self.row.update(stopWaterTime="1:50 PM")
        ready = self.browser_sync(items)[DAY]
        self.assertEqual(self.browser_sync(items, {DAY: ready["token"]})[DAY]["status"], "imported")
        self.assert_balance(DAY, "450", "13:50")
        self.row["water"] = 900
        duplicate = {**BROWSER_DRINK, "id": "water-1797465600000-123456789abcd"}
        self.assertEqual(self.browser_sync([duplicate])[DAY]["reason"], "possible_duplicate")
        self.assertEqual(self.writes, 0)
        self.assertEqual(len(self.request(path=WATER, key=PAIRED)["entries"]), 1)

    def test_browser_sync_rechecks_worksheet_and_previewed_records(self):
        items = [BROWSER_DRINK]
        expected = {DAY: self.browser_sync(items)[DAY]["token"]}
        self.row["water"] = 500
        self.assertEqual(self.browser_sync(items, expected)[DAY]["status"], "review")
        self.row["water"] = 450
        self.assertEqual(self.browser_sync(items, {DAY: "f"*64})[DAY]["status"], "review")
        swapped = {**BROWSER_DRINK, "id": "water-1797465600000-123456789abcd"}
        self.assertEqual(self.browser_sync([swapped], expected)[DAY]["status"], "review")
        self.assertEqual(self.request(path=WATER)["entries"], [])
        # The other entry on this day can change without altering either
        # calendar total or stop time. It must still invalidate the preview.
        other = self.request(DRINK, path=WATER)["entry"]
        expected = {DAY: self.browser_sync(items)[DAY]["token"]}
        self.request({"time": "11:25", "amountMl": 150}, path=WATER + "/" + other["id"],
                     verb="PUT", headers=tag(other), key=PAIRED)
        self.assert_balance(DAY, "600", "14:05")
        self.assertEqual(self.browser_sync(items, expected)[DAY]["status"], "review")
        self.assertEqual(len(self.request(path=WATER)["entries"]), 1)

    def test_browser_water_repeat_needs_separate_choice_and_keeps_copy(self):
        self.row["water"] = 500
        keep = {**BROWSER_DRINK, "amountMl": 250}
        duplicate = {**keep, "id": "water-1797465600001-cafe", "createdAt": "2026-12-17T00:00:00.001Z"}
        other = {**keep, "id": "water-1797465600002-beef", "time": "14:01"}
        items = [duplicate, other, keep]
        preview = self.browser_sync(items)[DAY]
        self.assertEqual((preview["status"], preview["reason"], preview["copyId"], preview["keepId"]),
                         ("review", "repeated_pair", duplicate["id"], keep["id"]))
        tokens = {DAY: preview["token"]}
        self.assertEqual(self.browser_sync(items, tokens)[DAY]["status"], "review")
        combine = {"mode": "combine", "entries": items, "expected": tokens}
        self.row["water"] = 750  # Both events really could have happened.
        self.assertEqual(self.browser_sync(items)[DAY]["status"], "ready")
        self.assertEqual(self.request(combine, path=BROWSER_SYNC)["days"][0]["status"], "review")
        self.row["water"] = 500
        self.assertEqual(self.request({**combine, "expected": {DAY: "0"*64}}, path=BROWSER_SYNC)["days"][0]["status"], "review")
        self.assertEqual(self.request(path=WATER)["entries"], [])
        self.assertEqual(self.request(combine, path=BROWSER_SYNC)["days"][0]["status"], "imported")
        self.assertEqual(self.request(combine, path=BROWSER_SYNC)["days"][0]["status"], "known")
        self.assertEqual(self.writes, 0)
        result = self.request(path=WATER, key=PAIRED)
        self.assertEqual(result["retiredBrowserIds"], [duplicate["id"]])
        self.assertEqual([e["id"] for e in result["entries"]], [other["id"], keep["id"]])
        archive = API.load_water_log_payload()["browserCopies"][duplicate["id"]]
        self.assertEqual(archive, {"entry": {**duplicate, "source": "site"}, "keptId": keep["id"]})
        self.assertNotIn("browserCopies", result)
        self.request(duplicate, path=WATER, status=409)
        self.rows[NEXT_DAY] = None
        self.move_drink(result["entries"][1], amountMl=250, time="14:05")
        self.assert_balance(DAY, "250", "14:01")
        self.assert_balance(NEXT_DAY, "250", "14:05")
        self.assertEqual(self.request(combine, path=BROWSER_SYNC)["days"][0]["status"], "known")
        self.assertEqual(len(self.request(path=WATER)["entries"]), 2)

    def test_browser_water_ambiguous_repeats_never_combined(self):
        self.row["water"] = 500
        items = [{**BROWSER_DRINK, "id": f"water-1797465600000-face{i}", "amountMl": 250} for i in range(4)]
        self.assertEqual(self.browser_sync(items[:3])[DAY]["reason"], "amount_mismatch")
        for e in items[2:]:
            e["time"] = "09:00"
        self.assertEqual(self.browser_sync(items)[DAY]["reason"], "amount_mismatch")
        self.row["water"] = 490
        self.assertEqual(self.browser_sync(items[:3])[DAY]["reason"], "amount_mismatch")
        self.assertFalse(API.WATER_LOG_DATA_PATH.exists())

    def test_browser_sync_keeps_pending_water_operations_untouched(self):
        expected = {DAY: self.browser_sync([BROWSER_DRINK])[DAY]["token"]}
        self.fail = "before"
        self.request(DRINK, path=WATER, status=502)
        self.fail = None
        before = API.WATER_LOG_DATA_PATH.read_bytes()
        for tokens in (None, expected):
            self.assertEqual(self.browser_sync([BROWSER_DRINK], tokens)[DAY]["status"], "review")
        self.assertEqual(API.WATER_LOG_DATA_PATH.read_bytes(), before)
        # A destination-only write must not be completed by this read-only
        # sheet operation, even though the original row still looks exact.
        original = self.request(DRINK, path=WATER)["entry"]
        self.rows[NEXT_DAY] = None
        self.fail = ("after", NEXT_DAY)
        self.move_drink(original, status=502)
        self.fail = None
        before = API.WATER_LOG_DATA_PATH.read_bytes()
        self.assertEqual(self.browser_sync([BROWSER_DRINK])[DAY]["status"], "review")
        self.assertEqual(API.WATER_LOG_DATA_PATH.read_bytes(), before)

    def test_browser_sync_checks_ids_across_dates_and_rejects_partial_groups(self):
        items = [BROWSER_DRINK]
        expected = {DAY: self.browser_sync(items)[DAY]["token"]}
        self.rows[NEXT_DAY] = None
        elsewhere = {**BROWSER_DRINK, "date": NEXT_DAY, "source": "site"}
        self.fail = "after"
        self.request(elsewhere, path=WATER, status=502)
        self.fail = None
        before = API.WATER_LOG_DATA_PATH.read_bytes()
        self.assertEqual(self.browser_sync(items, expected)[DAY]["status"], "review")
        self.assertEqual(API.WATER_LOG_DATA_PATH.read_bytes(), before)
        saved = self.request(elsewhere, path=WATER)["entry"]
        self.assertEqual(self.browser_sync(items, expected)[DAY]["status"], "known")
        # Even a matching balance cannot justify accepting half a group
        # when another ID in it was already confirmed on a different date.
        other = {**BROWSER_DRINK, "id": "water-1797465600000-cafe", "amountMl": 100}
        self.row["water"] = 550
        self.assertEqual(self.browser_sync(items + [other])[DAY]["status"], "review")
        self.assertEqual(self.request(path=WATER)["entries"], [saved])

    def test_browser_sync_cannot_replay_after_phone_move_or_delete(self):
        items = [BROWSER_DRINK]
        expected = {DAY: self.browser_sync(items)[DAY]["token"]}
        self.assertEqual(self.browser_sync(items, expected)[DAY]["status"], "imported")
        original, = self.request(path=WATER, key=PAIRED)["entries"]
        self.rows[NEXT_DAY] = None
        moved = self.move_drink(original, amountMl=325, time="05:54")["entry"]
        self.assertEqual(moved["id"], original["id"])
        self.assertNotEqual(moved["revision"], original["revision"])
        self.assert_balance(DAY, "", "")
        self.assert_balance(NEXT_DAY, "325", "05:54")
        self.assertEqual(self.browser_sync(items, expected)[DAY]["status"], "known")
        self.assertEqual(self.request(path=WATER)["entries"], [moved])
        endpoint = WATER + "/" + moved["id"]
        self.request(path=endpoint, verb="DELETE", headers=tag(original), key=PAIRED, status=412)
        self.request(path=endpoint, verb="DELETE", headers=tag(moved), key=PAIRED)
        self.assert_balance(NEXT_DAY, "", "")
        # A different manual total now looks exactly like the original day.
        # A second browser must not resurrect the event even in this case.
        self.row.update(water=450, stopWaterTime="2:05 PM")
        writes = self.writes
        for tokens in (None, expected):
            self.assertEqual(self.browser_sync(items, tokens)[DAY]["status"], "known")
        self.request(BROWSER_DRINK, path=WATER, status=409)
        self.assertEqual(self.writes, writes)
        history = self.request(path=WATER)
        self.assertEqual(history["entries"], [])
        self.assertEqual(history["retiredBrowserIds"], [original["id"]])

    def test_browser_sync_duplicate_post_after_lost_delete_reply(self):
        items = [BROWSER_DRINK]
        expected = {DAY: self.browser_sync(items)[DAY]["token"]}
        self.browser_sync(items, expected)
        original, = self.request(path=WATER)["entries"]
        self.request(BROWSER_DRINK, path=WATER, status=409)
        self.fail = "after"
        self.request(path=WATER + "/" + original["id"], verb="DELETE", headers=tag(original),
                     key=PAIRED, status=502)
        self.fail = None
        self.assertEqual((self.row["water"], self.row["stopWaterTime"]), ("", ""))
        # A stale POST cannot re-add an imported ID, even while deletion is
        # pending. A conditional retry settles the lost reply without writing.
        self.request(BROWSER_DRINK, path=WATER, status=409)
        self.assertEqual(self.browser_sync(items, expected)[DAY]["status"], "review")
        self.request(path=WATER + "/" + original["id"], verb="DELETE", headers=tag(original),
                     key=PAIRED, status=412)
        self.assertEqual(self.writes, 1)
        history = self.request(path=WATER)
        self.assertEqual(history["entries"], [])
        self.assertEqual(history["retiredBrowserIds"], [original["id"]])

    def test_water_total_cannot_erase_itemized_volume(self):
        self.request(DRINK, path=WATER)
        for value in ("", "0", "149"):
            payload = {"date": DAY, "base": {"water": "600"}, "changes": {"water": value}}
            self.assertEqual(self.request(payload, status=422)["error"], "water_below_entries")
        self.assertEqual(self.writes, 1)
        self.assertEqual(self.row["water"], "600")
        self.request({"date": DAY, "base": {"water": "600"}, "changes": {"water": "150"}})
        self.assertEqual(self.row["water"], "150")
        history = self.request(path=WATER)
        self.assertEqual(history.pop("retiredBrowserIds", []), [])
        self.assertEqual(set(history), {"entries", "updatedAt"})
        self.assertEqual(len(history["entries"]), 1)

    def test_unreadable_history_is_not_overwritten(self):
        for path, store, body, status in [
            (WATER, API.WATER_LOG_DATA_PATH, DRINK, 502),
            (URINE, API.URINE_LOG_DATA_PATH, {"volumeMl": 150}, 503),
        ]:
            store.write_text('{"entries": [')
            self.request(path=path, status=503)
            self.request(body, path=path, status=status)
            self.assertEqual(store.read_text(), '{"entries": [')
        self.assertEqual(self.reads, 0)

    def test_water_interrupted_write_retry(self):
        self.fail = "before"
        self.request(DRINK, path=WATER, status=502)
        self.assertEqual(self.request(path=WATER)["entries"], [])
        self.fail = "after"
        self.request(DRINK, path=WATER, status=502)
        history = self.request(path=WATER)
        self.assertEqual(history.pop("retiredBrowserIds", []), [])
        self.assertEqual(set(history), {"entries", "updatedAt"})
        self.assertEqual(history["entries"], [])
        self.fail = None
        self.assertEqual(self.request(DRINK, path=WATER)["totalMl"], 600)
        self.assertEqual(len(self.request(path=WATER)["entries"]), 1)
        self.assertEqual(self.writes, 2)
        self.assertEqual(self.row["water"], "600")

    def test_parallel_hydration_and_daily(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            actions = [
                pool.submit(self.request, DRINK, path=WATER),
                pool.submit(self.request, {**DRINK, "id": "other", "time": "15:00"}, path=WATER),
                pool.submit(self.request, DRINK, path=WATER),
                pool.submit(self.request, {"date": DAY, "base": {"workout": "NA"}, "changes": {"workout": "Yes"}})
            ]
            for action in actions:
                self.assertTrue(action.result()["ok"])
        self.assertEqual((self.row["water"], self.row["workout"], self.row["stopWaterTime"]), ("750", "Yes", "3:00 PM"))
        self.assertEqual(len(self.request(path=WATER)["entries"]), 2)
        self.assertEqual(self.writes, 3)
        event = {"id": "visit", "date": DAY, "time": "00:30", "volumeMl": 250}
        self.assertEqual(self.request(event, path=URINE), self.request(event, path=URINE))
        self.assertEqual(len(self.request(path=URINE)["entries"]), 1)


if __name__ == "__main__":
    unittest.main()
