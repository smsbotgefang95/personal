"""Loopback-only, single-company QuickBooks enrollment for Financial Compass."""

import hashlib
import html
import http.cookies
import http.server
import re
import secrets
import threading
import urllib.parse as url
from time import monotonic

from .intuit import Intuit, ProductionIntuit, PRODUCTION_CALLBACK


ROOT = "/quickbooks/"
CALLBACK = ROOT + "callback"
FINISH = ROOT + "finish"
RESULT = ROOT + "result"
COOKIE = "fc_qbo_setup"
RETRY = '<p><a href="/quickbooks/">Start again</a></p>'
STYLE = """
*{box-sizing:border-box}
body{margin:0;padding:5vh 18px;background:#eff5f4;color:#16333b;font:16px/1.5 -apple-system,BlinkMacSystemFont,sans-serif}
main{max-width:570px;margin:auto;padding:clamp(20px,5vw,36px);background:white;border:1px solid #cfdfdd;border-radius:18px}
small{color:#086955;font-weight:700;font-size:12px;letter-spacing:.09em}
h1{font-size:clamp(24px,4vw,30px);line-height:1.2;letter-spacing:-.035em;margin:18px 0}
label{display:block;font-weight:600;margin:16px 0 6px}
input,button{font:inherit;width:100%;border:1px solid #829e9d;border-radius:8px;padding:11px}
button{color:white;background:#096858;font-weight:600;margin-top:22px;cursor:pointer}
button:hover{background:#064e45}
:focus-visible{outline:3px solid #247faa;outline-offset:3px}
aside{font-size:14px;margin:18px 0 0;color:#48616b}
li{margin:10px 0}a{color:#076859;font-weight:600}
"""


def _one(params, key):
    fields = params.get(key, [])
    return fields[0] if len(fields) == 1 else ""


class _SetupServer(http.server.ThreadingHTTPServer):
    daemon_threads = False  # Let a token exchange finish on graceful shutdown.
    stop_after_success = False

    def __init__(self, connect, port, *, reconnect_url=None, production_claim=None):
        self.connect = connect
        self.reconnect_url = reconnect_url
        self.claim = production_claim
        self.live = production_claim is not None
        self.cookie = "fc_qbo_production" if self.live else COOKIE
        self.environment = "Production" if self.live else "Sandbox"
        self.sessions = {}
        self.lock = threading.Lock()
        self.connecting = threading.Lock()
        self.connected = False
        super().__init__(("127.0.0.1", port), _Handler)
        self.host = "localhost:" + str(self.server_port)
        self.origin = "http://" + self.host
        self.redirect_uri = PRODUCTION_CALLBACK if self.live else self.origin + CALLBACK

    def service_actions(self):
        # Expire pending secrets even when the browser closes mid-sign-in.
        now = monotonic()
        with self.lock:
            for sid in list(self.sessions):
                if self.sessions[sid]["until"] <= now:
                    del self.sessions[sid]

    def take(self, sid, key, nonce):
        # Atomically consume each form and OAuth state exactly once.
        if not nonce or not nonce.isascii():
            return None
        with self.lock:
            entry = self.sessions.get(sid)
            if (entry and entry["until"] > monotonic()
                    and secrets.compare_digest(entry.get(key, ""), nonce)):
                return self.sessions.pop(sid)
        return None

    def handle_error(self, *args):
        # Never emit request details, tokens, or exception strings.
        pass


