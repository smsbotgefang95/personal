"""Run python3 scripts/test-life-journal-api.py. Only isolated fake journals."""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import hashlib
from http.client import HTTPMessage
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SERVER = Path(__file__).resolve().parents[1] / "server"
sys.path.insert(0, str(SERVER))
import life_journal as journal
import vocabulary_api as api


TOKEN = "a1" * 32
SECOND = "b2" * 32
HOST = "personal.homehomehooray.com"
SOURCE = {
    "events": [
        {"id": "sheet-import-1", "date": "2025-12-31", "area": "Social",
         "notes": "  示例\n✏️  ", "unknown": {"v": 5}, "importance": 2},
        {"id": "test-a", "date": "legacy", "area": "Older", "notes": "test"},
    ],
    "deletedImportIds": ["sheet-import-2"],
    "topicOrderByArea": {"Social": ["1", "2"]},
    "hiddenTopicRows": {"Social": ["2"]},
    "reflections": {"2025": "note"},
}


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


class Request:
    """Exercise the actual method dispatchers without binding a socket."""

    life_journal_request = api.Handler.life_journal_request

    def send_json(self, code, data, *, cors=True):
        if cors:
            raise AssertionError("Unexpected public CORS")
        return code, data

    def __init__(self, method, data, token, path, extras, proto, raw):
        self.command, self.path = method, path
        self.headers = HTTPMessage()
        self.headers["Host"] = HOST
        if proto:
            self.headers["X-Forwarded-Proto"] = proto
        if token:
            self.headers["Authorization"] = "Bearer " + token
        if raw is None:
            raw = journal.encode(data)
        if method == "POST":
            self.headers["Content-Type"] = "application/json; charset=utf-8"
            self.headers["Content-Length"] = str(len(raw))
        for k, v in extras:
            self.headers[k] = v
        self.rfile = BytesIO(raw)


class JournalTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        # Exercise the same HOME-based storage locations as production, in isolation.
        home = patch.dict(os.environ, HOME=tmp.name)
        home.start()
        self.addCleanup(home.stop)
        self.root = Path(tmp.name) / "personal-data" / "life-journal"
        self.path = self.root / "journal.json"
        with journal.locked() as root:
            self.assertEqual(root, self.root)
            journal.register(root, "mac", digest(TOKEN))
            journal.register(root, "iphone", digest(SECOND))

    def request(self, method="GET", *, data=None, token=TOKEN, path="/api/life-journal",
                extras=(), proto="https", raw=None):
        req = Request(method, data, token, path, extras, proto, raw)
        return getattr(api.Handler, "do_" + method)(req)

    def push(self, revision=0, data=SOURCE, **kwargs):
        return self.request("POST", data={"revision": revision, "data": data}, **kwargs)

    def cli(self, *args, stdin=b""):
        return subprocess.run([sys.executable, "-B", str(SERVER / "life_journal.py"), *args],
                              input=stdin, capture_output=True, timeout=10)

    def test_public_read_and_publication_are_retired(self):
        for method in ("GET", "POST"):
            self.assertEqual(self.request(method, path="/api/life-events", data=SOURCE)[0], 410)
        self.assertFalse(self.path.exists())

    def test_private_route_and_exact_credentials(self):
        for token in (None, TOKEN[:60], TOKEN.upper(), TOKEN + " ", "c" * 64):
            self.assertEqual(self.request(token=token)[0], 401)
            self.assertEqual(self.push(token=token)[0], 401)
        for proto in (None, "http"):
            self.assertEqual(self.request(proto=proto)[0], 403)
        for k, v in (("Origin", "https://example.org"), ("Sec-Fetch-Site", "cross-site"),
                     ("Host", HOST), ("X-Forwarded-Proto", "https")):
            self.assertEqual(self.request(extras=[(k, v)])[0], 403)
        self.assertEqual(self.request(extras=[("Authorization", "Bearer " + TOKEN)])[0], 401)
        self.assertEqual(self.request(path="/api/life-journal?extra=1")[0], 400)
        for method in ("PUT", "OPTIONS", "PATCH", "DELETE"):
            self.assertEqual(self.request(method)[0], 405)
        self.assertFalse(self.path.exists())
        (self.root / "devices.json").unlink()
        self.assertEqual(self.request()[0], 401)

    def test_round_trip_and_rejected_stale_edits(self):
        self.assertEqual(self.request(), (200, {"revision": 0, "data": None}))
        first = {"revision": 1, "data": SOURCE}
        self.assertEqual(self.push(), (200, first))
        self.assertEqual(self.request(token=SECOND), (200, first))
        before = self.path.read_bytes()
        new = deepcopy(SOURCE)
        new["events"][1]["bookmarked"] = True
        self.assertEqual(self.push(data=new), (409, first))
        self.assertEqual(self.path.read_bytes(), before)
        self.assertEqual(self.push(1, new), (200, {"revision": 2, "data": new}))
        self.assertEqual(self.request(token=SECOND)[1]["data"], new)
        self.assertEqual((self.root / "history/1.json").read_bytes(), before)
        self.assertEqual(self.root.stat().st_mode & 0o777, 0o700)
        for file in self.root.rglob("*"):
            self.assertFalse(file.stat().st_mode & 0o077)
            if file.is_file():
                self.assertNotIn(TOKEN.encode(), file.read_bytes())
        self.assertFalse((self.root.parent / "life-events.json").exists())

    def test_bad_input(self):
        for version in (False, -1, "0", None, 0.0):
            self.assertEqual(self.push(version)[0], 400)
        for bad in (None, [], {}, dict(SOURCE, events=[]), dict(SOURCE, events=[{}]),
                    dict(SOURCE, events=[{"date": "", "id": " "}]),
                    dict(SOURCE, events=SOURCE["events"] * 2),
                    dict(SOURCE, topicOrderByArea={"a": "unexpected"})):
            self.assertEqual(self.push(data=bad)[0], 400)
        for raw in (b"{}", b"{", b'{"revision":0,"revision":0}', b'{"x":NaN}', b"\x80"):
            self.assertEqual(self.request("POST", raw=raw)[0], 400)
        for k, v in (("Transfer-Encoding", "chunked"), ("Content-Length", "0")):
            self.assertEqual(self.push(extras=[(k, v)])[0], 400)
        with patch.object(journal, "MAX_BYTES", 64):
            self.assertEqual(self.push()[0], 413)
        self.assertFalse(self.path.exists())

    def test_no_lost_records_or_columns(self):
        self.assertEqual(self.push()[0], 200)
        without_field = deepcopy(SOURCE)
        without_field["events"][0].pop("unknown")
        for incoming in (dict(SOURCE, events=SOURCE["events"][:1]),
                         dict(SOURCE, deletedImportIds=[]),
                         dict(SOURCE, reflections={}), without_field):
            self.assertEqual(self.push(1, incoming)[0], 422)
        self.assertEqual(self.request()[1]["data"], SOURCE)

    def test_one_winner_when_both_devices_save(self):
        self.assertEqual(self.push()[0], 200)
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(
                lambda item: self.push(1, dict(SOURCE, note=item[0]), token=item[1]),
                [("edit1", TOKEN), ("edit2", SECOND)],
            ))
        self.assertEqual(sorted(r[0] for r in results), [200, 409])
        self.assertEqual(results[0][1], results[1][1])
        self.assertEqual(self.request()[1]["revision"], 2)

    def test_interrupt_and_corruption(self):
        self.assertEqual(self.push()[0], 200)
        before = self.path.read_bytes()
        with patch.object(os, "replace", side_effect=OSError):
            self.assertEqual(self.push(1)[0], 503)
        self.assertEqual(self.path.read_bytes(), before)
        self.assertEqual(self.push(1)[0], 200)
        self.path.write_bytes(before.replace(b'"importance":2', b'"importance":3'))
        self.assertEqual(self.request()[0], 503)
        self.assertEqual(self.push(1)[0], 503)
        self.path.unlink()
        self.assertEqual(self.request()[0], 503)
        self.assertEqual(self.push()[0], 503)

    def test_cli(self):
        new = "d" * 64
        add = self.cli("register", "new", stdin=digest(new).encode())
        self.assertEqual(add.returncode, 0, add.stderr)
        self.assertEqual(self.cli("register", "new", stdin=digest(new).encode()).returncode, 0)
        self.assertNotEqual(self.cli("register", "new", stdin=digest("other").encode()).returncode, 0)
        init = self.cli("initialize", stdin=journal.encode(SOURCE))
        self.assertEqual(init.returncode, 0, init.stderr)
        self.assertNotEqual(self.cli("initialize", stdin=journal.encode(SOURCE)).returncode, 0)
        self.assertEqual(self.request(token=new)[1]["data"], SOURCE)
        result = self.cli("status")
        self.assertEqual(result.returncode, 0)
        details = json.loads(result.stdout)
        self.assertEqual(details["events"], 2)
        self.assertEqual(details["idsSha256"], digest('["sheet-import-1","test-a"]'))
        self.assertEqual(details["lastRead"]["new"]["revision"], 1)
        for private in ("sheet-import-1", "test-a", "Social", digest(TOKEN), digest(new), new):
            self.assertNotIn(private, repr(result))


if __name__ == "__main__":
    unittest.main()
