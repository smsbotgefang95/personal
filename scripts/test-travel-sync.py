#!/usr/bin/env python3
"""Exercise the real travel handler against a temporary private store."""
import concurrent.futures
import contextlib
import http.client
import importlib.util
import io
import json
import os
import tempfile
import threading
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("personal_api", ROOT / "server/vocabulary_api.py")
API = importlib.util.module_from_spec(SPEC)
ADMIN = "testing-only-unique-site-admin-key"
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

    def request(self, method, key=None, body=None, path="/api/traveling", **headers):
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
            self.assertNotIn(ADMIN.encode(), raw)
            return response.status, json.loads(raw)
        finally:
            connection.close()

    def publish(self, key=ADMIN, revision=None, trip=None):
        return self.request("POST", key, {"baseRevision": revision, "trip": trip or self.trip})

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
        self.assertEqual(self.request("POST", ADMIN, b"", **{"Content-Length": "524289"})[0], 413)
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
