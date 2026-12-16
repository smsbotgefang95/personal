#!/usr/bin/env python3
"""Exercise Books storage in a temporary HOME. No network or live credentials."""
import io
import json
import os
import secrets
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from email.message import Message
from http.cookies import SimpleCookie
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import books_api as api


def library(title="The Art of Learning"):
    return {
        "schema": 1, "profile": "Small business owner",
        "books": [{"id": "b", "title": title, "ratings": {"Overall": 5}, "author": "Josh Waitzkin",
                   "category": "Memoir", "status": "Reading", "started": "2026-05-01", "finished": "",
                   "review": "", "summary": "", "sources": [{"noteId": "n", "text": "Pause."}]}],
        "notes": [{"id": "n", "bookId": "b", "text": "反思", "tags": ["practice"], "kind": "Idea",
                   "area": "Work", "page": "14", "situation": "", "step": 1, "next": "2026-05-08",
                   "reviews": [{"date": "2026-05-02", "remembered": True}]}],
        "trials": [{"id": "t", "bookId": "b", "noteId": "n", "action": "Pause before calls.",
                    "measure": "", "recall": "", "principle": "", "status": "active", "due": "2026-05-08",
                    "history": [{"date": "2026-05-03", "decision": "later", "result": "No calls.",
                                 "action": "Pause before calls.", "value": 0}]}],
        "reflections": [{"id": "r", "date": "2026-05-03", "text": "Wait until next week."}],
    }


