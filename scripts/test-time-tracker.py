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


class TrackerTests(unittest.TestCase):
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
        self.assertEqual(response.status, status)
        self.etag = response.getheader("ETag")
        return json.loads(response.read()) if status != 304 else None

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


if __name__ == "__main__":
    unittest.main()
