"""Run with python3 scripts/test-logic-api.py. No network or live data needed."""

import base64
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPMessage
import hmac
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import logic_sync as api


SECRET = "test-only-logic-secret"
TOKEN = base64.urlsafe_b64encode(
    hmac.digest(SECRET.encode(), b"personal/logic/v1/sync", "sha256")
).decode().rstrip("=")
AUTH = "Bearer " + TOKEN
DEVICE = "a" * 32
DAY = "2028-02-29"


def document(seq=1):
    return {
        "progress": {
            "28.2": {"total": 2, "correct": 1, "level": 0, "wrong": True, "last": DAY,
                     "selected": 2, "due": "2028-03-01", "at": 1835395200000}
        },
        "days": {DAY: 2},
        "runs": {
            "practice": {
                "id": "b" * 32, "title": "随机练习", "day": DAY, "at": 0, "index": 1,
                "items": [{"key": "28.2", "order": [2, 0, 1], "selected": 2},
                          {"key": "c15", "order": [0, 1], "selected": None}],
            }
        },
        "marks": {"1": {"value": False, "at": 0}, "28": {"value": True, "at": 1}},
        "clock": {DEVICE: seq}, "recent": [["b" * 32, 0]],
    }


class Request:
    def __init__(self, command, raw, path, auth, extra):
        self.command, self.path = command, path
        self.rfile = io.BytesIO(raw)
        self.headers = HTTPMessage()
        if auth is not None:
            self.headers["Authorization"] = auth
        if command == "POST":
            self.headers["Content-Type"] = "application/json; charset=utf-8"
            self.headers["Content-Length"] = str(len(raw))
        for k, v in extra:
            self.headers[k] = v

    def send_json(self, status, body, *, cors=True):
        if cors:
            raise AssertionError("Logic responses must not opt into CORS")
        return status, body


def write(path, payload):
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as f:
        json.dump(payload, f, indent=2, sort_keys=True, ensure_ascii=False)
    Path(f.name).replace(path)