class BooksStorageTests(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.token = secrets.token_urlsafe(32)
        env = patch.dict(os.environ, {"HOME": home.name, "BOOKS_ADMIN_KEY": self.token}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.root = Path(home.name) / "personal-data"
        self.path = self.root / "books" / "library.json"

    def request(self, method="GET", body=None, auth=True, extra=(), content_type="application/json",
                assist=None, size=None, session=False):
        headers = Message()
        headers["Host"] = "personal.homehomehooray.com"
        headers["X-Forwarded-Proto"] = "https"
        if auth:
            headers["Authorization"] = "Bearer " + self.token
        for name, value in extra:
            headers[name] = value
        raw = body if isinstance(body, bytes) else json.dumps(body).encode() if body is not None else b""
        if method in ("POST", "PUT"):
            headers["Content-Type"] = content_type
            headers["Content-Length"] = str(len(raw) if size is None else size)
        reply = Mock()
        handler = SimpleNamespace(command=method, headers=headers, rfile=io.BytesIO(raw), send_json=reply)
        if session:
            api.handle_session(handler)
        elif assist is None:
            api.handle(handler)
        else:
            api.handle_assist(handler, assist)
        reply.assert_called_once()
        if session:
            self.assertIs(reply.call_args.kwargs["cors"], False)
            return (*reply.call_args.args, reply.call_args.kwargs.get("set_cookie"))
        self.assertEqual(reply.call_args.kwargs, {"cors": False})
        return reply.call_args.args

    def put(self, revision, data, **kwargs):
        return self.request("PUT", {"baseRevision": revision, "data": data}, **kwargs)

    def session(self, method="GET", cookie=None, extra=(), **kwargs):
        headers = [("X-Books-Client", "1"), *extra]
        if cookie is not None:
            headers.append(("Cookie", f"other=1; books_session={cookie}"))
        return self.request(method, session=True, auth=method == "POST", extra=headers, **kwargs)

    def remember(self, cookie=None):
        status, data, header = self.session("POST", cookie, body={"remember": True})
        self.assertEqual((status, data), (200, {"ok": True}))
        morsel = SimpleCookie(header)["books_session"]
        self.assertEqual(morsel["path"], "/api/books")
        self.assertEqual(morsel["domain"], "")
        self.assertEqual(morsel["max-age"], "2592000")
        self.assertTrue(morsel["secure"] and morsel["httponly"])
        self.assertEqual(morsel["samesite"], "Strict")
        self.assertRegex(morsel.value, "^[A-Za-z0-9_-]{43}$")
        return morsel.value

    def test_session_is_optional_and_bearer_cannot_be_replaced_by_cookie(self):
        for body in ({}, {"remember": 1}, {"remember": False}, {"remember": True, "extra": 1}):
            self.assertEqual(self.session("POST", body=body), (400, {"error": "explicit_opt_in_required"}, None))
        self.assertEqual(self.session("GET", extra=[("Authorization", "Bearer " + self.token)])[0], 401)
        self.assertFalse(self.root.exists())
        token = self.remember()
        headers = [("Cookie", f"books_session={token}"), ("X-Books-Client", "1")]
        self.assertEqual(self.request("POST", {"remember": True}, auth=False, extra=headers, session=True)[0], 401)
        self.assertEqual(self.request(auth=False, extra=headers + [("Authorization", "Bearer bad")])[0], 401)
        self.assertEqual(self.request(auth=False, extra=headers + [headers[0]])[0], 401)
        self.assertEqual(self.request(auth=False, extra=headers + [headers[1]])[0], 403)
        self.assertEqual(self.session(cookie=token, extra=[("Sec-Fetch-Site", "same-site")])[0], 403)
        result = self.put(0, library(), auth=False, extra=headers)
        self.assertEqual(result[0], 200)
        self.assertEqual(self.session(cookie=token), (*result, None))
        for file in self.path.parent.iterdir():
            self.assertNotIn(token, file.read_text())
            self.assertNotIn(self.token, file.read_text())
            self.assertEqual(file.stat().st_mode & 0o777, 0o600)

    def test_session_expiration_is_absolute_and_logout_clears_stale_cookies(self):
        start = 1800000000
        with patch.object(api.time, "time", return_value=start):
            token = self.remember()
        with patch.object(api.time, "time", return_value=start + 2591999):
            self.assertEqual(self.session(cookie=token)[0], 200)
        with patch.object(api.time, "time", return_value=start + 2592000):
            self.assertEqual(self.session(cookie=token)[0], 401)
            del os.environ["BOOKS_ADMIN_KEY"]
            for cookie in (token, None, "bad", secrets.token_urlsafe(32)):
                status, data, header = self.session("DELETE", cookie)
                self.assertEqual((status, data), (200, {"ok": True}))
                cleared = SimpleCookie(header)["books_session"]
                self.assertEqual(cleared.value, "")
                self.assertEqual(cleared["max-age"], "0")
                self.assertEqual(cleared["path"], "/api/books")
            self.assertEqual(json.loads((self.path.parent / "sessions.json").read_text()), {})

    def test_key_rotation_and_on_disk_expiry_tampering_invalidate_sessions(self):
        token = self.remember()
        os.environ["BOOKS_ADMIN_KEY"] = secrets.token_urlsafe(32)
        self.assertEqual(self.session(cookie=token)[0], 401)
        self.assertEqual(self.request(auth=False, extra=[
            ("X-Books-Client", "1"), ("Cookie", "books_session=" + token)])[0], 401)
        self.token = os.environ["BOOKS_ADMIN_KEY"]
        token = self.remember()
        path = self.path.parent / "sessions.json"
        records = json.loads(path.read_text())
        for entry in records.values():
            entry["expires"] += 600
        path.write_text(json.dumps(records))
        self.assertEqual(self.session(cookie=token)[0], 401)
        self.assertEqual(self.request()[0], 200)

    def test_sessions_rotate_per_browser_and_preserve_concurrent_logins(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            tokens = list(pool.map(self.remember, [None] * 4))
        self.assertEqual(len(set(tokens)), 4)
        replacement = self.remember(tokens[0])
        self.assertEqual(self.session(cookie=tokens[0])[0], 401)
        self.assertEqual(self.session(cookie=replacement)[0], 200)
        self.assertEqual(self.session("DELETE", replacement)[0], 200)
        self.assertEqual(self.session(cookie=replacement)[0], 401)
        for token in tokens[1:]:
            self.assertEqual(self.session(cookie=token)[0], 200)

    def test_unsafe_session_storage_fails_closed_and_logout_still_expires_cookie(self):
        token = self.remember()
        path = self.path.parent / "sessions.json"
        path.chmod(0o644)
        self.assertEqual(self.session(cookie=token)[0], 503)
        self.assertEqual(self.session("POST", body={"remember": True})[0], 503)
        self.assertEqual(self.request()[0], 200)
        status, data, header = self.session("DELETE", token)
        self.assertEqual((status, data), (503, {"error": "revocation_failed"}))
        self.assertEqual(SimpleCookie(header)["books_session"]["max-age"], "0")

    def test_private_read_write_and_backup(self):
        self.assertEqual(self.request(), (200, {"revision": 0, "data": None, "updatedAt": None}))
        self.assertFalse(self.path.exists())
        status, first = self.put(0, library(), extra=[
            ("Origin", "https://personal.homehomehooray.com"), ("Sec-Fetch-Site", "same-origin")])
        self.assertEqual(status, 200)
        self.assertEqual(first["revision"], 1)
        self.assertTrue(first["updatedAt"].endswith("Z"))
        self.assertEqual(first["data"], library())
        self.assertEqual(self.request(), (200, first))
        self.assertEqual(self.put(1, library()), (200, first))
        self.assertEqual(self.path.parent.stat().st_mode & 0o777, 0o700)
        self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])
        self.assertNotIn(self.token, self.path.read_text())
        self.assertEqual(self.put(0, library("Stale")), (409, {"error": "revision_conflict", "revision": 1}))
        self.assertEqual(self.request(), (200, first))
        status, second = self.put(1, library("Next"))
        self.assertEqual(status, 200)
        self.assertEqual(second["revision"], 2)
        backup, = self.path.parent.glob("library.backup.*.json")
        self.assertEqual(backup.stat().st_mode & 0o777, 0o600)
        self.assertEqual(json.loads(backup.read_text()), first)
        self.assertEqual(self.request(), (200, second))

    def test_auth_is_required_even_if_other_site_credentials_exist(self):
        self.assertEqual(self.request(auth=False)[0], 401)
        self.assertEqual(self.put(0, library(), auth=False)[0], 401)
        self.assertEqual(self.request(auth=False, extra=[("Authorization", "Bearer unrelated")])[0], 401)
        self.assertEqual(self.request(extra=[("Authorization", "Bearer " + self.token)])[0], 401)
        os.environ["VOCAB_ADMIN_KEY"] = os.environ.pop("BOOKS_ADMIN_KEY")
        self.assertEqual(self.request()[0], 503)
        self.assertEqual(self.put(0, library())[0], 503)
        self.assertFalse(self.root.exists())
        self.root.mkdir()
        keyfile = self.root / "books.key"
        keyfile.write_text(self.token + "\n")
        keyfile.chmod(0o644)
        self.assertEqual(self.request()[0], 503)
        keyfile.chmod(0o600)
        self.assertEqual(self.request()[0], 200)
        os.environ["BOOKS_ADMIN_KEY"] = ""
        self.assertEqual(self.request()[0], 503)
        del os.environ["BOOKS_ADMIN_KEY"]
        keyfile.write_text("short")
        self.assertEqual(self.request()[0], 503)

    def test_unsafe_symlinks_and_file_modes_are_rejected(self):
        original = self.put(0, library())
        self.path.chmod(0o644)
        self.assertEqual(self.request()[0], 503)
        self.path.chmod(0o600)
        self.assertEqual(self.request(), original)
        moved = self.path.with_name("moved.json")
        self.path.rename(moved)
        self.path.symlink_to(moved)
        self.assertEqual(self.request()[0], 503)
        self.assertEqual(self.put(1, library("New"))[0], 503)
        self.assertEqual(json.loads(moved.read_text()), original[1])
        token_file = self.root / "indirect"
        token_file.write_text(os.environ.pop("BOOKS_ADMIN_KEY"))
        token_file.chmod(0o600)
        (self.root / "books.key").symlink_to(token_file)
        self.assertEqual(self.request()[1]["error"], "books_not_configured")

    def test_reject_cross_origin_and_ambiguous_requests(self):
        self.assertEqual(self.request("OPTIONS")[0], 405)
        self.assertEqual(self.request("POST", {})[0], 405)
        for header in [("Origin", "https://other.example"), ("Sec-Fetch-Site", "same-site")]:
            self.assertEqual(self.request(extra=[header])[0], 403)
            self.assertEqual(self.put(0, library(), extra=[header])[0], 403)
        self.assertEqual(self.put(0, library(), content_type="text/plain")[0], 415)
        for extra in [("Transfer-Encoding", "chunked"), ("Content-Length", "0"),
                      ("Content-Type", "application/json")]:
            self.assertIn(self.put(0, library(), extra=[extra])[0], (400, 415))
        self.assertEqual(self.put(0, library(), size=api.MAX_BYTES + 1)[0], 413)
        self.assertEqual(self.put(0, library(), size=api.MAX_BYTES)[0], 400)
        self.assertFalse(self.path.exists())

    def test_reject_invalid_updates_without_silent_loss(self):
        self.put(0, library())
        original = self.path.read_bytes()
        for raw in (b"{", b"null", b'{"x":1,"x":2}', b'{"x":1e900}', b'{"x":NaN}', b'{"x":"\\ud800"}'):
            self.assertEqual(self.request("PUT", raw)[1]["error"], "invalid_json")
        for revision in (False, 1.0, "1", None, -1):
            self.assertEqual(self.put(revision, library())[0], 400)
        for data in (None, {}, dict(library(), schema=True), dict(library(), profile=[]),
                     library(" "), dict(library(), books=[]), dict(library(), notes=[]),
                     dict(library(), notes=library()["notes"] * 2), dict(library(), trials=[{}])):
            self.assertEqual(self.put(1, data)[0], 400)
        for collection, field, value in (
            ("books", "ratings", {"Overall": True}), ("books", "title", "📖" * 101),
            ("notes", "step", 6), ("notes", "reviews", [{"remembered": True}]),
            ("trials", "due", ""), ("trials", "noteId", "orphan"),
            ("reflections", "date", "2026-02-29"),
        ):
            data = library()
            data[collection][0][field] = value
            self.assertEqual(self.put(1, data)[0], 400)
        self.assertEqual(self.path.read_bytes(), original)

    def test_links_dates_and_completed_work_match_browser_validation(self):
        data = library()
        data["books"].append(dict(data["books"][0], id="other", sources=[]))
        data["notes"].append(dict(data["notes"][0], id="foreign", bookId="other"))
        for collection, updates in (
            ("books", {"summarySource": "x" * 101}), ("books", {"sources": None}),
            ("books", {"sources": [{"text": "source", "noteId": "foreign"}]}),
            ("books", {"sources": [{"text": "source", "noteId": "missing"}]}),
            ("books", {"finished": "2026-04-30"}), ("notes", {"next": ""}), ("notes", {"step": 5}),
            ("trials", {"status": "kept", "principle": " ", "due": ""}),
            ("trials", {"principle": "Still active"}),
            ("trials", {"history": [dict(data["trials"][0]["history"][0], value=5)]}),
        ):
            with self.subTest(collection=collection, updates=updates):
                changed = [dict(data[collection][0], **updates), *data[collection][1:]]
                self.assertEqual(self.put(0, {**data, collection: changed})[0], 400)
        self.assertFalse(self.path.exists())
        data["books"][0].update(summarySource="My notes", finished="2026-05-09", status="Finished")
        data["notes"][0].update(step=5, next="")
        data["trials"][0].update(status="kept", principle="Pause before calls.", due="")
        self.assertEqual(self.put(0, data)[0], 200)
        self.assertEqual(self.request()[1]["data"], data)

    def test_corrupt_or_missing_library_does_not_start_over(self):
        self.put(0, library())
        self.put(1, library("Two"))
        for raw in (b"{", b'{"data":{},"revision":1,"updatedAt":"yesterday"}', None):
            if raw is None:
                self.path.unlink()
            else:
                self.path.write_bytes(raw)
            self.assertEqual(self.request()[0], 503)
            self.assertEqual(self.put(0, library("Three"))[0], 503)
            self.assertEqual(self.path.read_bytes() if self.path.exists() else None, raw)

    def test_failed_backup_prevents_overwrite_and_cleans_temp(self):
        first = self.put(0, library())
        with patch.object(api.os, "replace", side_effect=OSError("disk full")):
            self.assertEqual(self.put(1, library("Next"))[0], 503)
        self.assertEqual(self.request(), first)
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def test_backups_are_bounded(self):
        for revision in range(api.BACKUP_COUNT + 4):
            self.assertEqual(self.put(revision, library(str(revision)))[0], 200)
        saved = sorted(json.loads(file.read_text())["revision"]
                       for file in self.path.parent.glob("library.backup.*.json"))
        self.assertEqual(saved, list(range(4, api.BACKUP_COUNT + 4)))

    def test_concurrent_edits_cannot_clobber_each_other(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            edits = list(pool.map(lambda n: self.put(0, library(str(n))), range(4)))
        self.assertEqual(sorted(status for status, _ in edits), [200, 409, 409, 409])
        self.assertEqual(self.request(), next(result for result in edits if result[0] == 200))

    def test_assist_checks_before_forwarding_and_never_saves(self):
        assist = Mock(return_value=(200, {"summary": "Practice"}))
        self.assertEqual(self.request("GET", assist=assist)[0], 405)
        self.assertEqual(self.request("POST", {}, auth=False, assist=assist)[0], 401)
        self.assertEqual(self.request("POST", {}, assist=assist, size=api.ASSIST_MAX_BYTES + 1)[0], 413)
        self.assertEqual(self.request("POST", b"broken", assist=assist)[0], 400)
        assist.assert_not_called()
        self.assertEqual(self.request("POST", {"title": "A"}, assist=assist), (200, {"summary": "Practice"}))
        assist.assert_called_once_with({"title": "A"})
        self.assertFalse(self.root.exists())


if __name__ == "__main__":
    unittest.main()
