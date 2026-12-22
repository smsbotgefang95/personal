"""OAuth and accounting tests with all HTTPS traffic intercepted in memory."""

import base64
import json
import ssl
import unittest
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs, urlsplit

from .intuit import Intuit, IntuitError, ProductionIntuit, PRODUCTION_CALLBACK


CALLBACK = "http://localhost:8765/quickbooks/callback"
DISCOVERY = {
    "authorization_endpoint": "https://appcenter.intuit.com/connect/oauth2",
    "token_endpoint": "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer",
}
REVOKE = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke"
LIVE_DISCOVERY = {
    **DISCOVERY,
    "userinfo_endpoint": "https://accounts.platform.intuit.com/v1/openid_connect/userinfo",
    "revocation_endpoint": REVOKE,
}
PAIR = dict(access_token="access", refresh_token="replacement", token_type="bearer",
            expires_in=3600, x_refresh_token_expires_in=8640000)
TID = "1-abcdefff-0123456789abcdef01234567"


class IntuitTest(unittest.TestCase):
    def setUp(self):
        mock = patch("http.client.HTTPSConnection")
        self.https = mock.start()
        self.addCleanup(mock.stop)
        self.conn = self.https.return_value
        self.client = Intuit("client", "private")

    def respond(self, doc, status=200, trace=TID):
        response = MagicMock()
        response.status = status
        response.getheader.return_value = trace
        response.read.return_value = doc if isinstance(doc, bytes) else json.dumps(doc).encode()
        self.conn.getresponse.return_value.__enter__.return_value = response

    def discover(self):
        self.respond(DISCOVERY)
        return self.client.authorization_url("a" * 43, CALLBACK)

    def test_discovery_and_authorization(self):
        url = self.discover()
        self.assertEqual(url.split("?")[0], DISCOVERY["authorization_endpoint"])
        self.assertEqual(parse_qs(urlsplit(url).query), {
            "client_id": ["client"], "scope": ["com.intuit.quickbooks.accounting"],
            "response_type": ["code"], "state": ["a" * 43], "redirect_uri": [CALLBACK],
        })
        self.assertEqual(self.https.call_args.args, ("developer.api.intuit.com",))
        options = self.https.call_args.kwargs
        self.assertTrue(options["context"].check_hostname)
        self.assertEqual(options["context"].verify_mode, ssl.CERT_REQUIRED)
        self.assertGreater(options["timeout"], 0)
        self.conn.request.assert_called_once_with(
            "GET", "/.well-known/openid_sandbox_configuration",
            body=None, headers={"Accept": "application/json"})

    def test_reject_changed_discovery_before_sending_credentials(self):
        for key in DISCOVERY:
            with self.subTest(key=key):
                self.respond({**DISCOVERY, key: DISCOVERY[key] + "?extra"})
                with self.assertRaises(IntuitError):
                    self.client.refresh("current")
                self.assertNotIn("Authorization", self.conn.request.call_args.kwargs["headers"])
        self.assertEqual(self.conn.request.call_count, 2)

    def test_production_oauth_discovery_grants_and_revocation(self):
        callback = "https://personal.homehomehooray.com/api/financial-compass/quickbooks/callback"
        self.assertEqual(PRODUCTION_CALLBACK, callback)
        client = ProductionIntuit("client", "private")
        self.respond(LIVE_DISCOVERY)
        url = client.authorization_url("a" * 43, callback)
        self.assertEqual(self.https.call_args.args, ("developer.api.intuit.com",))
        self.conn.request.assert_called_once_with(
            "GET", "/.well-known/openid_configuration",
            body=None, headers={"Accept": "application/json"})
        self.assertEqual(url.split("?")[0], DISCOVERY["authorization_endpoint"])
        self.assertEqual(parse_qs(urlsplit(url).query), {
            "client_id": ["client"], "scope": ["com.intuit.quickbooks.accounting"],
            "response_type": ["code"], "state": ["a" * 43], "redirect_uri": [callback],
        })
        self.respond(PAIR)
        self.assertEqual(client.exchange("test-code", callback), PAIR)
        self.assertEqual(self.https.call_args.args, ("oauth.platform.intuit.com",))
        self.assertEqual(self.conn.request.call_args.args, ("POST", "/oauth2/v1/tokens/bearer"))
        self.assertEqual(parse_qs(self.conn.request.call_args.kwargs["body"].decode()),
                         {"grant_type": ["authorization_code"], "code": ["test-code"],
                          "redirect_uri": [callback]})
        self.assertEqual(client.refresh("current"), PAIR)
        self.respond(b"")
        self.assertEqual(client.revoke("replacement"), TID)
        self.assertEqual(self.https.call_args.args, ("developer.api.intuit.com",))
        self.assertEqual(self.conn.request.call_args.args, ("POST", "/v2/oauth2/tokens/revoke"))
        self.assertEqual(self.conn.request.call_count, 4)

    def test_reject_ambiguous_or_sandbox_production_discovery(self):
        for override in ({"userinfo_endpoint": None},
                         {"userinfo_endpoint": "https://sandbox-accounts.platform.intuit.com/v1/openid_connect/userinfo"},
                         {"token_endpoint": "https://example.org/"},
                         {"authorization_endpoint": "https://example.org/"},
                         {"revocation_endpoint": "https://example.org/"}):
            with self.subTest(override=override):
                self.respond({**LIVE_DISCOVERY, **override})
                self.conn.request.reset_mock()
                with self.assertRaises(IntuitError):
                    ProductionIntuit("client", "private").revoke("current")
                self.conn.request.assert_called_once_with(
                    "GET", "/.well-known/openid_configuration",
                    body=None, headers={"Accept": "application/json"})

    def test_wrong_environment_or_modified_redirect_rejected_without_io(self):
        live = ProductionIntuit("client", "private")
        for client, callback in ((self.client, PRODUCTION_CALLBACK), (live, CALLBACK),
                                 (live, PRODUCTION_CALLBACK.replace("https:", "http:")),
                                 (live, PRODUCTION_CALLBACK + "?continue=elsewhere")):
            with self.assertRaises(IntuitError):
                client.authorization_url("a" * 43, callback)
            with self.assertRaises(IntuitError):
                client.exchange("test-code", callback)
        self.https.assert_not_called()

    def test_one_post_per_grant_uses_basic_and_form_encoding(self):
        self.discover()
        self.respond(PAIR)
        self.assertEqual(self.client.exchange("auth+/=", CALLBACK), PAIR)
        self.assertEqual(self.https.call_args.args, ("oauth.platform.intuit.com",))
        self.assertEqual(self.conn.request.call_args.args, ("POST", "/oauth2/v1/tokens/bearer"))
        request = self.conn.request.call_args.kwargs
        self.assertEqual(request["headers"]["Content-Type"], "application/x-www-form-urlencoded")
        self.assertEqual(request["headers"]["Authorization"],
                         "Basic " + base64.b64encode(b"client:private").decode())
        self.assertEqual(parse_qs(request["body"].decode()), {
            "grant_type": ["authorization_code"], "code": ["auth+/="], "redirect_uri": [CALLBACK]})
        self.assertEqual(self.client.refresh("current"), PAIR)
        self.assertEqual(parse_qs(self.conn.request.call_args.kwargs["body"].decode()),
                         {"grant_type": ["refresh_token"], "refresh_token": ["current"]})
        self.assertEqual(self.conn.request.call_count, 3)

    def test_reject_incomplete_or_unsafe_grant(self):
        self.discover()
        for override in (dict(refresh_token=""), dict(access_token="test\nbad"),
                         dict(expires_in=True), dict(x_refresh_token_expires_in=0),
                         dict(token_type="unsupported")):
            with self.subTest(override=override):
                self.respond({**PAIR, **override})
                with self.assertRaises(IntuitError) as raised:
                    self.client.refresh("current")
                self.assertEqual(raised.exception.kind, "response")

    def test_revoke_requires_pinned_discovery_before_sharing_credentials(self):
        for doc in (DISCOVERY, {**DISCOVERY, "revocation_endpoint": REVOKE + "?extra"},
                    {**DISCOVERY, "revocation_endpoint": "https://example.org/v2/oauth2/tokens/revoke"}):
            with self.subTest(doc=doc):
                self.respond(doc)
                self.conn.request.reset_mock()
                with self.assertRaises(IntuitError) as raised:
                    Intuit("client", "private").revoke("current")
                self.assertEqual(raised.exception.kind, "response")
                self.conn.request.assert_called_once_with(
                    "GET", "/.well-known/openid_sandbox_configuration",
                    body=None, headers={"Accept": "application/json"})

    def discover_revoke(self):
        self.respond({**DISCOVERY, "revocation_endpoint": REVOKE})
        self.client.authorization_url("a" * 43, CALLBACK)
        self.conn.request.reset_mock()

    def test_revoke_sends_one_basic_json_post_and_accepts_empty_200(self):
        self.discover_revoke()
        self.respond(b"")
        self.assertEqual(self.client.revoke("test+/="), TID)
        self.assertEqual(self.https.call_args.args, ("developer.api.intuit.com",))
        self.conn.request.assert_called_once()
        self.assertEqual(self.conn.request.call_args.args, ("POST", "/v2/oauth2/tokens/revoke"))
        request = self.conn.request.call_args.kwargs
        self.assertEqual(request["headers"], {
            "Authorization": "Basic " + base64.b64encode(b"client:private").decode(),
            "Accept": "application/json", "Content-Type": "application/json"})
        self.assertEqual(json.loads(request["body"]), {"token": "test+/="})
        self.respond({}, trace="private\r\n")
        self.assertEqual(self.client.revoke("current"), "")

    def test_revoke_rejects_unconfirmed_responses_without_retries(self):
        self.discover_revoke()
        for status, body, kind in (
            (200, {"error": "invalid_token"}, "response"),
            (200, {"success": False}, "response"),
            (200, b"<html>Sign in</html>", "response"),
            (204, b"", "response"), (307, b"", "response"),
            (400, {"error": "invalid_grant"}, "response"),
            (400, {"error": "invalid_token", "error_description": "private"}, "response"),
            (401, b"", "credentials"), (429, b"", "transient"), (503, b"", "transient"),
        ):
            with self.subTest(status=status, body=body):
                self.conn.request.reset_mock()
                self.respond(body, status=status)
                with self.assertRaises(IntuitError) as raised:
                    self.client.revoke("current")
                self.assertEqual((raised.exception.kind, raised.exception.tid), (kind, TID))
                self.assertNotIn("private", str(raised.exception))
                self.conn.request.assert_called_once()

    def test_revoke_timeout_does_not_repeat_or_leak(self):
        self.discover_revoke()
        self.conn.getresponse.side_effect = TimeoutError("private")
        with self.assertRaises(IntuitError) as raised:
            self.client.revoke("current")
        self.assertEqual(str(raised.exception), "transient")
        self.conn.request.assert_called_once()

    def test_sandbox_gets_only(self):
        self.assert_gets_only(self.client, "sandbox-quickbooks.api.intuit.com")

    def test_production_gets_only(self):
        self.assert_gets_only(ProductionIntuit("client", "private"), "quickbooks.api.intuit.com")

    def assert_gets_only(self, client, host):
        for resource, path in (("CompanyInfo", "companyinfo/123"),
                               ("ProfitAndLoss", "reports/ProfitAndLoss"),
                               ("BalanceSheet", "reports/BalanceSheet")):
            with self.subTest(resource=resource):
                doc = ({"CompanyInfo": {"CompanyName": "Test Co"}} if resource == "CompanyInfo"
                       else {"Header": {"ReportName": resource}, "Rows": {"Row": [{"type": "Data"}]}})
                self.respond(doc)
                self.assertEqual(client.read("123", "access", resource), (doc, TID))
                self.assertEqual(self.https.call_args.args, (host,))
                self.assertEqual(self.conn.request.call_args.args,
                                 ("GET", f"/v3/company/123/{path}?minorversion=75"))
                self.assertIsNone(self.conn.request.call_args.kwargs["body"])
                self.assertEqual(self.conn.request.call_args.kwargs["headers"]["Authorization"],
                                 "Bearer access")
        with self.assertRaises(IntuitError):
            client.read("123", "access", "Invoice")
        with self.assertRaises(IntuitError):
            client.read("123/../456", "access", "CompanyInfo")
        self.assertEqual(self.conn.request.call_count, 3)

    def test_production_read_fails_closed_without_retry_or_fallback(self):
        client = ProductionIntuit("client", "private")
        for status, kind in ((401, "unauthorized"), (307, "response"), (503, "transient")):
            self.conn.request.reset_mock()
            self.respond({"error": "private"}, status)
            with self.assertRaises(IntuitError) as raised:
                client.read("123", "access", "BalanceSheet")
            self.assertEqual((str(raised.exception), raised.exception.tid), (kind, TID))
            self.assertEqual(self.https.call_args.args, ("quickbooks.api.intuit.com",))
            self.conn.request.assert_called_once()

    def test_reject_invalid_inputs_before_network(self):
        calls = (
            lambda: self.client.revoke(""),
            lambda: self.client.revoke("current\ninvalid"),
            lambda: self.client.authorization_url("short", CALLBACK),
            lambda: self.client.exchange("auth", "https://example.org/callback"),
            lambda: self.client.read("123/../456", "access", "CompanyInfo"),
            lambda: self.client.read("123", "access", "Invoice"),
            lambda: self.client.read("123", "access\r\nOther: x", "BalanceSheet"),
            lambda: Intuit("bad:client", "private"),
        )
        for call in calls:
            with self.assertRaises(IntuitError):
                call()
        self.https.assert_not_called()

    def test_empty_reports_allowed_malformed_reports_rejected(self):
        header = {"ReportName": "BalanceSheet"}
        self.respond({"Header": header, "Rows": {}}, trace="private\r\n")
        self.assertEqual(self.client.read("123", "access", "BalanceSheet")[1], "")
        for doc in ({"Fault": {}}, [], b"not json", {"Header": header},
                    {"Header": {"ReportName": "ProfitAndLoss"}, "Rows": {}},
                    {"Header": header, "Rows": {"Row": [{"amount": float("nan")}]}},
                    {"Header": header, "Rows": {"Row": ["invalid"]}}):
            with self.subTest(doc=doc):
                self.respond(doc)
                with self.assertRaises(IntuitError) as raised:
                    self.client.read("123", "access", "BalanceSheet")
                self.assertEqual(raised.exception.kind, "response")

    def test_require_company_identity_and_limit_response_size(self):
        for doc in ({"CompanyInfo": {"CompanyName": "  "}}, {"CompanyInfo": {"Id": "1"}},
                    b'{"CompanyInfo":{"CompanyName":"Test"}}' + b" " * (8 * 1024 * 1024)):
            self.respond(doc)
            with self.assertRaises(IntuitError) as raised:
                self.client.read("123", "access", "CompanyInfo")
            self.assertEqual(raised.exception.kind, "response")

    def test_errors_do_not_retry_redirect_or_expose_upstream_values(self):
        self.discover()
        for status, code, kind in ((400, "invalid_grant", "reauthorize"),
                                   (400, "invalid_client", "credentials"),
                                   (401, None, "credentials"), (503, None, "transient"),
                                   (429, None, "transient"), (307, None, "response")):
            with self.subTest(status=status, code=code):
                self.respond({"error": code, "error_description": "private"}, status)
                self.conn.request.reset_mock()
                with self.assertRaises(IntuitError) as raised:
                    self.client.refresh("current")
                self.conn.request.assert_called_once()
                self.assertEqual(raised.exception.kind, kind)
                self.assertEqual(raised.exception.tid, TID)
                self.assertNotIn("private", repr(raised.exception))
        self.respond(b"", 401, trace="private")
        with self.assertRaises(IntuitError) as raised:
            self.client.read("123", "access", "CompanyInfo")
        self.assertEqual((raised.exception.kind, raised.exception.tid), ("unauthorized", ""))

    def test_timeout_closes_connection_and_sanitizes_exception(self):
        self.conn.getresponse.side_effect = TimeoutError("private")
        with self.assertRaises(IntuitError) as raised:
            self.client.read("123", "access", "CompanyInfo")
        self.assertEqual(raised.exception.kind, "transient")
        self.assertNotIn("private", str(raised.exception))
        self.conn.close.assert_called_once()
        self.conn.request.assert_called_once()
