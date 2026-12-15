#!/usr/bin/env python3
"""Run the word progress handler against in-memory HTTP and a temporary HOME."""
import concurrent.futures
import http.client
import importlib.util
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
PATH = "/api/citizenship/word-progress"
ORIGIN = "https://personal.homehomehooray.com"


class WordProgressTests(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        spec = importlib.util.spec_from_file_location("personal_api", ROOT / "server/vocabulary_api.py")
        self.api = importlib.util.module_from_spec(spec)
        with patch.dict(os.environ, {"HOME": home.name}, clear=True):
            spec.loader.exec_module(self.api)
        self.path = Path(home.name) / "personal-data/word-progress.json"
        self.assertEqual(self.api.WORD_PROGRESS_DATA_PATH, self.path)
        self.api.run_git = self.fail

    def request(self, method="GET", data=None, *, extra=(), content_type="application/json", length=None):
        class Handler(self.api.Handler):
            def setup(self):
                self.rfile, self.wfile = self.request

            def finish(self):
                pass

            def log_message(self, *args):
                pass

        raw = data if isinstance(data, bytes) else json.dumps(data).encode() if data is not None else b""
        lines = [f"{method} {PATH} HTTP/1.1", "Host: personal.homehomehooray.com",
                 "X-Forwarded-Proto: https", *extra]
        if method == "POST":
            lines += [f"Content-Length: {len(raw) if length is None else length}", f"Content-Type: {content_type}"]
        source = io.BytesIO(("\r\n".join(lines) + "\r\n\r\n").encode() + raw)
        output = io.BytesIO()
        Handler((source, output), ("127.0.0.1", 0), None)
        output.seek(0)
        response = http.client.HTTPResponse(SimpleNamespace(makefile=lambda mode: output))
        response.begin()
        self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
        self.assertEqual(response.getheader("Cache-Control"), "no-store")
        return response.status, json.loads(response.read())

    def post(self, changes, **kwargs):
        return self.request("POST", {"changes": changes}, **kwargs)

    def test_initial_store_explicit_auto_and_retries(self):
        self.assertEqual(self.request(), (200, {"progress": {}, "updatedAt": None}))
        self.assertFalse(self.path.exists())
        changes = {"constitution": {"value": "auto"}, "don't": {"base": None, "value": "learning"}}
        status, first = self.post(changes, extra=[f"Origin: {ORIGIN}", "Sec-Fetch-Site: same-origin"],
                                  content_type="application/json; charset=utf-8")
        self.assertEqual(status, 200)
        self.assertTrue(first["ok"])
        self.assertEqual(first["conflicts"], [])
        self.assertEqual(first["progress"], {"constitution": "auto", "don't": "learning"})
        self.assertTrue(first["updatedAt"].endswith("Z"))
        self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)
        with patch.object(self.api, "atomic_write", side_effect=AssertionError("retry wrote data")):
            self.assertEqual(self.post(changes), (200, first))
        self.assertEqual(self.request(), (200, {"progress": first["progress"], "updatedAt": first["updatedAt"]}))
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def test_partial_conflict_and_deliberate_resolution(self):
        self.post({"day": {"value": "auto"}, "law": {"value": "review"}})
        edit = {"day": {"value": "tolearn"}, "law": {"base": "review", "value": "learned"},
                "government": {"base": None, "value": "learning"}}
        status, result = self.post(edit)
        self.assertEqual(status, 200)
        self.assertTrue(result["ok"])
        self.assertEqual(result["conflicts"], ["day"])
        self.assertEqual(result["progress"], {"day": "auto", "law": "learned", "government": "learning"})
        self.assertEqual(self.post(edit), (200, result))
        outcome = self.post({"day": {"base": "auto", "value": "tolearn"}})[1]
        self.assertEqual(outcome["conflicts"], [])
        self.assertEqual(outcome["progress"]["day"], "tolearn")

    def test_concurrent_updates(self):
        def update(item):
            key, value = item
            return self.post({key: {"value": value}})[1]

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(update, [("law", "review"), ("law", "learned"), ("vote", "auto"), ("house", "learning")]))
        self.assertEqual(sum(result["conflicts"] == ["law"] for result in results), 1)
        saved = self.request()[1]["progress"]
        self.assertIn(saved.pop("law"), {"review", "learned"})
        self.assertEqual(saved, {"vote": "auto", "house": "learning"})

    def test_full_deck(self):
        words = json.loads((ROOT / "ios/Citizenship/Resources/citizenship.json").read_bytes())["words"]
        changes = {word["id"]: {"base": None, "value": "learning"} for word in words}
        self.assertEqual(len(changes), 407)
        self.assertEqual(self.post(changes)[0], 200)
        self.assertEqual(self.request()[1]["progress"], dict.fromkeys(changes, "learning"))

    def test_invalid_batches_are_rejected_as_a_unit(self):
        valid = {"value": "learned"}
        for invalid in (None, {}, [], {"value": "mastered"}, {"value": "auto", "extra": 1},
                        {"value": {}}, {"value": None}, {"base": [], **valid}, {"base": "unknown", **valid}):
            self.assertEqual(self.post({"vote": valid, "law": invalid})[0], 400)
        for key in ("other-key", "State", " law", "__proto__", "United", "vot"):
            self.assertEqual(self.post({key: valid})[0], 400)
        for raw in (b"", b"\xff", b"null", b"[]", b"{}", b'{"changes":null}', b'{"changes":{}}',
                    b'{"changes":{"law":{"value":"review","value":"learned"}}}', b"[" * 3000):
            self.assertEqual(self.request("POST", raw)[0], 400)
        self.assertFalse(self.path.exists())

    def test_request_boundaries(self):
        changes = {"day": {"value": "review"}}
        for extra in (["Origin: https://other.example"], ["Origin: null"], ["Sec-Fetch-Site: cross-site"],
                      [f"Origin: {ORIGIN}", "Origin: https://other.example"]):
            self.assertEqual(self.post(changes, extra=extra)[0], 403)
        self.assertEqual(self.request("OPTIONS")[0], 405)
        self.assertEqual(self.post(changes, content_type="text/plain")[0], 415)
        self.assertEqual(self.post(changes, extra=["Content-Type: text/plain"])[0], 415)
        self.assertEqual(self.post(changes, extra=["Content-Length: 0"])[0], 400)
        self.assertEqual(self.post(changes, extra=["Transfer-Encoding: chunked"])[0], 400)
        for length in ("-1", "abc", 1000):
            self.assertEqual(self.post(changes, length=length)[0], 400)
        self.assertEqual(self.post(changes, length=65537)[0], 413)
        self.assertFalse(self.path.exists())

    def test_damaged_store_is_never_overwritten(self):
        self.path.parent.mkdir()
        for raw in (b"broken", b"null", b"{}", b"x" * 65537, b'{"progress":{},"updatedAt":false}',
                    b'{"progress":{"law":"unknown"},"updatedAt":null}', b'{"progress":{"unknown":"auto"},"updatedAt":null}',
                    b'{"progress":{},"progress":{"law":"auto"},"updatedAt":null}'):
            self.path.write_bytes(raw)
            self.assertEqual(self.request()[0], 503)
            self.assertEqual(self.post({"law": {"value": "review"}})[0], 503)
            self.assertEqual(self.path.read_bytes(), raw)

    def test_other_personal_data_is_separate(self):
        for path in (self.api.QUESTION_PROGRESS_DATA_PATH, self.api.DATA_PATH):
            with patch.object(self.api, "WORD_PROGRESS_DATA_PATH", path):
                self.assertEqual(self.post({"law": {"value": "review"}})[0], 503)
                self.assertFalse(path.exists())
        self.path.parent.mkdir()
        self.path.symlink_to(self.api.QUESTION_PROGRESS_DATA_PATH)
        self.assertEqual(self.post({"law": {"value": "review"}})[0], 503)
        self.assertTrue(self.path.is_symlink())

    def test_missing_or_invalid_deck_and_failed_write(self):
        self.path.parent.mkdir()
        with patch.object(self.api, "STUDY_DECK_PATH", self.path.parent / "missing.json"):
            self.assertEqual(self.request()[0], 503)
            self.api.STUDY_DECK_PATH.write_text('{"words":[{"id":"invented"}]}')
            self.assertEqual(self.post({"invented": {"value": "auto"}})[0], 503)
        self.assertFalse(self.path.exists())
        self.post({"state": {"value": "review"}})
        original = self.path.read_bytes()
        with patch.object(self.api, "atomic_write", side_effect=OSError):
            self.assertEqual(self.post({"law": {"value": "learning"}})[0], 503)
        self.assertEqual(self.path.read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
