#!/usr/bin/env python3
"""Exercise phone and browser requests against a private temporary time store."""
import concurrent.futures
import http.client
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("personal_api", ROOT / "server/vocabulary_api.py")
API = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(API)
WEB = "/api/time-entries"
PHONE = WEB + "/tracker"
HISTORY = PHONE + "/history"
DAY = "2026-12-14"
KEY = "test-key"


def switch(revision, task="read", group="home"):
    return {"action": "switch", "listId": group, "taskId": task, "revision": revision}


class Handler(API.Handler):
    def setup(self):
        self.rfile, self.wfile = self.request

    def finish(self):
        pass

    def log_message(self, *args):
        pass


class TrackerCase(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.store = Path(directory.name) / "entries.json"
        self.catalog = Path(directory.name) / "tasks.json"
        settings = patch.multiple(API, TIME_ENTRIES_DATA_PATH=self.store, TIME_TASK_CATALOG_PATH=self.catalog,
                                  TIME_ENTRIES_ADMIN_KEY=KEY, utc_iso_now=lambda: self.now)
        settings.start()
        self.addCleanup(settings.stop)
        self.now = "2026-12-15T12:00:00.000Z"
        self.catalog.write_text(json.dumps({"entries": [
            {"listId": "home", "listName": "Personal", "taskId": "read", "taskName": "Read", "notes": "secret"},
            {"listId": "work", "listName": "Business", "taskId": "read", "taskName": "Read", "department": "Sales"},
            {"listId": "home", "listName": "Personal", "taskId": "sleep", "taskName": "🛏️ Sleep"},
            {"listId": "home", "listName": "Personal", "taskId": "rest", "taskName": "Take a break"},
        ]}))

    def test_daily_routine_midnight(self):
        base = dict(priority="🌱 Routine_Work", recurrence="daily", dueDate=DAY, dueTime="21:10", status="todo")
        rows = {"home|||" + str(i): dict(base, **patch) for i, patch in enumerate([
            {}, dict(priority="🌱 Routine_Life", dueDateManualHold=DAY), dict(priority="Must_Work"),
            dict(priority="Downtime"), dict(recurrence="weekly"), dict(dueDate="2026-12-15"),
            dict(dueDate=""), dict(status="done"), dict(recurrence="none"),
            dict(taskName="Sleep"), dict(taskName="🛏️ SLEEP", priority="🌱 Routine_Life")])}
        rows["home|||sleep"] = dict(base, priority="🌱 Routine_Life")
        self.request(switch("initial"))
        raw = json.loads(self.store.read_text())
        raw["taskOverrides"] = rows
        self.store.write_text(json.dumps(raw))
        today = API.datetime.fromisoformat(self.now.replace("Z", "+00:00")).date()
        API.complete_daily_routines(today)
        saved = json.loads(self.store.read_text())
        for key, row in rows.items():
            expected = row.copy()
            if key in ("home|||0", "home|||1"):
                expected.update(autoDoneDate=DAY, dueDate="2026-12-15", dueDateManaged=True,
                                dueDateManualHold="", updatedAt=self.now)
            self.assertEqual(saved["taskOverrides"][key], expected)
        for field in ("entries", "activeEntry"):
            self.assertEqual(saved[field], raw[field])
        self.assertNotEqual(saved["trackerRevision"], raw["trackerRevision"])
        API.complete_daily_routines(today)
        self.assertEqual(json.loads(self.store.read_text()), saved)

    def test_short_break_resets_desk_clock(self):
        self.catalog.write_text(self.catalog.read_text().replace("Take a break", "🏖️ Break"))
        work = self.request(switch(self.request()["revision"]))
        self.now = "2026-12-15T12:20:00.000Z"
        rest = self.request(switch(work["revision"], task="rest"))
        self.assertEqual(self.request(path=WEB)["activeEntry"]["deskSessionStart"], self.now)
        self.now = "2026-12-15T12:22:00.000Z"
        self.request(switch(rest["revision"]))
        self.assertEqual(self.request(path=WEB)["activeEntry"]["deskSessionStart"], self.now)

    def request(self, body=None, *, path=PHONE, status=200, key=KEY, headers=(), content_type="application/json"):
        verb = "POST" if body is not None else "GET"
        lines = [f"{verb} {path} HTTP/1.1", "Host: localhost", *headers]
        if key is not None:
            lines.append(f"X-Time-Tracking-Admin-Key: {key}")
        data = b""
        if body is not None:
            data = body if isinstance(body, bytes) else json.dumps(body).encode()
            lines.extend((f"Content-Type: {content_type}", f"Content-Length: {len(data)}"))
        source = io.BytesIO(("\r\n".join(lines) + "\r\n\r\n").encode() + data)
        output = io.BytesIO()
        Handler((source, output), ("127.0.0.1", 0), None)
        output.seek(0)
        response = http.client.HTTPResponse(SimpleNamespace(makefile=lambda mode: output))
        response.begin()
        self.assertEqual(response.getheader("Cache-Control"), "no-store")
        self.assertIn(response.status, status if isinstance(status, tuple) else (status,))
        self.etag = response.getheader("ETag")
        return json.loads(response.read()) if response.status != 304 else None


class TrackerTests(TrackerCase):
    def test_second_stop_cannot_stretch_completed_timer(self):
        first = dict(id="native-original", listId="work", taskId="read", taskName="Read",
                     start="2026-10-29T10:11:00.000Z", stop="2026-10-29T11:00:00.000Z",
                     updatedAt="2026-11-07T12:00:00.000Z", durationMs=49 * 60000)
        later = dict(first, id="native-next", start=first["stop"], stop="2026-10-29T11:01:00Z",
                     durationMs=60000)
        saved = self.request({"entries": [first, later]}, path=WEB)["payload"]
        before = self.store.read_bytes()
        for extra in ({}, {"appendEntriesOnly": True}):
            for stop in ("2026-11-15T16:50:19.491Z", "2026-12-15T01:00:35.451Z"):
                replay = dict(first, stop=stop, updatedAt=stop,
                              durationMs=API.iso_timestamp_ms(stop) - API.iso_timestamp_ms(first["start"]))
                request = dict(saved, entries=[replay], activeEntry=dict(later, id="native-new", start=stop), **extra)
                conflict = self.request(request, path=WEB, status=409)
                self.assertEqual(conflict["rejectedTimerId"], first["id"])
                self.assertEqual(before, self.store.read_bytes())
        # Even with a fresh ID, a cached completion spanning saved rows is invalid.
        for extra in ({}, {"appendEntriesOnly": True}, {"restoreMissingHistory": True}):
            duplicate = dict(replay, id="native-duplicate")
            self.request(dict(saved, entries=[duplicate], **extra), path=WEB, status=409)
            self.assertEqual(before, self.store.read_bytes())
        # An ordinary user correction in a free interval must still work.
        shorter = dict(first, stop="2026-10-29T10:59:00Z", updatedAt=self.now, durationMs=48*60000)
        edited = self.request(dict(saved, entries=[shorter], appendEntriesOnly=True), path=WEB)["payload"]
        self.assertEqual(edited["entries"][0]["durationMs"], 48*60000)
        # An automatic re-close must fail even when it would fit into an empty gap.
        repeated = dict(later, stop=self.now, updatedAt=self.now)
        self.request(dict(saved, entries=[repeated]), path=WEB, status=409)

    def test_cached_active_timer_and_deleted_entry_replays(self):
        original = dict(id="native-ended", listId="home", taskId="read", taskName="Read",
                        start="2026-12-14T14:00:00Z", stop="2026-12-14T14:10:00Z", durationMs=600000)
        saved = self.request({"entries": [original]}, path=WEB)["payload"]
        self.request(dict(saved, activeEntry=original), path=WEB, status=409)
        self.request(dict(saved, activeEntry=dict(original, id="native-old")), path=WEB, status=409)
        next_timer = dict(original, id="native-on-time", start=original["stop"])
        live = self.request(dict(saved, activeEntry=next_timer), path=WEB)["payload"]
        removed = self.request(dict(live, entries=[], deletedEntryKeys=["id:native-ended"]), path=WEB)["payload"]
        self.assertNotEqual(live["trackerRevision"], removed["trackerRevision"])
        self.assertEqual(live["activeEntry"], removed["activeEntry"])
        self.request(live, path=WEB, status=409)
        self.request(dict(removed, activeEntry=original), path=WEB, status=409)
        self.request(dict(removed, entries=[original], appendEntriesOnly=True), path=WEB)
        self.assertEqual(self.request(path=WEB)["entries"], [])
        self.assertEqual(self.request()["activeEntry"]["id"], next_timer["id"])

    def test_legacy_active_crossing_saved_history_cannot_close_on_phone_or_voice(self):
        saved = dict(id="native-ended", listId="home", taskId="read", taskName="Read",
                     start="2026-12-14T14:00:00Z", stop="2026-12-14T14:10:00Z", durationMs=600000)
        for key in ("native-ended", "native-stale"):
            running = dict(saved, id=key, start="2026-12-13T12:00:00Z", stop="", durationMs=0)
            self.store.write_text(json.dumps({"entries": [saved], "activeEntry": running}))
            original = self.store.read_bytes()
            status, result = API.apply_time_voice_command({"action": "stop"})
            self.assertEqual((status, result["error"]), (409, "tracker_conflict"))
            self.request(switch(self.request()["revision"], "rest"), status=409)
            self.assertEqual(original, self.store.read_bytes())

    def test_push_lifecycle(self):
        spec = importlib.util.spec_from_file_location("timer_push", ROOT / "server/timer_push.py")
        push = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(push)
        calls = []
        device = "b" * 36
        prefix = "push." + device
        key = prefix + "." + API.hmac.new(KEY.encode(), prefix.encode(), "sha256").hexdigest()
        registration = dict(action="registerPush", device=device, environment="sandbox", startToken="ab"*40)
        self.request(registration, key=key, status=503)
        worker = push.Delivery(self.store.with_name("devices.json"), API.atomic_write, lambda: self.request(),
                               lambda env, token, aps: calls.append((env, token, aps)) or "ok", KEY)
        def drain(now):
            worker.deliver(device, worker.devices[device], push.content(worker.snapshot()), now)

        with patch.object(API, "timer_delivery", worker):
            self.request(registration, key=key)
            self.request(key=key, status=401)
            self.request(switch("initial"), key=key, status=401)
            self.request(dict(registration, device="a"*36), key=key, status=401)
            self.request(dict(registration, startToken="bad"), key=key, status=400)
            worker.wake.clear()
            self.request(switch("initial"))
            self.assertTrue(worker.wake.is_set())
            drain(100)
            drain(101)
            self.assertEqual(len(calls), 1)
            self.assertEqual(calls[0][2]["event"], "start")
            self.assertEqual(calls[0][2]["content-state"]["start"], 819028800)
            self.request(dict(registration, activityToken="cd"*40), key=key)
            drain(102)
            web = self.request(path=WEB)
            web["activeEntry"].update(taskId="rest", taskName="Take a break", notes="secret")
            self.request(web, path=WEB)
            drain(103)
            drain(104)
            self.assertEqual(len(calls), 3)
            env, token, aps = calls[-1]
            self.assertEqual((env, token, aps["event"]), ("sandbox", "cd"*40, "update"))
            self.assertEqual(aps["content-state"]["task"]["taskName"], "Take a break")
            self.assertNotIn("secret", str(calls))
            self.assertEqual(aps["content-state"]["revision"], self.request()["revision"])
            web = self.request(path=WEB)
            web["activeEntry"] = None
            self.request(web, path=WEB)
            with patch.object(worker, "send", return_value="retry"):
                drain(105)
            drain(106)
            self.assertEqual(calls[-1][2]["event"], "end")
            self.assertLess(calls[-1][2]["dismissal-date"], 106)
            self.assertNotIn("activityToken", worker.devices[device])
            self.request(dict(action="unregisterPush", device=device), key=key)
            self.assertEqual(json.loads(worker.path.read_text()), {})


    def test_auth_validation_and_corrupt_store(self):
        for body in (None, switch("initial")):
            self.request(body, key=None, status=401)
            self.request(body, key="wrong", status=401)
            self.request(body, headers=["X-Time-Tracking-Admin-Key: test-key"], status=401)
            with patch.object(API, "TIME_ENTRIES_ADMIN_KEY", ""):
                self.request(body, status=503)
        for invalid in ([], {}, b'{"action":"stop","revision":"a","revision":"b"}',
                        {"action": "stop"}, {**switch("initial"), "entries": []}, switch("initial", ""),
                        switch("initial", []), {"action": "delete", "revision": "initial"}):
            self.request(invalid, status=400)
        self.request(switch("initial"), content_type="text/plain", status=415)
        self.request(b"x" * 4097, status=413)
        self.request(switch("initial", "missing"), status=409)
        self.assertFalse(self.store.exists())
        for damaged in (b"broken", b"null", b"{}", b'{"entries":[],"activeEntry":{}}'):
            self.store.write_bytes(damaged)
            self.request(status=503)
            self.request(switch("initial"), status=503)
            self.assertEqual(self.store.read_bytes(), damaged)

    def test_switch_stop_idempotence_and_etags(self):
        initial = self.request()
        etag = self.etag
        self.assertTrue(etag)
        self.assertNotIn("secret", json.dumps(initial))
        self.request(headers=["If-None-Match: " + etag], status=304)
        start = switch(initial["revision"])
        first = self.request(start)
        self.assertEqual(self.request(headers=["If-None-Match: " + etag]), first)
        self.assertNotEqual(self.etag, etag)
        self.assertEqual(self.request(path=PHONE + "?revisionOnly=1"), {"ok": True, "revision": first["revision"]})
        self.assertEqual(self.request(path=WEB)["activeEntry"]["notes"], "")
        self.assertEqual(self.request(switch(first["revision"])), first)
        self.now = "2026-12-15T12:05:00.000Z"
        change = switch(first["revision"], group="work")
        second = self.request(change)
        self.assertEqual(second["activeEntry"]["listName"], "Business")
        self.assertEqual(second["recentTasks"][0]["listId"], "home")
        before = self.store.read_bytes()
        conflict = self.request(change, status=409)
        self.assertFalse(conflict["ok"])
        self.assertEqual(conflict["error"], "tracker_conflict")
        self.assertEqual(conflict["activeEntry"], second["activeEntry"])
        self.assertEqual(before, self.store.read_bytes())
        stored = self.request(path=WEB)
        self.assertEqual(stored["activeEntry"]["deskSessionStart"], first["activeEntry"]["start"])
        self.assertEqual(stored["activeEntry"]["department"], "Sales")
        self.assertFalse(stored["activeEntry"]["alarmMuted"])
        self.assertEqual(stored["entries"][0]["durationMs"], 300000)
        self.assertEqual(stored["entries"][0]["stop"], second["activeEntry"]["start"])
        self.now = "2026-12-15T12:06:00.000Z"
        stop = {"action": "stop", "revision": second["revision"]}
        stopped = self.request(stop)
        self.assertIsNone(stopped["activeEntry"])
        self.request(stop, status=409)
        self.request(start, status=409)  # A lost initial reply must not resurrect the stopped timer.
        self.assertEqual(self.request(), stopped)
        self.assertEqual(len(self.request(path=WEB)["entries"]), 2)

    def test_browser_phone_and_voice_conflicts(self):
        initial = self.request(path=WEB)
        active = self.request(switch(initial["trackerRevision"]))
        self.request(initial, path=WEB, status=409)
        self.request({"entries": []}, path=WEB, status=409)
        current = self.request(path=WEB)
        self.assertEqual(current["activeEntry"]["id"], active["activeEntry"]["id"])
        self.now = "2026-12-15T12:01:00.000Z"
        self.request(switch(active["revision"], "rest"))
        appended = self.request({**current, "appendEntriesOnly": True}, path=WEB)
        self.assertFalse(appended["partialEntries"])
        self.assertEqual(appended["payload"]["entries"][0]["id"], active["activeEntry"]["id"])
        self.assertEqual(appended["payload"]["activeEntry"]["deskSessionStart"], self.now)
        self.assertEqual(appended["payload"]["trackerRevision"], self.request()["revision"])
        # A normal browser edit of the running timer invalidates a stale phone stop.
        edited = appended["payload"]
        edited["activeEntry"]["alarmMuted"] = True
        revised = self.request(edited, path=WEB)["payload"]
        self.request({"action": "stop", "revision": edited["trackerRevision"]}, status=409)
        self.assertEqual(self.request()["revision"], revised["trackerRevision"])
        self.now = "2026-12-15T12:02:00.000Z"
        self.request({"action": "stop"}, path="/api/time-command")
        self.request(revised, path=WEB, status=409)
        self.request(switch(revised["trackerRevision"]), status=409)
        self.assertIsNone(self.request()["activeEntry"])

    def test_concurrent_commands(self):
        revision = self.request()["revision"]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(API.tracker_request, [switch(revision), switch(revision, "rest")]))
        self.assertEqual(sorted(status for status, _ in results), [200, 409])
        self.assertEqual(results[0][1]["activeEntry"], results[1][1]["activeEntry"])
        self.assertEqual(self.request(path=WEB)["entries"], [])

    def test_moved_private_copy_follows_destination_merge_in_search_and_history(self):
        original = {
            "entries": [{"listId": "work", "taskId": "native-task:copy", "taskName": "Copy",
                         "id": "one", "start": "2026-08-01T10:00:00Z", "stop": "2026-08-01T10:01:00Z",
                         "durationMs": 60000}],
            "taskOverrides": {"work|||native-task:copy": {
                "privateTask": True, "listId": "home", "taskName": "Read"}},
            "taskMerges": {"home|||native-task:copy": {"targetKey": "home|||read", "taskName": "Read"}},
        }
        self.store.write_text(json.dumps(original))
        view = self.request()
        self.assertEqual(len(view["tasks"]), 4)
        self.assertEqual(view["recentTasks"][0]["taskId"], "read")
        payload = API.load_time_entries_payload()
        self.assertEqual(API.history_row(original["entries"][0], payload, {})["taskId"], "read")
        stale = self.request(path=WEB)
        stale["taskMerges"] = {}
        self.assertEqual(self.request(stale, path=WEB, status=422)["error"], "duplicate_activity")
        self.assertEqual(json.loads(self.store.read_text()), original)

    def test_duplicate_rename_move_and_creation_blocked_under_write_lock(self):
        key = "home|||native-task:old-name"
        other = "home|||native-task:new-name"
        task = {"privateTask": True, "taskName": "🤖 Run AI_Life", "recurrence": "daily"}
        self.request({"taskOverrides": {key: task, other: dict(task, taskName="Separate")}}, path=WEB)
        before = self.store.read_bytes()
        for changed in (other, "home|||native-task:copy", "work|||native-task:moved"):
            update = dict(task, taskName=" RUN   ai_life ", listId="home", updatedAt=self.now)
            self.request({"appendEntriesOnly": True, "taskOverrides": {changed: update}}, path=WEB, status=422)
            self.assertEqual(self.store.read_bytes(), before)
        self.request({"appendEntriesOnly": True, "taskOverrides": {"work|||native-task:another": task}}, path=WEB)
        self.assertEqual(len([row for row in self.request()["tasks"] if row["taskName"] == task["taskName"]]), 2)

    def test_due_filters(self):
        from datetime import date
        today = date(2026, 12, 19)
        task = {"taskName": "Read", "dueDate": "2026-12-18"}
        self.assertEqual(API.tracker_schedule(task, today, False)["dueDate"], "")
        row = task["_schedule"] = {"recurrence": "daily", "recurringText": ""}
        self.assertEqual(API.tracker_schedule(task, today, True)["dueDate"], "2026-12-19")
        row["dueDateManualHold"] = task["dueDate"]
        self.assertEqual(API.tracker_schedule(task, today, True)["dueDate"], task["dueDate"])
        self.assertEqual(API.tracker_next_due(today, "custom", "Every 1 week on Su"), date(2026, 12, 20))
        self.assertEqual(API.tracker_next_due(today, "custom", "Every 1 month on 21st day"), date(2026, 12, 21))
        self.store.write_text(json.dumps({"entries": [], "taskOverrides": {"home|||read": {
            "dueDate": "2026-12-18", "status": "done", "notes": "secret"}}}))
        result = self.request()
        self.assertNotIn("secret", json.dumps(result))
        read = next(t for t in result["tasks"] if t["listId"] == "home" and t["taskId"] == "read")
        self.assertEqual((read["dueDate"], read["done"]), ("2026-12-18", True))

    def test_private_tasks_aliases_and_unrelated_history(self):
        original = {
            "entries": [{"listId": "work", "taskId": "native-old", "taskName": "Old", "id": "abc",
                         "start": "2026-08-01T10:00:00Z", "stop": "2026-08-01T10:01:00Z",
                         "durationMs": 60000, "notes": "secret", "extra": "keep"}],
            "taskOverrides": {"home|||idea": {"privateTask": True, "taskName": "Idea", "notes": "secret"},
                              "work|||read": {"taskName": "Reports", "priority": "Focus"}},
            "taskMerges": {"work|||native-task:old": {"targetKey": "work|||prior"},
                           "work|||prior": {"targetKey": "home|||idea"}},
            "deletedEntryKeys": ["id:deleted"],
        }
        self.store.write_text(json.dumps(original))
        view = self.request()
        self.assertEqual(len(view["tasks"]), 5)
        self.assertEqual(view["recentTasks"], [{"listId": "home", "listName": "Personal", "taskName": "Idea", "taskId": "idea"}])
        self.assertNotIn("secret", json.dumps(view))
        self.assertIn("Reports", [task["taskName"] for task in view["tasks"]])
        self.request(switch(view["revision"], "idea"))
        result = json.loads(self.store.read_text())
        self.assertEqual(result["activeEntry"]["notes"], "")
        for key, value in original.items():
            self.assertEqual(result[key], value)

    def test_sleep_splits_at_local_midnight_across_dst(self):
        self.now = "2026-03-08T04:45:00.000Z"  # 11:45 PM Eastern
        started = self.request(switch(self.request()["revision"], "sleep"))
        self.now = "2026-03-08T11:00:00.000Z"  # 7 AM after spring forward
        self.request({"action": "stop", "revision": started["revision"]})
        morning, night = self.request(path=WEB)["entries"]
        self.assertEqual(night["id"], started["activeEntry"]["id"])
        self.assertNotEqual(night["id"], morning["id"])
        self.assertEqual(night["durationMs"], 15 * 60 * 1000)
        self.assertEqual(morning["durationMs"], 6 * 60 * 60 * 1000)
        self.assertEqual(night["stop"], morning["start"])
        self.assertEqual(morning["start"], "2026-03-08T05:00:00.000Z")

    def test_restart_historical_task_and_failed_save(self):
        entry = {"listId": "home", "taskId": "walk", "taskName": "Walk", "id": "outdoors",
                 "start": "2026-08-01T10:00:00Z", "stop": "2026-08-01T10:01:00Z",
                 "durationMs": 60000, "notes": "old private comment"}
        self.store.write_text(json.dumps({"entries": [entry]}))
        initial = self.request()
        self.assertNotIn("old private comment", json.dumps(initial))
        started = self.request(switch(initial["revision"], "walk"))
        before = self.store.read_bytes()
        saved = json.loads(before)
        self.assertEqual(saved["activeEntry"]["notes"], "")
        self.assertEqual(saved["entries"], [entry])
        with patch.object(API, "atomic_write", side_effect=OSError):
            self.request({"action": "stop", "revision": started["revision"]}, status=503)
        self.assertEqual(self.store.read_bytes(), before)
        self.assertEqual(self.request(), started)


