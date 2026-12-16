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
DRILLS = [("X-Logic-Drills", "1")]
MISTAKES = DRILLS + [("X-Logic-Mistakes", "1")]
CHECKS = MISTAKES + [("X-Logic-Checks", "2")]
SKILLS = CHECKS + [("X-Logic-Skills", "1")]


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

    def test_drill_slots_require_the_exact_title_and_known_binary_checks(self):
        self.assertEqual(len(api.DRILL_TITLES), 20)
        self.assertEqual(len(api.CHOICES), 244)
        for slot, title in [
            ("drill-3", "逻辑基本规律"), ("drill-00", "逻辑基本规律"),
            ("drill-unknown", "同一律"), ("drill-identity", "排中律"),
            ("drill-identity", "随机练习"), ("drill-0", "论证与证据"),
            ("drill-1", "private"), ("drill-2", []), ("practice", "同一律"),
        ]:
            with self.subTest(slot=slot, title=title):
                data = document()
                data["runs"] = {slot: dict(data["runs"]["practice"], title=title)}
                self.assertEqual(self.post(data, extra=DRILLS)[0], 400)
        for key, order, selected in [
            ("c76", [0, 1], 1), ("c016", [0, 1], 0),
            ("c16", [0, 1, 2], 0), ("c41", [0, 1], 2),
            ("c42", [0, 1, 2], 1), ("c75", [0, 1], 2),
        ]:
            data = document()
            run = data["runs"].pop("practice")
            run["items"][1].update(key=key, order=order, selected=selected)
            data["runs"]["drill-0"] = dict(run, title="逻辑基本规律")
            self.assertEqual(self.post(data, extra=CHECKS)[0], 400)
        self.assertFalse(self.path.exists())

    def test_full_bank_round_trip_and_boundaries(self):
        data = document()
        run = data["runs"]["practice"]
        run["items"] = [
            {"key": f"{n}.{i}", "order": [2, 1, 0], "selected": 2}
            for n in range(1, 29) for i in range(3)
        ] + [{"key": f"c{i}", "order": [1, 0], "selected": i % 2} for i in range(76)]
        run["items"].extend(
            {"key": f"s{kind}.{i}", "order": [2, 0, 1], "selected": 2}
            for kind in range(3) for i in range(28)
        )
        run["index"] = 244
        data["recent"] = [[run["id"], 243]]
        data["progress"] = {
            item["key"]: dict(data["progress"]["28.2"], selected=item["selected"])
            for item in run["items"]
        }
        status, saved = self.post(data, extra=SKILLS)
        self.assertEqual(status, 200)
        self.assertEqual(saved["data"], data)
        self.assertEqual(self.request(extra=SKILLS), (200, saved))
        # Old apps carry the opaque replay index through unchanged, even when
        # their version cannot resume a 244-question practice session.
        for headers, size in [(MISTAKES, 126), (CHECKS, 160)]:
            _, legacy = self.request(extra=headers)
            self.assertEqual(legacy["data"]["runs"], {})
            self.assertEqual(len(legacy["data"]["progress"]), size)
            self.assertEqual(legacy["data"]["recent"], data["recent"])
            self.assertEqual(self.post(legacy["data"], legacy["revision"], extra=headers), (200, legacy))
        for key, selected in [("c76", 0), ("c042", 0), ("c42", 2), ("c75", False),
                              ("s3.0", 0), ("s0.28", 1), ("s2.01", 1), ("s1.2", 3)]:
            invalid = dict(data, progress={key: dict(data["progress"]["c75"], selected=selected)})
            self.assertEqual(self.post(invalid, saved["revision"], extra=SKILLS)[0], 400)
        invalid = dict(data, recent=[[run["id"], 244]])
        self.assertEqual(self.post(invalid, saved["revision"], extra=SKILLS)[0], 400)
        self.assertEqual(self.request(extra=SKILLS), (200, saved))

    def test_skill_sessions_and_answers_survive_legacy_sync_and_retries(self):
        data = document()
        data["runs"]["daily"] = dict(document()["runs"]["practice"], id="f" * 32, title="今日五题")
        run = data["runs"]["practice"]
        run["title"] = "学追问"
        run["items"][0]["key"] = "s1.27"
        data["progress"]["s1.27"] = dict(data["progress"]["28.2"])
        data["progress"]["c75"] = dict(data["progress"]["28.2"], selected=0)
        for headers in [CHECKS, CHECKS + [("X-Logic-Skills", "2")],
                        SKILLS + [("X-Logic-Skills", "1")], [("X-Logic-Skills", "1")]]:
            self.assertEqual(self.post(dict(data, runs={}), extra=headers)[0], 400)
            self.assertEqual(self.post(dict(data, progress={}), extra=headers)[0], 400)
        status, saved = self.post(data, extra=SKILLS)
        self.assertEqual(status, 200)
        _, old = self.request(extra=CHECKS)
        self.assertEqual(set(old["data"]["progress"]), {"c75", "28.2"})
        self.assertEqual(set(old["data"]["runs"]), {"daily"})
        self.assertEqual(self.post(document(), extra=CHECKS), (409, old))
        changed = dict(old["data"], days={DAY: 4})
        status, result = self.post(changed, saved["revision"], extra=CHECKS)
        self.assertEqual(status, 200)
        self.assertEqual(self.post(changed, saved["revision"], extra=CHECKS), (200, result))
        self.assertEqual(self.request(extra=SKILLS)[1]["data"], dict(data, days={DAY: 4}))

    def test_mixed_checks_survive_older_clients_writes_conflicts_and_retries(self):
        data = document()
        progress = data["progress"]
        for key in ("c41", "c42", "c75"):
            progress[key] = dict(progress["28.2"], selected=1)
        runs = data["runs"]
        runs["practice"]["title"] = "推理判断"
        runs["practice"]["items"][1]["key"] = "c42"
        runs["daily"] = dict(runs["practice"], id="c" * 32, title="今日五题")
        runs["drill-0"] = dict(runs["practice"], id="d" * 32, title="逻辑基本规律")
        runs["mistakes-all"] = dict(runs["practice"], id="e" * 32, title="错题复习")
        runs["mistakes-scope"] = dict(document()["runs"]["practice"], id="f" * 32,
                                      title="量词与适用范围错题")
        runs["mistakes-scope"]["items"][1]["key"] = "c41"
        status, latest = self.post(data, extra=CHECKS)
        self.assertEqual(status, 200)
        self.assertEqual(latest["data"], data)

        for seq, headers in enumerate([MISTAKES, DRILLS, []], start=2):
            with self.subTest(headers=headers):
                known = {"mistakes-scope": runs["mistakes-scope"]} if headers == MISTAKES else {}
                visible = dict(latest["data"], runs=known,
                               progress={k: progress[k] for k in ("28.2", "c41")})
                projected = dict(latest, data=visible)
                self.assertEqual(self.request(extra=headers), (200, projected))
                self.assertEqual(self.post(document(99), extra=headers), (409, projected))
                revision = latest["revision"]
                self.assertEqual(self.post(visible, revision, extra=headers), (200, projected))
                progress["28.2"]["total"] += 1
                changed = dict(visible, clock={DEVICE: seq}, days={DAY: seq + 1})
                status, saved = self.post(changed, revision, extra=headers)
                self.assertEqual(status, 200)
                self.assertEqual(saved["data"], changed)
                self.assertEqual(self.post(changed, revision, extra=headers), (200, saved))
                latest = dict(saved, data=dict(changed, runs=runs, progress=progress))
                self.assertEqual(self.request(extra=CHECKS), (200, latest))
                self.assertEqual(json.loads(self.path.read_text()), latest)

    def test_mixed_checks_require_unambiguous_capabilities(self):
        run = document()
        run["runs"]["practice"]["items"][1]["key"] = "c42"
        progress = document()
        progress["progress"]["c75"] = dict(progress["progress"]["28.2"], selected=0)
        for headers in [MISTAKES, [("X-Logic-Checks", "2")],
                        MISTAKES + [("X-Logic-Checks", "1")], CHECKS + [("X-Logic-Checks", "2")]]:
            with self.subTest(headers=headers):
                self.assertEqual(self.post(run, extra=headers)[0], 400)
                self.assertEqual(self.post(progress, extra=headers)[0], 400)
        self.assertFalse(self.path.exists())

    def test_legacy_sync_hides_unsupported_runs_and_restores_them_on_write_and_retry(self):
        _, first = self.post(document())
        data = document(2)
        runs = data["runs"]
        runs["daily"] = dict(document()["runs"]["practice"], id="c" * 32, title="今日五题")
        runs["practice"]["items"][1]["key"] = "c16"
        runs["drill-0"] = dict(runs["practice"], id="d" * 32, title="逻辑基本规律")
        runs["drill-identity"] = dict(runs["daily"], id="e" * 32, title="同一律")
        data["progress"]["c41"] = dict(data["progress"]["28.2"], selected=1)
        status, updated = self.post(data, first["revision"], extra=DRILLS)
        self.assertEqual(status, 200)
        self.assertEqual(updated["data"], data)
        self.assertEqual(self.request(extra=DRILLS), (200, updated))

        # Even a drill with only old questions must stay out of the old client.
        visible = dict(data, runs={"daily": runs["daily"]})
        projected = dict(updated, data=visible)
        self.assertEqual(self.request(), (200, projected))
        self.assertEqual(self.post(document(3), first["revision"]), (409, projected))
        self.assertEqual(self.post(visible, updated["revision"]), (200, projected))
        self.assertEqual(self.request(extra=DRILLS), (200, updated))

        # Older devices can save their work without replacing hidden sessions.
        legacy = dict(visible, clock={DEVICE: 3}, learned={"1": {"value": True, "at": 1}})
        status, saved = self.post(legacy, updated["revision"])
        self.assertEqual(status, 200)
        self.assertEqual(saved["data"], legacy)
        self.assertEqual(self.post(legacy, updated["revision"]), (200, saved))
        self.assertEqual(self.request(), (200, saved))
        full = dict(saved, data=dict(legacy, runs=runs))
        self.assertEqual(self.request(extra=DRILLS), (200, full))
        self.assertEqual(json.loads(self.path.read_text()), full)

    def test_mistake_runs_accept_only_fixed_slot_title_pairs(self):
        self.assertEqual(len(api.MISTAKE_TITLES), 21)
        for slot, title in [
            ("mistakes-3", "逻辑基本规律错题"), ("mistakes-00", "逻辑基本规律错题"),
            ("mistakes-unknown", "同一律错题"), ("mistakes-identity", "同一律"),
            ("mistakes-0", "论证与证据错题"), ("mistakes-reason", "错题复习"),
            ("mistakes-all", "所有错题"), ("mistakes-all", []),
            ("mistakes-scope", "private"), ("drill-scope", "量词与适用范围错题"),
            ("practice", "量词与适用范围错题"),
        ]:
            with self.subTest(slot=slot, title=title):
                data = document()
                data["runs"] = {slot: dict(data["runs"]["practice"], title=title)}
                self.assertEqual(self.post(data, extra=MISTAKES)[0], 400)
        data = document()
        run = dict(data["runs"].pop("practice"), title="错题复习")
        run["items"][0]["note"] = "private"
        data["runs"]["mistakes-all"] = run
        self.assertEqual(self.post(data, extra=MISTAKES)[0], 400)
        self.assertFalse(self.path.exists())

    def test_old_clients_preserve_hidden_review_runs_on_writes_conflicts_and_retries(self):
        data = document()
        runs = data["runs"]
        runs["drill-scope"] = dict(runs["practice"], id="c" * 32, title="量词与适用范围")
        runs["mistakes-scope"] = dict(runs["practice"], id="d" * 32, title="量词与适用范围错题")
        runs["mistakes-1"] = dict(runs["practice"], id="e" * 32, title="演绎推理规则错题")
        runs["mistakes-all"] = dict(runs["practice"], id="f" * 32, title="错题复习")
        status, latest = self.post(data, extra=MISTAKES)
        self.assertEqual(status, 200)
        self.assertEqual(latest["data"], data)
        for seq, (headers, slots) in enumerate([
            (DRILLS, ("practice", "drill-scope")),
            ([], ("practice",)),
        ], start=2):
            with self.subTest(headers=headers):
                visible = dict(latest["data"], runs={key: runs[key] for key in slots})
                projected = dict(latest, data=visible)
                self.assertEqual(self.request(extra=headers), (200, projected))
                self.assertEqual(self.post(document(99), extra=headers), (409, projected))
                revision = latest["revision"]
                changed = dict(visible, clock={DEVICE: seq})
                status, saved = self.post(changed, revision, extra=headers)
                self.assertEqual(status, 200)
                self.assertEqual(saved["data"], changed)
                self.assertEqual(self.post(changed, revision, extra=headers), (200, saved))
                latest = dict(saved, data=dict(changed, runs=runs))
                self.assertEqual(self.request(extra=MISTAKES), (200, latest))
                self.assertEqual(json.loads(self.path.read_text()), latest)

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
            ("runs/practice/items/0/order", [1, 1, 0]), ("runs/practice/items/1/key", "c76"),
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
