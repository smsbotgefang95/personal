#!/usr/bin/env python3
"""Exercise the production Books routes on loopback with an isolated private store."""

import http.client
import json
import os
import sys
import tempfile
import threading
import unittest
from contextlib import ExitStack
from http.cookies import SimpleCookie
from pathlib import Path
from unittest.mock import patch


SERVER = Path(__file__).resolve().parents[1] / "server"
KEY = "test-key-for-library-not-for-production"
LIBRARY = "/api/books"
ASSIST = LIBRARY + "/assist"
SESSION = LIBRARY + "/session"
REMEMBER = {"remember": True}
DATA = {"schema": 1, "profile": "", "books": [], "notes": [], "trials": []}
SAVE = {"baseRevision": 0, "data": DATA}
PROMPT = {"title": "Reading well", "notes": [{"id": "n1", "text": "Recall one idea."}]}


class BooksRoutes(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        home = stack.enter_context(tempfile.TemporaryDirectory())
        stack.enter_context(patch.dict(os.environ, {
            "HOME": home, "BOOKS_ADMIN_KEY": KEY, "OPENAI_API_KEY": "", "VOCAB_GIT_SYNC": "0",
        }, clear=True))
        # Match the service's direct execution from server/ and reload per-test paths.
        stack.enter_context(patch.object(sys, "path", [str(SERVER), *sys.path]))
        stack.enter_context(patch.dict(sys.modules))
        for name in ("vocabulary_api", "books_api", "books_assistant"):
            sys.modules.pop(name, None)
        network = stack.enter_context(patch("urllib.request.urlopen", side_effect=AssertionError("external request")))
        stack.callback(network.assert_not_called)
        import vocabulary_api
        import books_assistant

        self.assist = stack.enter_context(patch.object(books_assistant, "assist"))
        self.server = stack.enter_context(vocabulary_api.ThreadingHTTPServer(("127.0.0.1", 0), vocabulary_api.Handler))
        thread = threading.Thread(target=self.server.serve_forever, args=(0.02,), daemon=True)
        thread.start()
        stack.callback(thread.join)
        stack.callback(self.server.shutdown)

    def request(self, method, path=LIBRARY, payload=None, *, key=KEY, content_type="application/json",
                origin="https://personal.example.test", client=False, cookie=None):
        # Mirror nginx's forwarded HTTPS request while connecting only to loopback.
        headers = {"Content-Type": content_type, "Host": "personal.example.test",
                   "X-Forwarded-Proto": "https", "Origin": origin}
        if key is not None:
            headers["Authorization"] = "Bearer " + key
        if client:
            headers["X-Books-Client"] = "1"
        if cookie:
            headers["Cookie"] = cookie
        body = payload if payload is None or isinstance(payload, bytes) else json.dumps(payload).encode()
        connection = http.client.HTTPConnection(*self.server.server_address, timeout=5)
        try:
            connection.request(method, path, body, headers)
            response = connection.getresponse()
            raw = response.read()
            self.assertFalse(any(k.lower().startswith("access-control-") for k in response.headers))
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            self.assertNotIn(KEY.encode(), raw)
            self.assertNotIn(KEY, str(response.headers))
            self.set_cookies = response.headers.get_all("Set-Cookie", [])
            if cookie:
                self.assertNotIn(cookie.split("=", 1)[1].encode(), raw)
            return response.status, json.loads(raw)
        finally:
            connection.close()

    def session_cookie(self, max_age):
        self.assertEqual(len(self.set_cookies), 1)
        cookies = SimpleCookie(self.set_cookies[0])
        self.assertEqual(list(cookies), ["books_session"])
        cookie = cookies["books_session"]
        self.assertEqual(cookie["max-age"], str(max_age))
        self.assertEqual(cookie["path"], LIBRARY)
        self.assertEqual(cookie["domain"], "")
        self.assertTrue(cookie["secure"])
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"].lower(), "strict")
        if max_age:
            self.assertTrue(cookie.value)
        else:
            self.assertFalse(cookie.value)
        return "books_session=" + cookie.coded_value

    def remember(self):
        self.assertEqual(self.request("POST", SESSION, REMEMBER, client=True), (200, {"ok": True}))
        return self.session_cookie(30 * 24 * 60 * 60)

    def test_remembered_session_round_trip_and_revocation(self):
        session = {"cookie": self.remember(), "client": True, "key": None}
        status, first = self.request("GET", SESSION, **session)
        self.assertEqual(status, 200)
        self.assertEqual(first["revision"], 0)
        self.assertIsNone(first["data"])
        status, saved = self.request("PUT", LIBRARY, SAVE, **session)
        self.assertEqual(status, 200)
        self.assertEqual(saved["revision"], 1)
        self.assertEqual(self.request("GET", SESSION, **session), (200, saved))
        self.assertEqual(saved["data"], DATA)
        self.assist.return_value = (200, {"summary": "One idea"})
        self.assertEqual(self.request("POST", ASSIST, PROMPT, **session), self.assist.return_value)
        self.assist.assert_called_once_with(PROMPT)
        self.assertEqual(self.request("DELETE", SESSION, **session)[0], 200)
        self.session_cookie(0)
        # Replay the original cookie to check server-side invalidation after sign-out.
        for method, path, body in (("GET", SESSION, None), ("PUT", LIBRARY, SAVE), ("POST", ASSIST, PROMPT)):
            with self.subTest(method=method):
                self.assertEqual(self.request(method, path, body, **session)[0], 401)
        self.assist.assert_called_once_with(PROMPT)
        self.assertEqual(self.request("GET"), (200, saved))

    def test_remember_requires_an_explicit_choice_and_bearer_key(self):
        self.assertEqual(self.request("GET")[0], 200)
        self.assertFalse(self.set_cookies)
        self.assertEqual(self.request("GET", SESSION, client=True)[0], 401)
        for key in (None, "invalid-key"):
            self.assertEqual(self.request("POST", SESSION, REMEMBER, key=key, client=True)[0], 401)
            self.assertFalse(self.set_cookies)
        for body in ({}, {"remember": False}, {"remember": 1}):
            self.assertEqual(self.request("POST", SESSION, body, client=True)[0], 400)
            self.assertFalse(self.set_cookies)
        self.assertEqual(self.request("POST", SESSION, REMEMBER, content_type="text/plain", client=True)[0], 415)
        self.assertFalse(self.set_cookies)

    def test_signing_out_one_device_keeps_the_other_connected(self):
        first, second = self.remember(), self.remember()
        self.assertNotEqual(first, second)
        self.assertEqual(self.request("DELETE", SESSION, key=None, cookie=first, client=True)[0], 200)
        self.assertEqual(self.request("GET", SESSION, key=None, cookie=first, client=True)[0], 401)
        self.assertEqual(self.request("GET", SESSION, key=None, cookie=second, client=True)[0], 200)

    def test_cookie_access_requires_same_origin_and_client_header(self):
        other = "https://other.example.test"
        self.assertEqual(self.request("POST", SESSION, REMEMBER, client=True, origin=other)[0], 403)
        self.assertFalse(self.set_cookies)
        self.assertEqual(self.request("POST", SESSION, REMEMBER)[0], 403)
        self.assertFalse(self.set_cookies)
        cookie = self.remember()
        for method, path, body in (("GET", SESSION, None), ("PUT", LIBRARY, SAVE),
                                   ("POST", ASSIST, PROMPT), ("DELETE", SESSION, None)):
            with self.subTest(method=method):
                self.assertEqual(self.request(method, path, body, key=None, cookie=cookie,
                                              client=True, origin=other)[0], 403)
                self.assertEqual(self.request(method, path, body, key=None, cookie=cookie)[0], 403)
        self.assist.assert_not_called()
        status, library = self.request("GET", SESSION, key=None, cookie=cookie, client=True)
        self.assertEqual(status, 200)
        self.assertIsNone(library["data"])

    def test_bearer_required_before_read_write_or_assistance(self):
        for method, path, body in (("GET", LIBRARY, None), ("PUT", LIBRARY, SAVE), ("POST", ASSIST, PROMPT)):
            for key in (None, "incorrect-key"):
                with self.subTest(method=method, key=key):
                    self.assertEqual(self.request(method, path, body, key=key)[0], 401)
            with self.subTest(method=method, origin="other"):
                self.assertEqual(self.request(method, path, body, origin="https://other.example.test")[0], 403)
        self.assist.assert_not_called()
        self.assertEqual(self.request("GET")[1]["revision"], 0)

    def test_round_trip_and_stale_write(self):
        status, first = self.request("GET")
        self.assertEqual(status, 200)
        self.assertEqual(first["revision"], 0)
        self.assertIsNone(first["data"])
        status, saved = self.request("PUT", LIBRARY, SAVE)
        self.assertEqual(status, 200)
        self.assertEqual(saved["revision"], 1)
        stale = {"baseRevision": 0, "data": dict(DATA, profile="Stale change")}
        self.assertEqual(self.request("PUT", LIBRARY, stale)[0], 409)
        status, current = self.request("GET")
        self.assertEqual(status, 200)
        self.assertEqual(current["revision"], 1)
        self.assertEqual(current["data"], DATA)
        self.assist.assert_not_called()

    def test_assistant_propagates_status_and_body_without_saving(self):
        for result in ((200, {"summary": "Recall one idea."}), (503, {"error": "unavailable"})):
            self.assist.return_value = result
            self.assertEqual(self.request("POST", ASSIST, PROMPT), result)
            self.assist.assert_called_once_with(PROMPT)
            self.assist.reset_mock()
        self.assertIsNone(self.request("GET")[1]["data"])

    def test_unsupported_methods_and_invalid_body(self):
        for method, path in (("OPTIONS", LIBRARY), ("OPTIONS", ASSIST), ("OPTIONS", SESSION), ("POST", LIBRARY),
                             ("GET", ASSIST), ("PUT", ASSIST)):
            with self.subTest(method=method, path=path):
                self.assertEqual(self.request(method, path)[0], 405)
        for method, path in (("POST", ASSIST), ("PUT", LIBRARY)):
            with self.subTest(method=method):
                self.assertEqual(self.request(method, path, b"{")[0], 400)
                self.assertEqual(self.request(method, path, {}, content_type="text/plain")[0], 415)
        self.assist.assert_not_called()
        self.assertIsNone(self.request("GET")[1]["data"])


if __name__ == "__main__":
    unittest.main()
