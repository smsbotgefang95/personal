"""Exercise the actual loopback handler without sending anything to Intuit."""

import http.client
import re
import threading
import unittest
import urllib.parse as url
from unittest.mock import Mock, patch

from . import setup


class LoopbackCase(unittest.TestCase):
    reconnecting = False

    def setUp(self):
        mock = patch.object(setup, "Intuit")
        self.authorize = mock.start().return_value.authorization_url
        self.addCleanup(mock.stop)
        self.authorize.side_effect = lambda state, uri: (
            "https://appcenter.intuit.com/connect/oauth2?" + url.urlencode(dict(state=state))
        )
        self.connect = Mock(return_value=["Sample <ok>"])
        if self.reconnecting:
            self.reconnect_url = Mock(side_effect=self.authorize.side_effect)
            self.server = setup.make_server(self.connect, port=0, reconnect_url=self.reconnect_url)
        else:
            self.server = setup.make_server(self.connect, port=0)
        self.assertEqual(self.server.server_address[0], "127.0.0.1")
        self.thread = threading.Thread(target=self.server.serve_forever, args=(0.01,))
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.thread.join)
        self.addCleanup(self.server.shutdown)

    def request(self, path, cookie="", fields=None, **headers):
        client = http.client.HTTPConnection(*self.server.server_address, timeout=4)
        options = {"Host": self.server.host, "Cookie": cookie}
        if fields is not None:
            options.update({"Origin": self.server.origin, "Content-Type": "application/x-www-form-urlencoded"})
        try:
            client.request("GET" if fields is None else "POST", path,
                           None if fields is None else url.urlencode(fields, doseq=True),
                           {**options, **headers})
            response = client.getresponse()
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            body = response.read().decode()
            self.assertNotIn("sample-secret", body)
            self.assertNotIn("sample-code", body)
            return response.status, response.headers, body
        finally:
            client.close()

    def form(self):
        status, headers, body = self.request("/quickbooks/")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Referrer-Policy"], "same-origin")
        cookie = headers["Set-Cookie"]
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Lax", cookie)
        csrf = re.search('name="csrf" value="([^"]+)"', body).group(1)
        if self.reconnecting:
            self.assertIn("Reconnect QuickBooks sandbox", body)
            self.assertIn("Reconnect to QuickBooks", body)
            self.assertIn("same sandbox company", body)
            self.assertEqual(body.count("<input"), 1)
            self.assertNotIn("password", body)
            return cookie.split(";")[0], dict(csrf=csrf)
        self.assertIn("Set up daily QuickBooks sync", body)
        return cookie.split(";")[0], dict(csrf=csrf, client="sample-client", secret="sample-secret")

    def start(self):
        cookie, fields = self.form()
        status, headers, body = self.request("/quickbooks/start", cookie, fields)
        self.assertEqual((status, body), (303, ""))
        self.assertNotIn("sample-secret", headers["Location"])
        self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        state = url.parse_qs(url.urlsplit(headers["Location"]).query)["state"][0]
        self.assertNotEqual(state, fields["csrf"])
        self.assertEqual(self.request("/quickbooks/start", cookie, fields)[0], 403)
        return cookie, state

    def callback(self, cookie, state, **overrides):
        fields = {"state": state, "code": "sample-code", "realmId": "1234", **overrides}
        status, headers, body = self.request("/quickbooks/callback?" + url.urlencode(fields, doseq=True), cookie)
        self.assertEqual((status, body), (302, ""))
        self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        self.assertIn(headers["Location"], ("/quickbooks/result", "/quickbooks/expired"))
        return headers["Location"]