def manual(**changes):
    return {"action": "add", "id": "manual-" + "a" * 32, "day": DAY, "taskId": "read", "listId": "home",
            "start": DAY + "T14:00:00.000Z", "stop": DAY + "T15:00:00.000Z", **changes}


def edit(row, **changes):
    return {"action": "edit", "day": DAY, **{k: row[k] for k in ("id", "version", "start", "stop")}, **changes}


class HistoryTests(TrackerCase):
    def history(self, day=DAY):
        result = self.request(path=HISTORY + "?day=" + day)
        self.assertTrue(result["ok"])
        self.assertEqual(result["day"], day)
        return result

    def save(self, command, status=200):
        return self.request(command, path=HISTORY, status=status)

    def test_history_authorization_and_strict_input(self):
        for body, path in ((None, HISTORY + "?day=" + DAY), (manual(), HISTORY)):
            self.request(body, path=path, key=None, status=401)
            self.request(body, path=path, key="wrong", status=401)
            self.request(body, path=path, headers=["X-Time-Tracking-Admin-Key: " + KEY], status=401)
            with patch.object(API, "TIME_ENTRIES_ADMIN_KEY", ""):
                self.request(body, path=path, status=503)
        for query in ("", "?day=2026-02-30", "?day=2026-12-1", "?day=" + DAY + "&day=" + DAY,
                      "?day=" + DAY + "&includeNotes=1"):
            self.request(path=HISTORY + query, status=400)
        self.request(manual(), path=HISTORY + "?day=" + DAY, status=400)
        self.request(manual(), path=HISTORY, content_type="text/plain", status=415)
        for command in (manual(action="delete"), manual(notes="replace"), manual(taskId=[]),
                        manual(action="edit"), manual(version="unexpected"), manual(id="running"),
                        b'{"action":"edit",' + json.dumps(manual()).encode()[1:]):
            self.save(command, 400)
        self.save(manual(taskId="missing"), 409)
        self.assertFalse(self.store.exists())
        self.store.write_bytes(b"broken")
        self.request(path=HISTORY + "?day=" + DAY, status=503)
        self.save(manual(), 503)
        self.assertEqual(self.store.read_bytes(), b"broken")

    def test_add_retry_and_website_readback(self):
        before = self.request(path=WEB)
        added = self.save(manual())
        self.assertEqual(added, self.history())
        self.assertIsNone(added["activeStart"])
        row, = added["entries"]
        self.assertEqual(set(row), {"id", "version", "listId", "listName", "taskId", "taskName", "start", "stop"})
        self.assertNotIn("secret", json.dumps(added))
        self.assertEqual(row["id"], manual()["id"])
        self.assertTrue(row["version"])
        saved = self.store.read_bytes()
        self.assertEqual(self.save(manual()), added)  # Lost acknowledgement.
        self.save(manual(stop=DAY + "T15:30:00.000Z"), 409)
        self.save(manual(id="manual-" + "b" * 32), 422)
        self.assertEqual(self.store.read_bytes(), saved)
        web = self.request(path=WEB)
        entry, = web["entries"]
        self.assertEqual((entry["durationMs"], entry["notes"]), (3600000, ""))
        self.assertNotEqual(web["trackerRevision"], before["trackerRevision"])
        self.assertEqual(self.request(path=PHONE + "?revisionOnly=1")["revision"], web["trackerRevision"])
        self.request(before, path=WEB, status=409)

    def test_edit_preserves_metadata_and_running_timer(self):
        prior = {"id": "other", "start": "2025-10-01T11:00:00Z", "stop": "2025-10-01T11:01:00Z",
                 "durationMs": 60000, "taskName": "Earlier", "listId": "home", "extra": "secret"}
        target = {**prior, "id": "original", "taskName": "Read", "taskId": "read", "notes": "secret",
                  "start": manual()["start"], "stop": manual()["stop"], "durationMs": 3600000}
        running = {**target, "id": "live", "start": DAY + "T16:00:00.000Z", "stop": "", "durationMs": 0}
        untouched = {"activeEntry": running, "deletedEntryKeys": ["id:old"], "extra": "secret",
                     "taskOverrides": {"work|||read": {"taskName": "Reports", "notes": "secret"}}}
        self.store.write_text(json.dumps({"entries": [prior, target], **untouched}))
        day = self.history()
        self.assertEqual(day["activeStart"], running["start"])
        self.assertNotIn("secret", json.dumps(day))
        row, = day["entries"]
        before = self.request(path=WEB)
        request = edit(row, start=DAY + "T14:30:00.125Z")
        with patch.object(API, "atomic_write", side_effect=OSError):
            self.save(request, 503)
        self.assertEqual(self.history(), day)
        updated, = self.save(request)["entries"]
        self.assertNotEqual(row["version"], updated["version"])
        self.assertEqual(updated["id"], row["id"])
        self.assertEqual(updated["taskId"], row["taskId"])
        self.assertNotEqual(self.request(path=PHONE + "?revisionOnly=1")["revision"], before["trackerRevision"])
        # Exact boundary with the live timer is valid. The new task is resolved from server metadata.
        moved = self.save(edit(updated, stop=running["start"], listId="work", taskId="read"))
        self.assertEqual(moved["entries"][0]["taskName"], "Reports")
        saved = json.loads(self.store.read_text())
        for key, value in untouched.items():
            self.assertEqual(saved[key], value)
        self.assertIn(prior, saved["entries"])
        changed = next(e for e in saved["entries"] if e["id"] == target["id"])
        self.assertEqual((changed["notes"], changed["extra"]), ("secret", "secret"))
        self.assertEqual(changed["durationMs"], 5400000 - 125)
        browser_row = next(e for e in self.request(path=WEB)["entries"] if e["id"] == row["id"])
        self.assertEqual(browser_row["listId"], "work")
        self.save(edit(moved["entries"][0], stop=DAY + "T16:00:00.001Z"), 422)
        self.assertEqual(self.history(), moved)

    def test_conflicting_writers_and_deletion(self):
        row, = self.save(manual())["entries"]
        drafts = [edit(row, stop=DAY + f"T15:{minute}:00.000Z") for minute in ("10", "20")]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            replies = list(pool.map(lambda cmd: self.save(cmd, (200, 409)), drafts))
        winner, = [draft for draft, reply in zip(drafts, replies) if reply["ok"]]
        current, = self.history()["entries"]
        self.assertEqual(current["stop"], winner["stop"])
        stale = edit(current, stop=DAY + "T15:40:00.000Z")
        web = self.request(path=WEB)
        web["entries"][0].update(notes="web change", updatedAt="2026-12-15T12:01:00Z")
        self.request(web, path=WEB)
        self.save(stale, 409)
        self.assertEqual(self.request(path=WEB)["entries"][0]["notes"], "web change")
        self.request({**self.request(path=WEB), "deletedEntryKeys": ["id:" + row["id"]]}, path=WEB)
        self.save(stale, 409)
        self.save(manual(), 409)
        self.assertEqual(self.history()["entries"], [])

    def test_stale_browser_append_cannot_reverse_phone_edit(self):
        # A quick edit and the earlier save can share the same clock tick.
        row, = self.save(manual())["entries"]
        before = self.request(path=WEB)
        changed, = self.save(edit(row, stop=DAY + "T14:55:00.000Z"))["entries"]
        self.request({**before, "appendEntriesOnly": True}, path=WEB)
        self.assertEqual(self.history()["entries"][0]["stop"], changed["stop"])

    def test_moving_an_entry_across_days_while_a_timer_starts(self):
        row, = self.save(manual())["entries"]
        live = self.request(switch(self.request()["revision"], "rest"))["activeEntry"]
        moved = edit(row, start="2026-12-15T09:00:00Z", stop="2026-12-15T10:00:00Z")
        self.assertEqual(self.save(moved)["entries"], [])
        updated, = self.history("2026-12-15")["entries"]
        self.assertEqual(updated["id"], row["id"])
        self.assertEqual(self.request()["activeEntry"], live)

    def test_legacy_entries_can_be_corrected_without_expanding_an_overlap(self):
        entry = {"id": "legacy", "taskName": "Study", "listId": "home", "start": manual()["start"],
                 "stop": manual()["stop"], "durationMs": 3600000}
        other = {**entry, "id": "second", "start": DAY + "T14:45:00Z", "stop": DAY + "T15:45:00Z"}
        self.store.write_text(json.dumps({"entries": [entry, other]}))
        _, row = self.history()["entries"]
        self.assertEqual(row["taskName"], "Study")
        self.save(edit(row, stop=DAY + "T15:01:00Z"), 422)
        _, shorter = self.save(edit(row, stop=DAY + "T14:50:00Z"))["entries"]
        self.assertEqual(shorter["stop"], DAY + "T14:50:00.000Z")
        damaged = json.loads(self.store.read_text())
        damaged["entries"].append(entry)
        self.store.write_text(json.dumps(damaged))
        unchanged = self.store.read_bytes()
        self.save(edit(shorter, stop=DAY + "T14:45:00Z"), 409)
        self.assertEqual(self.store.read_bytes(), unchanged)

    def test_interval_validation_and_boundaries(self):
        for bad in (manual(stop=manual()["start"]), manual(stop=DAY + "T10:00:00Z"),
                    manual(stop="2026-12-15T12:00:01Z"), manual(start=DAY + "T14:00:00")):
            self.save(bad, 422)
        self.save(manual())
        adjacent = manual(id="manual-" + "b" * 32, start=manual()["stop"], stop=DAY + "T16:00:00Z")
        self.save({**adjacent, "start": DAY + "T14:59:59.999Z"}, 422)
        latest, first = self.save(adjacent)["entries"]
        self.assertEqual(latest["id"], adjacent["id"])
        self.save(edit(first, stop=DAY + "T15:00:00.001Z"), 422)
        self.assertEqual(len(self.history()["entries"]), 2)

    def test_eastern_days_and_sleep_across_dst(self):
        sleep = manual(day="2026-03-08", taskId="sleep", start="2026-03-08T04:45:00.000Z",
                       stop="2026-03-08T11:00:00.000Z")
        day = self.save(sleep)
        self.assertEqual(self.save(sleep), day)
        morning, = day["entries"]
        night, = self.history("2026-03-07")["entries"]
        self.assertEqual(night["stop"], "2026-03-08T05:00:00.000Z")
        self.assertEqual(morning["start"], night["stop"])
        self.assertEqual(sorted(e["durationMs"] for e in self.request(path=WEB)["entries"]),
                         [15 * 60000, 6 * 3600000])
        # The autumn clock change gives November 1 a 25th hour. A non-sleep
        # entry crossing midnight must appear in both days with the same ID.
        late = manual(id="manual-" + "c" * 32, day="2026-11-01",
                      start="2026-11-02T04:45:00.000Z", stop="2026-11-02T05:15:00.000Z")
        self.assertEqual(self.save(late)["entries"][0]["id"], late["id"])
        self.assertEqual(self.history("2026-11-02")["entries"], self.history(late["day"])["entries"])


if __name__ == "__main__":
    unittest.main()
