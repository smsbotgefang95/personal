"""Loopback OAuth round trip with synthetic credentials and company records."""
from hashlib import sha256
import http.client
from pathlib import Path
import re
import tempfile
import threading
from urllib.parse import parse_qs, urlencode, urlsplit
import unittest
from unittest.mock import Mock, patch

from . import production, relay, setup
from .intuit import Intuit, ProductionIntuit, PRODUCTION_CALLBACK
from .storage import Store, ProductionStore, StorageError
from .sync import Sync
from .test_sync import FakeVault, grant


class ProductionTests(unittest.TestCase):
    def start(self, server):
        thread = threading.Thread(target=server.serve_forever, args=(0.01,))
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)
        return server

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = ProductionStore(Path(tmp.name).resolve() / "private", FakeVault())
        self.api = Mock()
        self.api.exchange.return_value = grant(1)
        self.api.read.return_value = ({"Rows": {"Row": []}}, "fake-id")
        self.worker = Sync(self.store, lambda *args: self.api)
        self.worker.prepare_authorization(reconnect=False)
        self.receiver = self.start(relay.make_server(0))
        self.local = self.start(setup.make_server(self.worker.connect, 0, production_claim=production.claim))

        def https(host, timeout, context):
            self.assertEqual(host, "personal.homehomehooray.com")
            self.assertTrue(context.check_hostname)
            return http.client.HTTPConnection(*self.receiver.server_address, timeout=4)

        tls = patch.object(http.client, "HTTPSConnection", side_effect=https)
        self.tls = tls.start()
        self.addCleanup(tls.stop)
        discover = patch.object(ProductionIntuit, "_discover",
                                return_value={"authorization_endpoint": "https://appcenter.intuit.com/connect/oauth2"})
        discover.start()
        self.addCleanup(discover.stop)

    def request(self, server, path, cookie="", fields=None):
        client = http.client.HTTPConnection(*server.server_address, timeout=4)
        headers = {"Cookie": cookie}
        if server is self.local:
            headers.update({"Host": server.host, "Origin": server.origin})
        try:
            if fields:
                headers["Content-Type"] = "application/x-www-form-urlencoded"
                client.request("POST", path, urlencode(fields), headers)
            else:
                client.request("GET", path, headers=headers)
            response = client.getresponse()
            body = response.read().decode()
            for secret in ("synthetic-secret", "synthetic-code", "123456789", "private-refresh"):
                self.assertNotIn(secret, body)
            return response.status, response.headers, body
        finally:
            client.close()

    def begin(self):
        status, headers, body = self.request(self.local, setup.ROOT)
        self.assertIn("PRODUCTION", body)
        self.assertNotIn("Sandbox", body)
        self.assertIn('name="realm"', body)
        csrf = re.search('name="csrf" value="([^"]+)"', body).group(1)
        self.cookie = headers["Set-Cookie"].split(";")[0]
        self.assertTrue(self.cookie.startswith("fc_qbo_production="))
        fields = dict(client="synthetic-client", secret="synthetic-secret", realm="123456789", csrf=csrf)
        status, headers, _ = self.request(self.local, setup.ROOT + "start", self.cookie, fields)
        self.assertEqual(status, 303)
        query = parse_qs(urlsplit(headers["Location"]).query)
        self.assertEqual(query["redirect_uri"], [PRODUCTION_CALLBACK])
        self.assertEqual(PRODUCTION_CALLBACK, "https://" + production.HOST + relay.CALLBACK)
        self.assertEqual(production.CLAIM, relay.CLAIM)
        state = query["state"][0]
        self.assertRegex(state, "^[a-f0-9]{64}$")
        proof = self.local.sessions[self.cookie.split("=")[1]]["proof"]
        self.assertEqual(sha256(proof.encode("ascii")).hexdigest(), state)
        for private in (proof, "123456789", "synthetic-secret"):
            self.assertNotIn(private, headers["Location"])
        return state

    def ticket(self, **data):
        query = urlencode(data)
        status, headers, body = self.request(self.receiver, relay.CALLBACK + "?" + query)
        self.assertEqual((status, body), (302, ""))
        self.assertRegex(headers["Location"], r"^http://localhost:8766/quickbooks/finish\?ticket=[A-Za-z0-9_-]{43}$")
        return headers["Location"].split(":8766")[1]

    def test_live_entrypoint_bound_to_browser_and_proof(self):
        state = self.begin()
        data = dict(state=state, realmId="123456789", code="synthetic-code")
        self.assertEqual(self.request(self.local, setup.CALLBACK + "?" + urlencode(data), self.cookie)[0], 404)
        finish = self.ticket(**data)
        self.assertEqual(self.request(self.local, finish)[1]["Location"], setup.ROOT + "expired")
        self.tls.assert_not_called()
        other = self.ticket(**{**data, "state": "0"*64})
        self.assertEqual(self.request(self.local, other, self.cookie)[1]["Location"], setup.ROOT + "expired")
        self.api.exchange.assert_not_called()
        self.assertEqual(self.request(self.local, finish, self.cookie)[1]["Location"], setup.RESULT)
        self.api.exchange.assert_called_once_with("synthetic-code", PRODUCTION_CALLBACK)
        self.assertEqual(self.api.read.call_count, 3)
        self.assertIn("Production connection saved", self.request(self.local, setup.RESULT, self.cookie)[2])
        self.assertEqual(self.request(self.local, finish, self.cookie)[1]["Location"], setup.ROOT + "expired")
        self.assertEqual(self.worker.run(), "current")
        self.assertEqual(self.store.load()["format"], "qbo-production-v1")
        with self.assertRaises(StorageError):
            Store(self.store.root, self.store.vault).load()

    def test_decline_or_wrong_realm_cannot_read_or_enroll(self):
        for fields in (dict(error="access_denied"), dict(code="synthetic-code", realmId="555")):
            finish = self.ticket(state=self.begin(), **fields)
            self.assertEqual(self.request(self.local, finish, self.cookie)[1]["Location"], setup.RESULT)
            self.assertIn("Start again", self.request(self.local, setup.RESULT, self.cookie)[2])
            self.api.exchange.assert_not_called()
            self.api.read.assert_not_called()
            self.assertIsNone(self.store.load())

    def test_no_mixed_workers(self):
        self.assertIs(Sync(self.store).client, ProductionIntuit)
        with self.assertRaises(ValueError):
            Sync(self.store, Intuit)
        with self.assertRaises(ValueError):
            Sync(Store(), ProductionIntuit)
        with self.assertRaises(StorageError):
            self.store.save({"format": "qbo-sandbox-v1"})

    def test_claim_rejects_redirects(self):
        with patch.object(http.client, "HTTPSConnection") as tls:
            response = tls.return_value.getresponse.return_value.__enter__.return_value
            response.status = 302
            with self.assertRaises(ValueError):
                production.claim("x"*43, "y"*43)
            tls.assert_called_once()
            response.read.assert_not_called()
