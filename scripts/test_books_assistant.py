import io
import json
import os
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import books_assistant as assistant


def completion(result):
    choice = {"finish_reason": "stop", "message": {"content": json.dumps(result)}}
    return io.BytesIO(json.dumps({"choices": [choice]}).encode())


class ReadingAssistantTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, OPENAI_API_KEY="server-only", OPENAI_BOOKS_MODEL="test-model")
        env.start()
        self.addCleanup(env.stop)
        connection = patch.object(assistant.urllib.request, "urlopen")
        self.request = connection.start()
        self.addCleanup(connection.stop)
        self.payload = {
            "title": "A book",
            "notes": [
                {"id": "private-a", "text": "A reminder helps.", "metadata": "private"},
                {"id": "private-b", "text": "Use a visible cue."},
            ],
            "noteId": "private-b",
            "situation": "Remember a callback",
            "profile": "Work with a team",
            "area": "Work",
            "auth": "do not include",
        }
        self.result = {
            "summary": "Make reminders visible.",
            "ideas": [{"text": "Use a cue.", "note": 2}],
            "experiment": {
                "note": 2,
                "action": "I’ll set a reminder.",
                "measure": "Count reminders set.",
                "recall": "How will I remember?",
            },
        }

    def test_missing_key_never_sends_data(self):
        os.environ["OPENAI_API_KEY"] = " "
        self.assertFalse(assistant.available())
        self.assertEqual(assistant.assist(self.payload)[0], 503)
        self.request.assert_not_called()

    def test_bad_input_never_sends_data(self):
        note = self.payload["notes"][0]
        many = [{"id": str(i), "text": "x" * 4000} for i in range(11)]
        for bad in [
            None, {}, {**self.payload, "profile": {}}, {**self.payload, "noteId": "missing"},
            {**self.payload, "title": "\ud800"}, {**self.payload, "notes": []},
            {**self.payload, "notes": [note, note]}, {**self.payload, "notes": [None]},
            {**self.payload, "notes": many, "noteId": "1"},
        ]:
            with self.subTest(kind=type(bad)):
                self.assertEqual(assistant.assist(bad)[0], 400)
        self.request.assert_not_called()

    def test_request_only_sends_selected_fields_and_maps_back_to_local_ids(self):
        self.request.return_value = completion({**self.result, "source": "made up", "other": 42})
        status, draft = assistant.assist(self.payload)
        self.assertEqual(status, 200)
        request = self.request.call_args.args[0]
        self.assertEqual(request.get_header("Authorization"), "Bearer server-only")
        body = json.loads(request.data)
        self.assertFalse(body["store"])
        self.assertEqual(body["model"], "test-model")
        context = json.loads(body["messages"][1]["content"])
        self.assertEqual(context["notes"][0], {"number": 1, "text": "A reminder helps."})
        self.assertEqual(context["focus"], 2)
        self.assertEqual(context["profile"], self.payload["profile"])
        self.assertNotIn("auth", context)
        self.assertNotIn("private", json.dumps(context))
        self.assertNotIn("other", draft)
        self.assertEqual(draft["source"], "ai")
        self.assertEqual(draft["ideas"][0]["noteId"], "private-b")
        self.assertEqual(draft["experiment"]["noteId"], "private-b")

    def test_bad_output_never_returns_fabricated_source(self):
        for result in [
            {}, None, {**self.result, "summary": " "}, {**self.result, "ideas": []},
            {**self.result, "ideas": [{"note": 3, "text": "No such note"}]},
            {**self.result, "ideas": [{"note": True, "text": "Not a number"}]},
            {**self.result, "experiment": {**self.result["experiment"], "note": 1}},
            {**self.result, "ideas": [{"note": 1, "text": "Other note"}],
             "experiment": {**self.result["experiment"], "note": 1}},
        ]:
            self.request.return_value = completion(result)
            self.assertEqual(assistant.assist(self.payload)[0], 502)

    def test_failure_hides_sensitive_details(self):
        for error in [
            TimeoutError("server-only"),
            urllib.error.HTTPError("example", 429, "server-only", {}, io.BytesIO(b"private note")),
        ]:
            self.request.side_effect = error
            status, body = assistant.assist(self.payload)
            self.assertEqual(status, 502)
            self.assertNotIn("server-only", body["error"])
            self.assertNotIn("private", body["error"])


if __name__ == "__main__":
    unittest.main()
