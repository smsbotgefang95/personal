"""Browser pairing and shared journal tests with temporary HOME and no sockets."""

from http.client import HTTPMessage
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

SERVER = Path(__file__).resolve().parents[1] / "server"
sys.path.insert(0, str(SERVER))
import life_journal as journal
from vocabulary_api import Handler


HOST = "personal.homehomehooray.com"
ORIGIN = "https://" + HOST
TOKEN = "a2" * 32
DATA = {"events": [{"id": "test", "date": "2026-01-01", "notes": "Synthetic event"}],
        "deletedImportIds": [], "hiddenTopicRows": {}, "topicOrderByArea": {}, "reflections": {}}


class Request:
    """Exercise the actual route and response headers in memory."""

    life_journal_request = Handler.life_journal_request
    send_json = Handler.send_json

    def send_response(self, code):
        self.code = code

    def send_header(self, key, value):
        self.response[key] = value

    def end_headers(self):
        pass


class BrowserTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home = patch.dict(os.environ, HOME=tmp.name)
        home.start()
        self.addCleanup(home.stop)
        with journal.locked() as root:
            self.assertEqual(root, Path(tmp.name) / "personal-data" / "life-journal")
            self.root = root
            journal.register(root, "mac", journal.sha(TOKEN.encode()))
            self.assertEqual(journal.save(root, 0, DATA)[0], 200)

    def call(self, cookie=None, action="web", data=None, *, origin=ORIGIN,
             site="same-origin", host=HOST, proto="https", extra=()):
        req = Request()
        req.command = "GET" if data is None else "POST"
        req.path = "/api/life-journal"
        req.headers, req.response = HTTPMessage(), HTTPMessage()
        for name, value in [("Host", host), ("X-Forwarded-Proto", proto),
                            ("Sec-Fetch-Site", site), ("Origin", origin), ("Cookie", cookie),
                            ("X-Life-Journal", action), *extra]:
            if value is not None:
                req.headers[name] = value
        raw = journal.encode(data)
        req.headers["Content-Length"] = str(len(raw))
        req.headers["Content-Type"] = "application/json"
        req.rfile, req.wfile = BytesIO(raw), BytesIO()
        getattr(Handler, "do_" + req.command)(req)
        self.assertNotIn("Access-Control-Allow-Origin", req.response)
        self.assertEqual(req.response["Cache-Control"], "no-store")
        self.assertLessEqual(len(req.response.get_all("Set-Cookie", [])), 1)
        return req.code, json.loads(req.wfile.getvalue()), req.response.get("Set-Cookie")

    def cli(self, *args, ok=True, stdin=b""):
        result = subprocess.run([sys.executable, "-B", str(SERVER / "life_journal.py"), *args],
                                input=stdin, capture_output=True, timeout=10)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stdout

    def pair(self, label=None, old=None):
        code, response, header = self.call(old, "pair", {})
        self.assertEqual(code, 200)
        self.assertEqual(response.keys(), {"requestId"})
        key = response["requestId"]
        self.assertRegex(key, "^[0-9a-f]{24}$")
        token, *attrs = header.split("; ")
        self.assertEqual(set(attrs), {"Secure", "HttpOnly", "SameSite=Strict",
                                      "Path=/api/life-journal", "Max-Age=15552000"})
        self.assertRegex(token, "^__Secure-LifeJournal=[0-9a-f]{64}$")
        self.assertEqual(self.call(token)[0], 401)
        if label:
            self.cli("approve-web", key, label)
        return token, key

    def test_browser_cannot_register_push_token(self):
        cookie, _ = self.pair("reader")
        code, _, _ = self.call(cookie, data={"kind":"registerPush", "token":"ab"*32,
            "environment":"development"}, extra=[("X-Life-Action","1")])
        self.assertIn(code, (400,423))
        with journal.locked() as root:
            self.assertEqual(journal.push_devices(root), {})

    def test_pending_pairing_cli_and_private_files(self):
        cookie, key = self.pair()
        token = cookie.split("=")[1]
        self.assertNotIn(key, token)
        self.assertEqual(self.call(cookie, data={"revision": 1, "data": DATA})[0], 401)
        self.cli("approve-web", key, "../oops", ok=False)
        self.cli("approve-web", key, "mac", ok=False)
        self.cli("approve-web", key + "0", "browser", ok=False)
        self.cli("approve-web", key, "browser")
        self.cli("approve-web", key, "second", ok=False)
        self.cli("register", "browser", stdin=b"d" * 64, ok=False)
        self.assertEqual(self.call(cookie, origin=None)[:2], (200, {"revision": 1, "data": DATA}))
        self.assertEqual(self.call(cookie, "pair", {})[0], 409)
        status = self.cli("status")
        self.assertEqual(json.loads(status)["devices"], ["browser", "mac"])
        self.assertEqual(json.loads(status)["lastRead"]["browser"]["revision"], 1)
        self.assertNotIn(token.encode(), status)
        self.assertNotIn(journal.sha(token.encode()).encode(), status)
        self.assertNotIn(key.encode(), status)
        for path in self.root.rglob("*"):
            self.assertFalse(path.stat().st_mode & 0o077)
            if path.is_file():
                self.assertNotIn(token.encode(), path.read_bytes())

    def test_legacy_data_requires_explicit_paired_transfer(self):
        legacy = {"baseline": [{"notes": "old sample"}], "directory": {"known": ["Sample"]}}
        journal.write(self.root / "web-data.json", legacy)
        transfer = [("X-Life-Transfer", "baseline")]
        self.assertEqual(self.call(extra=transfer)[0], 401)
        native = [("Authorization", "Bearer " + TOKEN)]
        self.assertNotIn("directory", self.call(action=None, extra=native)[1])
        self.assertEqual(self.call(action=None, extra=native + transfer)[0], 403)
        cookie, _ = self.pair("test-web")
        current = self.call(cookie)[1]
        self.assertEqual(current["directory"], legacy["directory"])
        self.assertNotIn("baseline", current)
        self.assertEqual(self.call(cookie, extra=transfer)[1], {"baseline": legacy["baseline"]})
        self.assertEqual(journal.load(self.root)["data"], DATA)
        self.cli("install-web-data", stdin=b'{"baseline":[]}', ok=False)

    def test_csrf_and_forgery(self):
        cookie, key = self.pair("browser")
        for action, data in (("pair", {}), ("signout", {}), ("web", None), ("web", {})):
            for bad in (dict(origin="https://other.invalid"), dict(site="cross-site"),
                        dict(site=None), dict(site="same-site"), dict(host="other.invalid"),
                        dict(proto="http"), dict(extra=[("X-Life-Journal", "web")]),
                        dict(extra=[("Authorization", "Bearer " + TOKEN)])):
                self.assertEqual(self.call(cookie, action, data, **bad)[0], 403)
            if data is not None:
                self.assertEqual(self.call(cookie, action, data, origin=None)[0], 403)
        for invalid in (None, cookie[:-1], cookie.split("=")[0] + "=" + key,
                        cookie.split("=")[0] + "=" + TOKEN, cookie + "; " + cookie):
            self.assertEqual(self.call(invalid)[0], 401)
        self.assertEqual(self.call(cookie, action=None)[0], 401)
        self.assertEqual(self.call(cookie, action=None, data={"revision": 1, "data": DATA})[0], 401)
        self.assertEqual(self.call(cookie, "signout")[0], 405)
        self.assertEqual(self.call(action="pair", data={"requestId": key})[0], 400)
        self.assertEqual(self.call("other=test; " + cookie)[0], 200)

    def test_expiry_and_bound(self):
        cookie, key = self.pair()
        with patch.object(journal, "MAX_PENDING", 1):
            self.assertEqual(self.call(action="pair", data={})[0], 429)
            with patch.object(journal.time, "time", return_value=time.time() + journal.PAIR_AGE + 1):
                with journal.locked() as root, self.assertRaises(ValueError):
                    journal.approve_web(root, key, "expired")
                self.assertEqual(self.call(action="pair", data={})[0], 200)
        self.cli("approve-web", key, "expired", ok=False)
        self.assertEqual(self.call(cookie)[0], 401)
        approved, _ = self.pair("browser")
        with patch.object(journal.time, "time", return_value=time.time() + journal.WEB_AGE + 1):
            self.assertEqual(self.call(approved)[0], 401)
            self.assertEqual(self.call(approved, data={"revision": 1, "data": DATA})[0], 401)

    def test_signout_revoke_and_repair(self):
        old, key = self.pair()
        new, replacement = self.pair(old=old)
        self.cli("approve-web", key, "old", ok=False)
        self.assertEqual(self.call(new, "signout", {})[0], 200)
        self.cli("approve-web", replacement, "new", ok=False)
        first, _ = self.pair("chrome")
        second, _ = self.pair("safari")
        self.assertEqual(self.call(first)[0], 200)
        code, _, header = self.call(first, "signout", {})
        self.assertEqual(code, 200)
        self.assertIn("Max-Age=0", header)
        self.assertNotIn(first, header)
        self.assertEqual(self.call(first)[0], 401)
        self.assertEqual(self.call(second)[0], 200)
        self.cli("revoke-web", "safari")
        self.assertEqual(self.call(second)[0], 401)
        self.cli("revoke-web", "mac", ok=False)
        self.pair("chrome")
        self.assertNotIn("chrome", json.loads(self.cli("status"))["lastRead"])

    def test_shared_revision_and_recheck_before_write(self):
        browser, _ = self.pair("browser")
        data = dict(DATA, reflections={"2026": "test"})
        native = dict(action=None, site=None, origin=None, extra=[("Authorization", "Bearer " + TOKEN)])
        self.assertEqual(self.call(browser, data={"data": data})[0], 400)
        update = {"revision": 1, "data": data}
        self.assertEqual(self.call(browser, data=update)[0], 200)
        self.assertEqual(self.call(**native)[1], {"revision": 2, "data": data})
        self.assertEqual(self.call(browser, data=update)[:2], (409, {"revision": 2, "data": data}))
        self.assertEqual(self.call(**native, data={"revision": 2, "data": dict(data, flag=1)})[0], 200)
        self.assertEqual(self.call(browser)[1]["data"]["flag"], 1)
        body = journal.body

        def revoked_during_read(request):
            self.cli("revoke-web", "browser")
            return body(request)

        with patch.object(journal, "body", revoked_during_read):
            self.assertEqual(self.call(browser, data={"revision": 3, "data": data})[0], 401)
        self.assertEqual(self.call(**native)[1]["revision"], 3)


    def test_idle_reauthentication_covers_writes_and_transfer(self):
        cookie, _ = self.pair("chrome")
        extra = [("X-Life-Action", "1")]
        def act(kind, **values):
            return self.call(cookie, data={"kind": kind, **values}, extra=extra)
        def issue():
            result = self.call(action=None, data={"kind": "code"},
                               extra=extra + [("Authorization", "Bearer " + TOKEN)])
            self.assertEqual(result[0], 200)
            return result[1]["code"]
        self.assertEqual(act("delay", minutes=2)[0], 400)
        self.assertEqual(act("delay", minutes=1)[1]["seconds"], 60)
        self.assertEqual(act("code")[0], 400)
        start = time.time()
        with patch.object(journal.time, "time", return_value=start + 48):
            response = self.call(cookie, extra=[("X-Life-Privacy", "1")])
            self.assertEqual(response[1]["privacy"]["seconds"], 12)
        with patch.object(journal.time, "time", return_value=start + 61):
            self.assertEqual(self.call(cookie)[0], 423)
            self.assertEqual(self.call(cookie, extra=[("X-Life-Transfer", "baseline")])[0], 423)
            self.assertEqual(act("history", id="test")[0], 423)
            self.assertEqual(act("activity")[0], 423)
            self.assertEqual(self.call(cookie, data={"revision": 1, "data": DATA})[0], 423)
            code = issue()
            self.assertEqual(act("unlock", code=code)[0], 200)
            self.assertEqual(self.call(cookie)[0], 200)
            self.assertEqual(act("lock")[0], 200)
            self.assertEqual(act("unlock", code=code)[0], 423)
            code = issue()
            for _ in range(5):
                self.assertEqual(act("unlock", code="wrong")[0], 423)
            self.assertEqual(act("unlock", code=code)[0], 423)
            code = issue()
        with patch.object(journal.time, "time", return_value=start + 182):
            self.assertEqual(act("unlock", code=code)[0], 423)
        self.assertEqual(journal.load(self.root)["revision"], 1)

    def test_history_and_backup_receipts(self):
        cookie, _ = self.pair("browser")
        extra = [("X-Life-Action", "1")]
        snapshot = json.loads(self.cli("backup-export"))
        self.assertEqual(set(snapshot), {"data", "revision", "sha256"})
        self.assertEqual(snapshot["data"], DATA)
        proof = journal.encode({k: v for k, v in snapshot.items() if k != "data"})
        self.cli("backup-verified", stdin=proof)
        receipt = self.call(cookie, data={"kind": "backup"}, extra=extra)[1]["receipt"]
        self.assertEqual(set(receipt), {"revision", "entries", "verifiedAt"})
        for number in range(1, 30):
            data = json.loads(json.dumps(DATA))
            data["events"][0]["notes"] = str(number)
            self.assertEqual(self.call(cookie, data={"revision": number, "data": data})[0], 200)
        self.cli("backup-verified", stdin=proof, ok=False)
        versions = self.call(cookie, data={"kind": "history", "id": "test"}, extra=extra)[1]
        self.assertEqual(versions["revision"], 30)
        self.assertEqual([v["revision"] for v in versions["versions"]], [*range(29, 5, -1), 1])
        self.assertEqual(versions["versions"][-1]["event"], DATA["events"][0])
        self.assertEqual(self.call(cookie, data={"kind": "history", "id": "missing"}, extra=extra)[0], 404)


if __name__ == "__main__":
    unittest.main()
