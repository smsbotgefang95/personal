"""Synthetic loopback requests only. No QuickBooks account or server needed."""

import hashlib
import http.client
import json
import re
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
from urllib.parse import urlencode

from . import relay


PROOF = "x" * 43
STATE = hashlib.sha256(PROOF.encode("ascii")).hexdigest()
PAYLOAD = {"state": STATE, "code": "fake-code+/%=", "realmId": "12345"}


class RelayTests(unittest.TestCase):
    def setUp(self):
        self.server = relay.make_server(port=0)
        self.assertEqual(self.server.server_address[0], "127.0.0.1")
        self.thread = threading.Thread(target=self.server.serve_forever, args=(0.01,))
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.thread.join)
        self.addCleanup(self.server.shutdown)

    def request(self, method, path, body=None, mime="application/json"):
        client = http.client.HTTPConnection(*self.server.server_address, timeout=4)
        try:
            client.request(method, path, body, {"Content-Type": mime} if body is not None else {})
            response = client.getresponse()
            headers = response.headers
            self.assertEqual(headers["Cache-Control"], "no-store")
            self.assertEqual(headers["Referrer-Policy"], "no-referrer")
            self.assertNotIn("Access-Control-Allow-Origin", headers)
            self.assertNotIn("Set-Cookie", headers)
            content = response.read()
            if response.status != 200:
                self.assertEqual(content, b"")
            else:
                self.assertEqual(headers["Content-Type"], "application/json")
            return response.status, headers, content
        finally:
            client.close()

    def ticket(self, params=PAYLOAD):
        status, headers, _ = self.request("GET", relay.CALLBACK + "?" + urlencode(params))
        self.assertEqual(status, 302)
        match = re.fullmatch(
            r"http://localhost:8766/quickbooks/finish\?ticket=([a-zA-Z0-9_-]{43})",
            headers["Location"])
        self.assertIsNotNone(match)
        return match.group(1)

    def claim(self, ticket, proof=PROOF):
        return self.request("POST", relay.CLAIM, json.dumps({"ticket": ticket, "proof": proof}))

    def test_round_trip_no_logging_wrong_proof_and_replay(self):
        with patch("sys.stderr") as err, patch("sys.stdout") as out:
            token = self.ticket()
            self.assertEqual(self.claim(token, "y" * 43)[0], 404)
            self.assertEqual(self.claim("z" * 43)[0], 404)
            status, _, body = self.claim(token)
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), PAYLOAD)
            self.assertEqual(self.claim(token)[0], 404)
            self.assertEqual(self.server.pending, {})
            err.write.assert_not_called()
            out.write.assert_not_called()

    def test_denial_is_sanitized(self):
        token = self.ticket({"state": STATE, "error": "access_denied",
                             "error_description": "private sample message"})
        self.assertNotIn("private sample message", str(self.server.pending))
        self.assertEqual(json.loads(self.claim(token)[2]), {"error": "denied", "state": STATE})
        self.assertEqual(self.claim(token)[0], 404)

    def test_invalid_or_duplicate_callback_fields(self):
        valid = urlencode(PAYLOAD)
        invalid = [
            "", "state=" + STATE, valid + "&state=" + STATE, valid + "&realmId=1",
            valid + "&%63ode=another", valid + "&error=denied",
            "state=" + STATE + "&error=denied&error=again",
            valid + "&x=%ZZ", valid + "&x=" + "x" * 4096,
        ]
        for change in (dict(state=STATE.upper()), dict(state="x" * 64), dict(realmId="-1"),
                       dict(code=""), dict(code="a\nb"), dict(code="x" * 513)):
            invalid.append(urlencode(dict(PAYLOAD, **change)))
        for query in invalid:
            status, headers, _ = self.request("GET", relay.CALLBACK + "?" + query)
            self.assertEqual(status, 400)
            self.assertNotIn("Location", headers)
        self.assertEqual(self.server.pending, {})

    def test_bad_claims_do_not_burn_the_ticket(self):
        token = self.ticket()
        valid = json.dumps(dict(ticket=token, proof=PROOF))
        for data in (valid[:-1] + ', "proof":"again"}', valid[:-1] + ', "x":1}',
                     valid.replace(PROOF, "!"), valid.replace(token, "short"),
                     "broken", "[]", " " * 513, b"\xff"):
            self.assertEqual(self.request("POST", relay.CLAIM, data)[0], 400)
        self.assertEqual(self.request("POST", relay.CLAIM, valid, "text/plain")[0], 415)
        self.assertEqual(self.request("POST", relay.CLAIM + "?proof=unused", valid)[0], 404)
        self.assertEqual(self.request("GET", relay.CLAIM)[0], 404)
        self.assertEqual(self.request("POST", relay.CALLBACK, valid)[0], 404)
        self.assertEqual(self.claim(token)[0], 200)

    def test_expiration_idle_purge_and_capacity(self):
        with patch.object(relay, "monotonic", return_value=0) as now, patch.object(relay, "MAX_PENDING", 2):
            old = self.ticket()
            self.assertNotEqual(old, self.ticket())
            self.assertEqual(self.request("GET", relay.CALLBACK + "?" + urlencode(PAYLOAD))[0], 503)
            purged = threading.Event()
            purge = self.server.service_actions

            def observe_idle_purge():
                purge()
                if not self.server.pending:
                    purged.set()

            with patch.object(self.server, "service_actions", observe_idle_purge):
                now.return_value = 120
                self.assertTrue(purged.wait(2))
            self.assertEqual(self.server.pending, {})
            self.assertEqual(self.claim(old)[0], 404)
            fresh = self.ticket()
            now.return_value = 240
            self.assertEqual(self.claim(fresh)[0], 404)

    def test_racing_claims_receive_one_response(self):
        token = self.ticket()
        with ThreadPoolExecutor(max_workers=2) as workers:
            attempts = [workers.submit(self.claim, token) for _ in range(2)]
            self.assertEqual(sorted(attempt.result()[0] for attempt in attempts), [200, 404])


if __name__ == "__main__":
    unittest.main()
