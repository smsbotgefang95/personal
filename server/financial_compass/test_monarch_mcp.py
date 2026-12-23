"""Offline Monarch protocol tests. No real client, credentials or network."""
from email.message import Message
from io import BytesIO
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from . import monarch_mcp as m

REDIRECT = "http://127.0.0.1:54123/callback"


class AuthorizationTest(unittest.TestCase):
    @patch.object(m, "post")
    def test_public_client_has_only_read_scope(self, post):
        reply = {"client_id": "test", "redirect_uris": [REDIRECT]}
        post.return_value = reply, None
        self.assertEqual(m.register(REDIRECT), "test")
        path, args = post.call_args.args
        self.assertEqual(path, "/oauth/register")
        self.assertEqual(args["token_endpoint_auth_method"], "none")
        self.assertEqual(args["scope"], "mcp:read")
        self.assertEqual(args["redirect_uris"], [REDIRECT])
        for change in ({"scope": "mcp:read mcp:write"}, {"redirect_uris": []},
                       {"client_secret": "private"}):
            post.return_value = {**reply, **change}, None
            with self.assertRaisesRegex(m.Error, "^unexpected-monarch-registration$"):
                m.register(REDIRECT)

    def test_pkce_rfc7636_example(self):
        verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        with patch.object(m.secrets, "token_urlsafe", side_effect=[verifier, "state"]):
            url, actual, state = m.authorization("test", REDIRECT)
        self.assertEqual((actual, state), (verifier, "state"))
        self.assertEqual(url.split("?")[0], "https://api.monarch.com/oauth/authorize/")
        self.assertEqual(parse_qs(urlsplit(url).query), {
            "client_id": ["test"], "redirect_uri": [REDIRECT], "response_type": ["code"],
            "state": ["state"], "scope": ["mcp:read"], "resource": [m.RESOURCE],
            "code_challenge_method": ["S256"],
            "code_challenge": ["E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"],
        })

    @patch.object(m, "post")
    def test_exchange_rotation_and_unchanged_refresh(self, post):
        token = {"access_token": "access", "token_type": "Bearer"}
        post.return_value = dict(token, refresh_token="first"), None
        self.assertEqual(m.exchange("test", code="code", redirect=REDIRECT, verifier="proof"),
                         ("access", "first"))
        post.assert_called_once_with("/oauth/token/", {
            "client_id": "test", "resource": m.RESOURCE, "grant_type": "authorization_code",
            "code": "code", "redirect_uri": REDIRECT, "code_verifier": "proof"}, form=True)
        post.return_value = dict(token, refresh_token="second"), None
        self.assertEqual(m.exchange("test", refresh="first"), ("access", "second"))
        post.assert_called_with("/oauth/token/", {
            "client_id": "test", "resource": m.RESOURCE, "grant_type": "refresh_token",
            "refresh_token": "first", "scope": "mcp:read"}, form=True)
        post.return_value = token, None
        self.assertEqual(m.exchange("test", refresh="second"), ("access", "second"))
        for reply in (token, dict(token, refresh_token="private", scope="mcp:write"),
                      dict(token, refresh_token="private", access_token="bad\nheader")):
            post.return_value = reply, None
            with self.assertRaisesRegex(m.Error, "^expected-read-only-renewable-access$"):
                m.exchange("test", code="code", redirect=REDIRECT, verifier="proof")


class TransportTest(unittest.TestCase):
    @patch.object(m.urllib.request, "build_opener")
    def test_json_and_stream_with_unrelated_events(self, opener):
        send = opener.return_value.open
        for kind, body in (("application/json", b'{"id":3}'),
                           ("text/event-stream", b': ping\n\ndata: {"id":1}\n\ndata: {\ndata: "id":3}\n\n')):
            response = BytesIO(body)
            response.status = 200
            response.headers = Message()
            response.headers["Content-Type"] = kind
            response.headers["Mcp-Session-Id"] = "session"
            send.return_value = response
            self.assertEqual(m.post("/mcp", {"id": 3}), ({"id": 3}, "session"))
        with self.assertRaisesRegex(m.Error, "^incomplete-monarch-stream$"):
            m.event(BytesIO(b'data: {"id":3}'), 3)

    @patch.object(m.urllib.request, "build_opener")
    def test_sanitized_failures(self, opener):
        for code, reason in ((400, "reauthorization-required"), (429, "monarch-rate-limit"),
                             (503, "monarch-http-503")):
            opener.return_value.open.side_effect = HTTPError(
                m.ORIGIN, code, "private", {}, BytesIO(b"private body"))
            with self.assertRaisesRegex(m.Error, "^" + reason + "$"):
                m.post("/oauth/token/", {}, form=True)
        with self.assertRaisesRegex(m.Error, "^unsupported-path$"):
            m.post("/unknown", {})
        with self.assertRaisesRegex(m.Error, "^unexpected-redirect$"):
            m.Direct().redirect_request()


class ClientTest(unittest.TestCase):
    @patch.object(m, "post")
    def test_paged_discovery_allowlist_schema_and_response_formats(self, post):
        def result(i, value, session=None):
            return {"jsonrpc": "2.0", "id": i, "result": value}, session

        def tool(name, field):
            return {"name": name, "inputSchema": {"properties": {field: {}}}}

        post.side_effect = [
            result(1, {"protocolVersion": m.PROTOCOLS[0]}, "session"), ({}, None),
            result(2, {"tools": [tool("GetAccounts", "intent"), tool("Delete", "id")],
                       "nextCursor": "next"}),
            result(3, {"tools": [tool("get_transactions", "filters")]}),
            result(4, {"structuredContent": {"result": '{"accounts":[]}'}}),
            result(5, {"content": [{"type": "text", "text": '{"transactions":[]}'}]}),
            result(6, {"isError": True, "content": [{"text": "private"}]}),
            result(99, {"private": "wrong response"}),
        ]
        client = m.Client("fake")
        self.assertEqual(post.call_args.args[1]["params"], {"cursor": "next"})
        self.assertEqual(client("get_accounts", {}), {"accounts": []})
        self.assertEqual(post.call_args.kwargs["headers"]["Mcp-Session-Id"], "session")
        self.assertEqual(post.call_args.args[1]["params"], {
            "name": "GetAccounts", "arguments": {"intent": "organizing_finances"}})
        self.assertEqual(client("get_transactions", {"filters": "{}"}), {"transactions": []})
        self.assertEqual(post.call_args.args[1]["params"]["arguments"], {"filters": "{}"})
        with self.assertRaisesRegex(m.Error, "unsupported-tool"):
            client("Delete", {})
        with self.assertRaisesRegex(m.Error, "unsupported-tool"):
            client.rpc("tools/call", {"name": "Delete"})
        with self.assertRaisesRegex(m.Error, "unsupported-method"):
            client.rpc("resources/read", {})
        with self.assertRaisesRegex(m.Error, "changed-monarch-input"):
            client("get_transactions", {"offset": 0})
        self.assertEqual(post.call_count, 6)
        for reason in ("monarch-read-failed", "monarch-protocol-error"):
            with self.assertRaisesRegex(m.Error, "^" + reason + "$"):
                client("get_accounts", {})
