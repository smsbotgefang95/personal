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

    def test_saved_attachment_round_trip(self):
        import base64
        def media(kind, token=TOKEN, **fields):
            return self.request("POST", data=dict(fields, kind=kind), token=token,
                                extras=[("X-Life-Action", "media")])
        name = "ABCDEF01-1234-5678-9012-123456789012.m4a"
        data = deepcopy(SOURCE)
        data["events"][0]["journalFiles"] = [name, "../journal.json"]
        self.assertEqual(self.push(data=data)[0], 200)
        self.assertEqual(media("list", None)[0], 401)
        self.assertEqual(media("get", name="../journal.json", offset=0)[0], 404)
        blob = b"audio" * 680000
        meta = dict(name=name, size=len(blob), sha256=journal.sha(blob))
        size = journal.MEDIA_CHUNK
        def put(offset):
            return media("put", offset=offset, data=base64.b64encode(blob[offset:offset+size]).decode(), **meta)
        self.assertEqual(put(size)[0], 409)
        self.assertEqual(put(0), (200, {"complete": False}))
        self.assertEqual(media("list", SECOND)[1]["ready"], [])
        self.assertEqual(media("get", SECOND, name=name, offset=0)[0], 404)
        meta["sha256"] = "0"*64
        self.assertEqual(put(size)[0], 400)
        meta["sha256"] = journal.sha(blob)
        put(0)
        self.assertEqual(put(size), (200, {"complete": True}))
        self.assertEqual(media("list", SECOND)[1]["ready"], [name])
        chunks = [media("get", SECOND, name=name, offset=i)[1] for i in (0, size)]
        self.assertEqual(b"".join(base64.b64decode(c["data"]) for c in chunks), blob)
        meta["sha256"] = "0"*64
        self.assertEqual(put(0)[0], 409)
        self.assertEqual(self.request()[1]["revision"], 1)
        data["events"][0]["journalFiles"] = []
        self.assertEqual(self.push(1, data)[0], 200)
        self.assertEqual(media("get", SECOND, name=name, offset=0)[0], 404)

    def test_native_time_totals(self):
        path = "/api/life-journal?view=time-totals"
        self.assertEqual(self.request(path=path, token=None)[0], 401)
        self.assertEqual(self.request(path=path, extras=[("X-Life-Journal","web")])[0], 403)
        self.assertEqual(self.push(path=path)[0], 403)
        store = self.root / "time.json"
        def entry(key, start, stop, category):
            return dict(id=key, start=start, stop=stop, taskCategory=category, listId="private",
                        taskName="Secret", notes="Secret", durationMs=1)
        rows = [entry("a","2026-03-08T04:00:00Z","2026-03-09T04:00:00Z","Home"),
                entry("b","2026-03-08T05:00:00Z","2026-03-08T06:00:00Z","Work"),
                entry("c","2026-03-08T06:00:00Z","2026-03-08T07:00:00Z","Home"),
                entry("d","2026-03-08T07:00:00Z","2026-03-08T08:00:00Z","Deleted")]
        store.write_text(json.dumps(dict(entries=rows, deletedEntryKeys=["id:d"],
            activeEntry=entry("e","2026-03-09T04:00:00Z","","Work"))))
        before = store.read_bytes()
        with patch.multiple(api, TIME_ENTRIES_DATA_PATH=store, load_time_task_catalog=lambda:[],
                            utc_iso_now=lambda:"2026-03-09T04:30:00Z"):
            code, report = self.request(path=path)
            self.assertEqual(code, 200)
            self.assertEqual(report["rows"], [["2026-03-07","Home",3600000],["2026-03-08",None,3600000],
                ["2026-03-08","Home",22*3600000],["2026-03-09","Work",1800000]])
            self.assertNotIn("Secret",json.dumps(report))
            self.assertEqual(store.read_bytes(), before)
            self.assertFalse(self.path.exists())

    def test_business_totals(self):
        path = "/api/life-journal?view=business-totals"
        self.assertEqual(self.request(path=path, token=None)[0], 401)
        self.assertEqual(self.request(path=path, extras=[("X-Life-Journal","web")])[0], 403)
        self.assertEqual(self.push(path=path)[0], 403)
        store = self.root / "time.json"
        def entry(key, group, hour, end):
            return dict(id=key, taskId=key, listId=group, taskCategory="Work", taskName="Secret",
                        start=f"2026-12-17T{hour:02d}:00:00Z", stop=f"2026-12-17T{end:02d}:00:00Z", durationMs=1)
        rows = [entry("a","901301162602",10,12),entry("b","900601952633",11,13),
                entry("c","901301650324",13,14),entry("d","901306296518",14,15),
                entry("e","unknown",15,16),entry("f","901301162602",16,17)]
        store.write_text(json.dumps(dict(entries=rows, deletedEntryKeys=["id:f"])))
        original = store.read_bytes()
        with patch.multiple(api,TIME_ENTRIES_DATA_PATH=store,load_time_task_catalog=lambda:[],
                            utc_iso_now=lambda:"2026-12-17T17:30:00Z"):
            code, report = self.request(path=path)
            self.assertEqual(code,200)
            self.assertEqual(report["kind"],"businessTotals")
            self.assertEqual(report["from"],"2026-11-20")
            self.assertEqual(report["rows"],[["2026-12-17",group,3600000*n] for group,n in
                [("In Business",1),(None,1),("On Business",1),("Personal",2),("Unclassified",1)]])
            self.assertNotIn("Secret",json.dumps(report))
            self.assertEqual(store.read_bytes(),original)
            self.assertFalse(self.path.exists())

    def test_joy_activities(self):
        path = "/api/life-journal?view=joy-activities"
        self.assertEqual(self.request(path=path, token=None)[0],401)
        self.assertEqual(self.request(path=path,extras=[("X-Life-Journal","web")])[0],403)
        self.assertEqual(self.push(path=path)[0],403)
        tracker = self.root / "time.json"
        tracker.write_text(json.dumps({"entries":[dict(id=str(i),taskName=name,notes="Secret",listId="Private",
            start=f"2024-02-29T0{h}:00:00Z",stop=f"2024-02-29T0{h+2}:00:00Z",durationMs=1)
            for i,(name,h) in enumerate([("Walk",5),("Run",6)])]}))
        before = tracker.read_bytes()
        with patch.multiple(api,TIME_ENTRIES_DATA_PATH=tracker,load_time_task_catalog=lambda:[],
                            utc_iso_now=lambda:"2026-03-09T04:30:00Z"):
            code, report = self.request(path=path)
            self.assertEqual(code,200)
            self.assertEqual(report["kind"],"joyActivities")
            self.assertEqual(report["from"],"2024-01-01")
            self.assertEqual(report["rows"],[["2024-02-29","Walk",3600000],["2024-02-29",None,3600000],["2024-02-29","Run",3600000]])
            self.assertNotIn("Secret",json.dumps(report))
            self.assertNotIn("Private",json.dumps(report))
            self.assertEqual(before,tracker.read_bytes())
            self.assertFalse(self.path.exists())

    def test_health_reports(self):
        shopping = "/api/life-journal?view=shopping-preferences"
        activities = "/api/life-journal?view=health-activities"
        for path in (shopping,activities):
            self.assertEqual(self.request(path=path, token=None)[0],401)
            self.assertEqual(self.request(path=path,extras=[("X-Life-Journal","web")])[0],403)
            self.assertEqual(self.push(path=path)[0],403)
        food = self.root / "shopping.json"
        food.write_text(json.dumps(dict(itemAdds={"list":[dict(key="a",name="Apple",price="Secret")]},
            itemPurchases={"list::a":{"weeklyStaple":True,"status":"Secret"}},itemRemovals={"x":True})))
        tracker = self.root / "time.json"
        tracker.write_text(json.dumps({"entries":[dict(id=str(i),taskName=name,notes="Secret",listId="Private",
            start=f"2026-03-08T0{h}:00:00Z",stop=f"2026-03-08T0{h+2}:00:00Z",durationMs=1)
            for i,(name,h) in enumerate([("Walk",5),("Run",6)])]}))
        before = [f.read_bytes() for f in (food,tracker)]
        with patch.multiple(api,SMART_SHOPPING_DATA_PATH=food,TIME_ENTRIES_DATA_PATH=tracker,
                            load_time_task_catalog=lambda:[],utc_iso_now=lambda:"2026-03-09T04:30:00Z"):
            self.assertEqual(self.request(path=shopping)[1],{"kind":"shoppingPreferences",
                "items":{"list::a":{"name":"Apple","weeklyStaple":True},"x":{"removed":True}}})
            report = self.request(path=activities)[1]
            self.assertEqual(report["from"],"2026-03-02")
            self.assertEqual(report["rows"],[["2026-03-08","Walk",3600000],["2026-03-08",None,3600000],["2026-03-08","Run",3600000]])
            self.assertNotIn("Secret",json.dumps(report))
            self.assertEqual(before,[f.read_bytes() for f in (food,tracker)])
            self.assertFalse(self.path.exists())

    def test_foreground_changes(self):
        import time
        def change(kind, token=TOKEN, revision=1, **fields):
            return self.request("POST", token=token, extras=[("X-Life-Action", "changes")],
                                data=dict(kind=kind, revision=revision, **fields))
        self.assertEqual(self.push()[0], 200)
        self.assertEqual(change("watch", token=None)[0], 401)
        name = "00000000-0000-4000-8000-000000000000.png"
        event = dict(SOURCE["events"][0], journalFiles=[name])
        self.assertEqual(change("event", index=1, event=event)[0], 400)
        self.assertEqual(change("event", index=0, event={"id":event["id"],"date":"legacy"})[0], 422)
        with ThreadPoolExecutor(1) as pool:
            watching = pool.submit(change, "watch", SECOND)
            for _ in range(100):
                if "iphone" in journal._waiters:
                    break
                time.sleep(.01)
            self.assertIn("iphone", journal._waiters)
            self.assertEqual(change("watch", SECOND)[0], 429)
            self.assertEqual(change("event", index=0, event=event, name=name, preview="AQID"),
                             (200, {"revision":2}))
            self.assertEqual(watching.result(timeout=2), (200, dict(server=2,index=0,event=event,name=name,preview="AQID")))
        with patch.object(journal, "checked_snapshot", side_effect=AssertionError("duplicate validation")):
            self.assertEqual(change("event", index=0, event=event)[0], 409)
            self.assertEqual(change("watch", SECOND)[1]["event"], event)
        expected = deepcopy(SOURCE)
        expected["events"][0] = event
        self.assertEqual(self.request()[1]["data"], expected)
        self.assertEqual(self.push(2, expected)[0], 200)
        self.assertEqual(change("watch", SECOND), (200, {"server":3}))

    def test_ephemeral_photo_ticket(self):
        self.assertEqual(self.push()[0], 200)
        def call(token, kind, **args):
            return self.request("POST", token=token, extras=[("X-Life-Action", "changes")],
                                data=dict(kind=kind, revision=1, **args))
        name = "00000000-0000-4000-8000-000000000000.jpeg"
        ticket = "a"*32 + ":" + "A"*43 + "="
        event = dict(SOURCE["events"][0], journalFiles=[name])
        self.assertEqual(call(TOKEN,"event",index=0,event=event,name=name,preview="AQID",
                              photoTicket=ticket), (200, {"revision":2}))
        self.assertEqual(call(SECOND,"watch")[1]["photoTicket"],ticket)
        self.assertNotIn(ticket,str(call(TOKEN,"watch")))
        self.assertNotIn(ticket,str(self.request()))
        self.assertEqual(call(None,"watch")[0],401)
        with patch.object(journal.time,"monotonic",return_value=10**15):
            self.assertNotIn(ticket,str(call(SECOND,"watch")))

    def test_dashboard(self):
        self.assertEqual(self.push()[0], 200)
        def ack(token, **fields):
            return self.request("POST", token=token, extras=[("X-Life-Action", "1")],
                                data=dict({"kind":"dashboard","revision":1,"clean":True}, **fields))
        self.assertEqual(ack(None)[0], 401)
        self.assertEqual(ack(TOKEN, revision=2)[0], 400)
        self.request(token=SECOND)
        self.assertEqual(set(ack(TOKEN)[1]["rows"]), {"mac"})
        rows = ack(SECOND, clean=False)[1]["rows"]
        self.assertNotIn("success", rows["iphone"])
        rows = ack(SECOND, received=123)[1]["rows"]
        self.assertEqual(rows["iphone"]["received"], 123)
        self.assertEqual(rows["mac"]["received"], 0)
        self.assertNotIn("binding", str(rows))
        self.assertIn("success", rows["iphone"])

    def test_push_only_for_paired_devices_and_confirmed_peer_saves(self):
        fields = {"kind":"registerPush", "token":"7f"*32, "environment":"development"}
        def enroll(**kwargs):
            return self.request("POST", data=fields, extras=[("X-Life-Action","1")], **kwargs)
        self.assertEqual(enroll(token=None)[0], 401)
        self.assertEqual(enroll(token=SECOND), (200, {"registered":True}))
        self.assertFalse(self.path.exists())
        store = self.root / "push-devices.json"
        self.assertEqual(store.stat().st_mode & 0o777, 0o600)
        fields["token"] = "77"*32 + '\ninvalid'
        self.assertEqual(enroll(token=SECOND)[0], 400)
        fields["token"] = "ab"*32
        first = journal.push_destination("iphone")
        self.assertEqual(enroll(token=SECOND)[0], 200)
        journal.push_result("iphone", first, 0, "invalid")
        current = journal.push_destination("iphone")
        self.assertEqual(current["token"], fields["token"])
        with patch.object(journal.life_push.delivery,"enqueue") as enqueue:
            self.assertEqual(self.push(token=SECOND)[0], 200)
            self.assertEqual(self.push()[0], 409)
            enqueue.assert_not_called()
            self.assertEqual(self.push(1)[0], 200)
            enqueue.assert_called_once_with("iphone", 2, journal.push_destination, journal.push_result)
            enqueue.side_effect = RuntimeError()
            self.assertEqual(self.push(2)[0], 200)
        self.assertNotIn(fields["token"], self.path.read_text())
        journal.push_result("iphone", current, 3, "invalid")
        self.assertIsNone(journal.push_destination("iphone"))

    def test_skip_only_confirmed_clean_push_for_current_pair(self):
        journal.register_push(self.root, "iphone", {"token":"7f"*32, "environment":"development"})
        target = journal.push_destination("iphone", 1754)
        self.assertTrue(target)
        for clean, revision, binding, expected in [
            (False, 1778, target["binding"], target),
            (True, 1754, target["binding"], target),
            (True, 1778, "old", target),
            (True, 1778, target["binding"], None),
        ]:
            journal.write(self.root / "sync-dashboard.json", {"iphone": {
                "binding":binding, "clean":clean, "revision":revision}})
            self.assertEqual(journal.push_destination("iphone", 1778), expected)

    def test_background_burst_uses_latest_revision_and_spaces_wakeups(self):
        push = journal.life_push
        delivery = push.Delivery()
        delivery.running = True  # drive the worker synchronously with a fake clock
        delivery.provider = object()
        target = {"environment":"development", "token":"ab"*32}
        sent = []
        def lookup(label, revision):
            return None if revision == 1754 else target
        def finish(label, device, revision, result):
            sent.append((label, revision, result))
        with patch.object(push.time, "monotonic", return_value=0) as clock, \
             patch.object(push, "send", return_value="accepted"), \
             patch.object(delivery.condition, "wait", side_effect=StopIteration) as wait:
            def drain():
                with self.assertRaises(StopIteration):
                    delivery.run()
            delivery.enqueue("iphone", 1754, lookup, finish)
            clock.return_value = 10
            drain()
            self.assertFalse(delivery.attempts["iphone"])
            for revision in range(1755, 1779):
                delivery.enqueue("iphone", revision, lookup, finish)
                clock.return_value += 0.5
            drain()
            self.assertEqual(sent, [("iphone", 1778, "accepted")])
            delivery.enqueue("iphone", 1779, lookup, finish)
            delivery.enqueue("mac", 1780, lookup, finish)
            clock.return_value = 32
            drain()
            self.assertEqual(sent[-1], ("mac", 1780, "accepted"))
            wait.assert_called_with(1190)
            delivery.enqueue("iphone", 1785, lookup, finish)
            clock.return_value = 1222
            drain()
            self.assertEqual(sent[-1], ("iphone", 1785, "accepted"))
            self.assertEqual(len(sent), 3)
            clock.return_value = 1232
            drain()
            self.assertEqual(sent[3:], [("mac", 1780, "accepted")])
            self.assertNotIn("mac", delivery.queue)
            self.assertTrue(delivery.queue["iphone"][-1])
            clock.return_value = 2422
            drain()
            self.assertEqual(sent[4:], [("iphone", 1785, "accepted")])
            self.assertFalse(delivery.queue)

    def test_background_payload_uses_no_personal_data_or_argv_credentials(self):
        push = journal.life_push
        from types import SimpleNamespace
        device = "1a"*32
        provider = SimpleNamespace(jwt=lambda _: "private-jwt")
        with patch.object(push.subprocess, "run") as run:
            run.return_value.stdout = b"200"
            self.assertEqual(push.send(provider, "development", device), "accepted")
            args, kwargs = run.call_args
            self.assertNotIn(device, str(args))
            self.assertNotIn("private-jwt", str(args))
            config = kwargs["input"].decode().splitlines()
            self.assertIn("api.sandbox.push.apple.com", config[0])
            self.assertEqual(json.loads(json.loads(config[1].split(" = ",1)[1])), {"aps":{"content-available":1}})
            self.assertIn('header = "apns-priority: 5"', config)
            self.assertIn('header = "apns-push-type: background"', config)
            self.assertIn('header = "apns-topic: com.homehomehooray.personal.LifeEvents"', config)
            run.return_value.stdout = b'{"reason":"Unregistered"}410'
            self.assertEqual(push.send(provider, "production", device), "invalid")
            self.assertRaises(ValueError, push.send, provider, "development", device+'"/')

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
