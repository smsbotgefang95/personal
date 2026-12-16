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
from pathlib import Path
from unittest.mock import patch


SERVER = Path(__file__).resolve().parents[1] / "server"
KEY = "test-key-for-library-not-for-production"
LIBRARY = "/api/books"
ASSIST = LIBRARY + "/assist"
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
                origin="https://personal.example.test"):
        # Mirror nginx's forwarded HTTPS request while connecting only to loopback.
        headers = {"Content-Type": content_type, "Host": "personal.example.test",
                   "X-Forwarded-Proto": "https", "Origin": origin}
        if key is not None:
            headers["Authorization"] = "Bearer " + key
        body = payload if payload is None or isinstance(payload, bytes) else json.dumps(payload).encode()
        connection = http.client.HTTPConnection(*self.server.server_address, timeout=5)
        try:
            connection.request(method, path, body, headers)
            response = connection.getresponse()
            raw = response.read()
            self.assertFalse(any(k.lower().startswith("access-control-") for k in response.headers))
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            self.assertNotIn(KEY.encode(), raw)
            return response.status, json.loads(raw)
        finally:
            connection.close()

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
        for method, path in (("OPTIONS", LIBRARY), ("OPTIONS", ASSIST), ("POST", LIBRARY),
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