class SetupTests(LoopbackCase):
    def test_callback_is_single_use_and_bound_to_browser(self):
        cookie, state = self.start()
        self.assertEqual(self.callback("", state), "/quickbooks/expired")
        self.assertEqual(self.callback(cookie, "wrong"), "/quickbooks/expired")
        self.assertEqual(self.callback(cookie, [state, state]), "/quickbooks/expired")
        self.connect.assert_not_called()
        result = self.callback(cookie, state)
        self.assertEqual(result, "/quickbooks/result")
        self.assertEqual(self.callback(cookie, state), "/quickbooks/expired")
        self.connect.assert_called_once_with("sample-client", "sample-secret", "1234", "sample-code",
                                             self.server.origin + "/quickbooks/callback")
        self.assertNotIn("sample-secret", str(self.server.sessions))
        self.assertEqual(self.request(result)[0], 303)
        self.assertIn("Sample &lt;ok&gt;", self.request(result, cookie)[2])
        self.assertEqual(self.request("/quickbooks/")[0], 409)

    def test_serve_shuts_down_only_after_displaying_success(self):
        self.server.stop_after_success = True
        cookie, state = self.start()
        result = self.callback(cookie, state)
        self.assertTrue(self.thread.is_alive())
        self.assertIn("Sandbox connection saved", self.request(result, cookie)[2])
        self.thread.join(2)
        self.assertFalse(self.thread.is_alive())

    def test_host_origin_and_csrf(self):
        self.assertEqual(self.request("/quickbooks/", Host="untrusted.test")[0], 403)
        cookie, fields = self.form()
        self.assertEqual(self.request("/quickbooks/start", cookie, fields, Origin="http://localhost:8016")[0], 403)
        self.assertEqual(self.request("/quickbooks/start", cookie, dict(fields, csrf="wrong"))[0], 403)
        self.assertEqual(self.request("/quickbooks/start", "", fields)[0], 403)
        self.assertEqual(self.request("/quickbooks/start", cookie, dict(fields, secret=""))[0], 400)
        self.authorize.assert_not_called()

    def test_timeout_drops_credentials_without_a_callback(self):
        with patch.object(setup, "monotonic", return_value=100) as now:
            cookie, state = self.start()
            now.return_value = 701
            self.server.service_actions()
            self.assertEqual(self.server.sessions, {})
            self.assertEqual(self.callback(cookie, state), "/quickbooks/expired")
        self.connect.assert_not_called()

    def test_cancel_and_invalid_callbacks(self):
        for overrides in ({"error": "access_denied"}, {"realmId": "bad"}, {"code": ["a", "b"]}):
            cookie, state = self.start()
            result = self.callback(cookie, state, **overrides)
            self.assertIn("Sign-in incomplete", self.request(result, cookie)[2])
            self.assertNotIn("sample-secret", str(self.server.sessions))
        self.connect.assert_not_called()

    def test_malformed_callbacks_redirect_without_logging(self):
        with patch("sys.stderr") as log:
            bad_query = "/quickbooks/callback?code=sample-code" + "&extra=a" * 17
            for path, fields in ((bad_query, None), ("/quickbooks/callback", {"code": "sample-code"})):
                status, headers, body = self.request(path, fields=fields)
                self.assertEqual((status, body, headers["Location"]), (302, "", "/quickbooks/expired"))
            log.write.assert_not_called()
        self.connect.assert_not_called()

    def test_exceptions_are_redacted_and_retry_is_available(self):
        cookie, state = self.start()
        self.connect.side_effect = RuntimeError("sample-secret")
        result = self.callback(cookie, state)
        self.assertIn("Start again", self.request(result, cookie)[2])
        self.assertNotIn("sample-secret", str(self.server.sessions))
        self.authorize.side_effect = RuntimeError("sample-secret")
        cookie, fields = self.form()
        self.assertEqual(self.request("/quickbooks/start", cookie, fields)[0], 502)
        self.assertNotIn("sample-secret", str(self.server.sessions))


class ReconnectTests(LoopbackCase):
    reconnecting = True

    def test_one_time_reconnect_without_credentials(self):
        cookie, state = self.start()
        self.authorize.assert_not_called()
        self.reconnect_url.assert_called_once_with(state, self.server.redirect_uri)
        self.assertEqual(set(next(iter(self.server.sessions.values()))), {"state", "until"})
        self.assertEqual(self.callback("", state), "/quickbooks/expired")
        self.assertEqual(self.callback(cookie, "wrong"), "/quickbooks/expired")
        self.connect.assert_not_called()
        result = self.callback(cookie, state)
        self.assertIn("Sandbox reconnected", self.request(result, cookie)[2])
        self.assertEqual(self.callback(cookie, state), "/quickbooks/expired")
        self.connect.assert_called_once_with("1234", "sample-code", self.server.redirect_uri)
        self.assertNotIn("sample-code", str(self.server.sessions))

    def test_reconnect_rejects_invalid_csrf_and_extra_fields(self):
        cookie, fields = self.form()
        self.assertEqual(self.request("/quickbooks/start", cookie, dict(csrf="wrong"))[0], 403)
        self.assertEqual(self.request("/quickbooks/start", cookie, dict(fields, secret="sample-secret"))[0], 400)
        self.reconnect_url.assert_not_called()
        self.assertNotIn("sample-secret", str(self.server.sessions))

    def test_reconnect_cancel_and_expiry(self):
        cookie, state = self.start()
        result = self.callback(cookie, state, error="access_denied")
        self.assertIn("Sign-in incomplete", self.request(result, cookie)[2])
        self.assertEqual(self.callback(cookie, state), "/quickbooks/expired")
        with patch.object(setup, "monotonic", return_value=100) as now:
            cookie, state = self.start()
            now.return_value = 701
            self.assertEqual(self.callback(cookie, state), "/quickbooks/expired")
        self.connect.assert_not_called()

    def test_reconnect_failures_do_not_expose_secrets(self):
        cookie, state = self.start()
        self.connect.side_effect = RuntimeError("sample-secret")
        result = self.callback(cookie, state)
        self.assertIn("Couldn’t reconnect", self.request(result, cookie)[2])
        self.assertNotIn("sample-secret", str(self.server.sessions))
        self.reconnect_url.side_effect = [RuntimeError("sample-secret"), "http://untrusted.test/"]
        for _ in range(2):
            cookie, fields = self.form()
            self.assertEqual(self.request("/quickbooks/start", cookie, fields)[0], 502)


if __name__ == "__main__":
    unittest.main()