class _Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Callback request lines contain the authorization code.

    def send_error(self, code, message=None, explain=None):
        self.send(code)

    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def send(self, status, body="", *, redirect=None, cookie=None):
        encoded = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "same-origin" if cookie else "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy",
                         "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; "
                         "frame-ancestors 'none'; form-action 'self' https://*.intuit.com")
        if redirect:
            self.send_header("Location", redirect)
        if cookie:
            self.send_header("Set-Cookie", f"{self.server.cookie}={cookie}; Path={ROOT}; "
                             "HttpOnly; SameSite=Lax; Max-Age=1200")
        self.end_headers()
        self.wfile.write(encoded)

    def page(self, title, more, *, cookie=None, status=200):
        badge = "PRODUCTION · LIVE DATA" if self.server.live else "SANDBOX ONLY"
        self.send(status, f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Financial Compass | QuickBooks {self.server.environment}</title><style>{STYLE}</style>
<main><small>FINANCIAL COMPASS &nbsp; / &nbsp; {badge}</small>
<h1>{html.escape(title)}</h1>{more}</main></html>""", cookie=cookie)

    def form(self):
        sid = secrets.token_urlsafe(32)
        csrf = secrets.token_urlsafe(32)
        with self.server.lock:
            if self.server.connected:
                return self.send(409, "Setup already completed.")
            if len(self.server.sessions) >= 50:
                return self.send(429)
            self.server.sessions[sid] = dict(until=monotonic() + 1200, csrf=csrf)
        if self.server.live:
            reconnect = self.server.reconnect_url is not None
            title = "Reconnect QuickBooks Online" if reconnect else "Connect QuickBooks Online"
            fields = "" if reconnect else """
<label for="realm">QuickBooks Online company ID</label>
<input id="realm" type="password" name="realm" inputmode="numeric" maxlength="32" required autocomplete="off">
<label for="client">Production Client ID</label>
<input id="client" type="password" name="client" required maxlength="512" autocomplete="off">
<label for="secret">Production Client secret</label>
<input id="secret" type="password" name="secret" required maxlength="512" autocomplete="new-password">"""
            return self.page(title, f"""
<p>Choose the same live company at Intuit. Financial Compass checks the company ID before
exchanging the authorization code.</p>
<form action="/quickbooks/start" method="post" autocomplete="off">
<input type="hidden" name="csrf" value="{csrf}">{fields}
<button type="submit">Continue to Intuit</button></form>
<aside>Only the company profile, Profit and Loss, and Balance Sheet are read.
Daily updates run at 6 AM Eastern. Credentials and reports are encrypted on this Mac.
No QuickBooks records are changed. Decline browser password saving.</aside>""", cookie=sid)
        if self.server.reconnect_url is not None:
            return self.page("Reconnect QuickBooks sandbox", f"""
<p>Choose the same sandbox company in QuickBooks to resume your read-only daily sync.</p>
<form action="/quickbooks/start" method="post" autocomplete="off">
<input type="hidden" name="csrf" value="{csrf}">
<button type="submit">Reconnect to QuickBooks</button></form>
<aside>Finish sign-in within 10 minutes. No QuickBooks records are changed.</aside>""", cookie=sid)
        self.page("Set up daily QuickBooks sync", f"""
<p>Enter the <b>Development</b> keys for Financial Compass. On the next screen,
choose one QuickBooks sandbox company and select <b>Connect</b>.</p>
<form action="/quickbooks/start" method="post" autocomplete="off">
<input type="hidden" name="csrf" value="{csrf}">
<label for="client">Development Client ID</label>
<input id="client" type="password" name="client" autocomplete="off" required maxlength="512">
<label for="secret">Development Client secret</label>
<input id="secret" type="password" name="secret" autocomplete="new-password" required maxlength="512">
<button type="submit">Continue to Intuit</button></form>
<aside>Finish sign-in within 10 minutes. Decline any browser prompt to save keys.
Financial Compass encrypts credentials and reports on this Mac outside the website.</aside>
<aside>The first sync reads the company profile, Profit and Loss, and Balance Sheet.
Daily updates run at 6 AM Eastern and catch up when this Mac is available.
No QuickBooks records are changed.</aside>""", cookie=sid)

    def start(self, sid):
        if (self.headers.get_all("Origin") != [self.server.origin]
                or self.headers.get_content_type() != "application/x-www-form-urlencoded"
                or self.headers.get("Transfer-Encoding") is not None):
            return self.send(403)
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,4}", lengths[0]):
            return self.send(400)
        size = int(lengths[0])
        if not 1 <= size <= 4096:
            return self.send(400)
        data = url.parse_qs(self.rfile.read(size).decode(), max_num_fields=4, keep_blank_values=True)
        if not self.server.take(sid, "csrf", _one(data, "csrf")):
            return self.page("This form has expired", RETRY, status=403)
        state = secrets.token_urlsafe(32)
        pending = {"state": state}
        if self.server.live:
            pending["proof"] = state
            state = hashlib.sha256(state.encode("ascii")).hexdigest()
            pending["state"] = state
        try:
            authorize = self.server.reconnect_url
            if authorize is not None:
                if set(data) != {"csrf"}:
                    return self.send(400)
            else:
                client, secret = (_one(data, k).strip() for k in ("client", "secret"))
                if self.server.live:
                    realm = _one(data, "realm").strip()
                    if not re.fullmatch(r"[0-9]{1,32}", realm):
                        return self.page("Check the QuickBooks company ID", RETRY, status=400)
                    pending["expected_realm"] = realm
                if not all(re.fullmatch(r"[!-~]{5,512}", v) for v in (client, secret)) or ":" in client:
                    return self.page("Check both Production keys" if self.server.live else
                                     "Check both Development keys", RETRY, status=400)
                pending.update(client=client, secret=secret)
                api = ProductionIntuit if self.server.live else Intuit
                authorize = api(client, secret).authorization_url
            destination = authorize(state, self.server.redirect_uri)
            if not re.fullmatch(r"https://appcenter\.intuit\.com/connect/oauth2\?[!-~]+", destination):
                return self.page("Couldn’t start Intuit sign-in", RETRY, status=502)
        except Exception:
            return self.page("Couldn’t start Intuit sign-in", RETRY, status=502)
        with self.server.lock:
            if self.server.connected:
                return self.send(409, "Setup already completed.")
            self.server.sessions[sid] = dict(until=monotonic() + 600, **pending)
        self.send(303, redirect=destination)

    def finish(self, sid, query):
        # The public HTTPS endpoint returns a short-lived ticket to this
        # browser. Only the originating Mac holds the matching private proof.
        if not re.fullmatch(r"ticket=[A-Za-z0-9_-]{43}", query):
            return self.send(302, redirect=ROOT + "expired")
        with self.server.lock:
            entry = self.server.sessions.get(sid, {})
            proof = entry.get("proof") if entry.get("until", 0) > monotonic() else None
        if not proof:
            return self.send(302, redirect=ROOT + "expired")
        try:
            result = self.server.claim(query[7:], proof)
            params = {k: [v] for k, v in result.items() if isinstance(v, str)}
            if set(result) != set(params) or set(params) not in (
                    {"state", "error"}, {"state", "code", "realmId"}):
                raise ValueError
        except Exception:
            return self.send(302, redirect=ROOT + "expired")
        self.callback(sid, params)

    def callback(self, sid, params):
        entry = self.server.take(sid, "state", _one(params, "state"))
        if not entry:
            return self.send(302, redirect=ROOT + "expired")
        realm, code = _one(params, "realmId"), _one(params, "code")
        reconnect = self.server.reconnect_url is not None
        success = False
        company = "live" if self.server.live else "sandbox"
        title, lines = "Sign-in incomplete", [f"Choose a {company} company to finish setup."]
        if reconnect:
            lines = [f"Choose the same {company} company to reconnect."]
        if "error" not in params and realm != entry.get("expected_realm", realm):
            title, lines = "Company mismatch", ["Select the company matching the ID entered on this Mac."]
        elif ("error" not in params and re.fullmatch(r"[0-9]{1,32}", realm)
                and re.fullmatch(r"[!-~]{1,512}", code)):
            with self.server.connecting:
                if self.server.connected:
                    return self.send(302, redirect=ROOT + "expired")
                try:
                    if reconnect:
                        lines = self.server.connect(realm, code, self.server.redirect_uri)
                        title = self.server.environment + " reconnected"
                    else:
                        lines = self.server.connect(entry["client"], entry["secret"], realm, code,
                                                    self.server.redirect_uri)
                        title = self.server.environment + " connection saved"
                    success = True
                    with self.server.lock:
                        self.server.connected = True
                        self.server.sessions.clear()
                except Exception:
                    if reconnect:
                        title = "Couldn’t reconnect"
                        lines = [f"Check that you selected the same {company} company and try again."]
                    else:
                        title = "Couldn’t finish setup"
                        lines = (["Check the Production keys and live company, then try again."]
                                 if self.server.live else ["Check the Development keys and sandbox company, then reconnect."])
        with self.server.lock:
            self.server.sessions[sid] = dict(until=monotonic() + 1200, result=(title, lines, success))
        self.send(302, redirect=RESULT)

    def result(self, sid):
        with self.server.lock:
            entry = self.server.sessions.get(sid, {})
            result = entry.get("result") if entry.get("until", 0) > monotonic() else None
        if not result:
            return self.send(303, redirect=ROOT + "expired")
        title, lines, success = result
        body = "<ul>" + "".join(f"<li>{html.escape(line)}</li>" for line in lines) + "</ul>"
        if success:
            body += "<aside>You can close this tab. The daily sync runs separately on this Mac.</aside>"
        else:
            body += RETRY
        self.page(title, body)
        if success and self.server.stop_after_success:
            self.server.shutdown()

    def do_GET(self):
        if self.headers.get_all("Host") != [self.server.host]:
            return self.send(403)
        try:
            parts = url.urlsplit(self.path)
            if parts.scheme or parts.netloc:
                return self.send(400)
            cookies = http.cookies.SimpleCookie(self.headers.get("Cookie", ""))
            key = self.server.cookie
            sid = cookies[key].value if key in cookies else ""
            if self.command == "POST":
                if parts.path in (CALLBACK, FINISH):
                    return self.send(302, redirect=ROOT + "expired")
                return self.start(sid) if parts.path == ROOT + "start" else self.send(404)
            if parts.path == "/":
                return self.send(303, redirect=ROOT)
            if parts.path == ROOT:
                return self.form()
            if parts.path == FINISH and self.server.live:
                return self.finish(sid, parts.query)
            if parts.path == CALLBACK and not self.server.live:
                return self.callback(sid, url.parse_qs(parts.query, max_num_fields=16, keep_blank_values=True))
            if parts.path == RESULT:
                return self.result(sid)
            if parts.path == ROOT + "expired":
                return self.page("Sign-in expired or already used", RETRY, status=403)
            return self.send(404)
        except (ValueError, http.cookies.CookieError):
            if self.path.startswith(CALLBACK):
                return self.send(302, redirect=ROOT + "expired")
            return self.send(400)

    do_POST = do_GET


def make_server(connect, port=8765, *, reconnect_url=None, production_claim=None):
    return _SetupServer(connect, port, reconnect_url=reconnect_url, production_claim=production_claim)


def serve(connect, *, reconnect_url=None, production_claim=None):
    with make_server(connect, port=8766 if production_claim else 8765,
                     reconnect_url=reconnect_url, production_claim=production_claim) as server:
        server.stop_after_success = True
        print(f"QuickBooks {server.environment.lower()} setup at {server.origin}{ROOT}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