class LogicSync(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "fixture.json"
        self.lock = threading.Lock()

    def request(self, method="GET", raw=b"", *, path=api.ENDPOINT, auth=AUTH, secret=SECRET,
                extra=(), writer=write):
        req = Request(method, raw, path, auth, extra)
        response = api.handle(req, self.path, secret, self.lock, writer)
        self.assertNotIn(SECRET, repr(response))
        self.assertNotIn(TOKEN, repr(response))
        return response

    def post(self, data, base=None, **kwargs):
        body = json.dumps({"baseRevision": base, "data": data}, ensure_ascii=False).encode()
        return self.request("POST", body, **kwargs)

    def test_auth_path_and_method(self):
        for auth in (None, SECRET, "Bearer " + SECRET, TOKEN, AUTH + "=", AUTH + " ", AUTH.lower()):
            self.assertEqual(self.request(auth=auth)[0], 401)
            self.assertEqual(self.post(document(), auth=auth)[0], 401)
        self.assertEqual(self.request(extra=[("authorization", AUTH)])[0], 401)
        self.assertEqual(self.request(secret="")[0], 503)
        self.assertEqual(self.request(path=api.ENDPOINT + "?other=1")[0], 400)
        self.assertEqual(self.request(path=api.ENDPOINT + "/")[0], 400)
        for method in ("OPTIONS", "DELETE", "PUT"):
            self.assertEqual(self.request(method)[0], 405)
        self.assertFalse(self.path.exists())

    def test_create_retry_update_and_conflict(self):
        self.assertEqual(self.request(), (200, {"revision": None, "data": None}))
        status, first = self.post(document())
        self.assertEqual(status, 200)
        self.assertRegex(first["revision"], r"^[0-9a-f]{32}$")
        self.assertEqual(self.request(), (200, first))
        self.assertEqual(self.post(document()), (200, first))
        status, second = self.post(document(2), first["revision"])
        self.assertEqual(status, 200)
        self.assertNotEqual(second["revision"], first["revision"])
        stored = self.path.read_bytes()
        self.assertEqual(self.post(document(3), first["revision"]), (409, second))
        self.assertEqual(self.post(document(), None), (409, second))
        self.assertEqual(self.post(document(2), first["revision"]), (200, second))
        self.assertEqual(self.path.read_bytes(), stored)
        self.assertNotIn(TOKEN.encode(), stored)
        self.assertNotIn(SECRET.encode(), stored)

    def test_simultaneous_writers_only_one_commits(self):
        _, first = self.post(document())
        barrier = threading.Barrier(2)

        def race(seq):
            barrier.wait(timeout=5)
            return self.post(document(seq), first["revision"])

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = dict(pool.map(race, [2, 3]))
        self.assertEqual(set(results), {200, 409})
        self.assertEqual(results[200], results[409])
        self.assertEqual(self.request(), (200, results[200]))

    def test_learned_survives_legacy_writes_conflicts_and_retries(self):
        _, old = self.post(document())
        self.assertNotIn("learned", old["data"])
        learned = {"1": {"value": True, "at": 100}, "28": {"value": False, "at": 200}}
        status, updated = self.post(dict(document(2), learned=learned), old["revision"])
        self.assertEqual(status, 200)
        self.assertEqual(updated["data"]["learned"], learned)
        self.assertEqual(self.request(), (200, updated))

        # A delayed older app must rebase before it can save a new answer.
        legacy = document(3)
        legacy["days"][DAY] += 1
        legacy["progress"]["28.2"]["total"] += 1
        self.assertEqual(self.post(legacy, old["revision"]), (409, updated))
        status, saved = self.post(legacy, updated["revision"])
        self.assertEqual(status, 200)
        self.assertEqual(saved["data"], dict(legacy, learned=learned))
        self.assertEqual(self.post(legacy, updated["revision"]), (200, saved))
        self.assertEqual(self.request(), (200, saved))

    def test_learned_partial_updates_and_explicit_undo_are_independent_of_bookmarks(self):
        learned = {"1": {"value": True, "at": 100}, "28": {"value": True, "at": 200}}
        _, first = self.post(dict(document(), learned=learned))
        self.assertEqual(self.post(dict(document(), learned={}), first["revision"]), (200, first))
        undo = {"1": {"value": False, "at": 300}}
        status, second = self.post(dict(document(2), learned=undo), first["revision"])
        self.assertEqual(status, 200)
        self.assertEqual(second["data"], dict(document(2), learned={**learned, **undo}))
        self.assertEqual(self.post(dict(document(), learned=learned), first["revision"]), (409, second))
        self.assertEqual(self.request(), (200, second))

    def test_learned_requires_known_lessons_boolean_flags_and_integer_timestamps(self):
        valid = {"value": True, "at": 100}
        for learned in (
            None, [], {"0": valid}, {"01": valid}, {"29": valid}, {"1.0": valid},
            {"2": False}, {"2": {"value": True}}, {"2": dict(valid, note="private")},
            {"2": dict(valid, value=1)}, {"2": dict(valid, at=False)},
            {"2": dict(valid, at=-1)}, {"2": dict(valid, at=2**53)},
        ):
            with self.subTest(learned=learned):
                self.assertEqual(self.post(dict(document(), learned=learned)),
                                 (400, {"error": "invalid_payload"}))
        self.assertFalse(self.path.exists())

    def test_bad_json_framing_size_and_revision(self):
        for raw in (b"", b"[]", b"null", b"\xff", b'{"data":0,"data":1}', b"[" * 2000):
            self.assertEqual(self.request("POST", raw)[0], 400)
        self.assertEqual(self.post(document(), extra=[("Transfer-Encoding", "chunked")])[0], 400)
        self.assertEqual(self.post(document(), extra=[("Content-Length", "0")])[0], 400)
        self.assertEqual(self.post(document(), extra=[("Content-Type", "text/plain")])[0], 415)
        self.assertEqual(self.post(document(), base="xyz")[0], 400)
        raw = json.dumps({"baseRevision": None, "data": document()}).encode()
        duplicated = raw.replace(b'"days":', b'"days": {}, "days":')
        self.assertEqual(self.request("POST", duplicated)[0], 400)
        self.assertEqual(self.request("POST", raw.ljust(512 * 1024 + 1))[0], 413)
        self.assertFalse(self.path.exists())
        self.assertEqual(self.request("POST", raw.ljust(512 * 1024))[0], 200)

    def test_reject_unrecognized_private_or_malformed_fields(self):
        for field, value in [
            ("note", "private"), ("stars", []), ("progress", []), ("progress/29.1", {}),
            ("progress/28.2/note", "private"), ("progress/28.2/total", False),
            ("progress/28.2/selected", 3), ("progress/28.2/wrong", 1),
            ("progress/28.2/last", "2027-02-29"), ("progress/28.2/due", "20270201"),
            ("progress/28.2/level", 4), ("progress/28.2/at", -1),
            ("days/2028-13-01", 1), ("days/" + DAY, 0), ("marks/01", {}),
            ("marks/1/value", 0), ("clock/invalid", 1), ("clock/" + DEVICE, 0),
            ("runs/free", {}), ("runs/practice/id", "X" * 32), ("runs/practice/title", "private"),
            ("runs/practice/index", 3), ("runs/practice/items", []),
            ("runs/practice/items/0/note", "private"), ("runs/practice/items/0/key", "01.0"),
            ("runs/practice/items/0/order", [1, 1, 0]), ("runs/practice/items/1/key", "c16"),
            ("runs/practice/items/1/order", [0, True]), ("runs/practice/items/1/selected", 2),
        ]:
            with self.subTest(field=field):
                data = document()
                obj = data
                *parts, leaf = field.split("/")
                for part in parts:
                    obj = obj[int(part) if isinstance(obj, list) else part]
                obj[leaf] = value
                self.assertEqual(self.post(data), (400, {"error": "invalid_payload"}))
        data = document()
        items = data["runs"]["practice"]["items"]
        items.append(items[0])
        self.assertEqual(self.post(data)[0], 400)
        self.assertFalse(self.path.exists())

    def test_unreadable_data_never_replaced_and_write_error_is_private(self):
        def fail(*args):
            raise OSError("private")

        self.assertEqual(self.post(document(), writer=fail), (503, {"error": "sync_unavailable"}))
        for raw in (b"broken", b"{}", b'{"revision": null, "data": null}',
                    json.dumps({"revision": DEVICE, "data": dict(document(), note="private")}).encode()):
            self.path.write_bytes(raw)
            self.assertEqual(self.request(), (503, {"error": "sync_unavailable"}))
            self.assertEqual(self.post(document())[0], 503)
            self.assertEqual(self.path.read_bytes(), raw)


if __name__ == "__main__":
    unittest.main()
