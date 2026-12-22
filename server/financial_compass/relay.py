"""One-time QuickBooks OAuth handoff behind the HTTPS reverse proxy.

The browser receives only a ticket. The Mac must also supply the random proof
whose SHA-256 digest it sent as OAuth state. No app keys or token exchange here.
"""

import hashlib
import hmac
import http.server
import json
import re
import secrets
from time import monotonic
from urllib.parse import parse_qsl


CALLBACK = "/api/financial-compass/quickbooks/callback"
CLAIM = "/api/financial-compass/quickbooks/claim"
FINISH = "http://localhost:8766/quickbooks/finish?ticket="
TTL = 120
MAX_PENDING = 256
NONCE = re.compile(r"[A-Za-z0-9_-]{43}")


def _unique(pairs):
    fields = {}
    for key, value in pairs:
        if key in fields:
            raise ValueError("Duplicate field")
        fields[key] = value
    return fields


def _callback(query):
    if (len(query) > 4096 or not re.fullmatch(r"[!-~]+", query)
            or "#" in query or re.search(r"%(?![0-9a-fA-F]{2})", query)):
        raise ValueError("Invalid query")
    fields = _unique(parse_qsl(query, keep_blank_values=True, strict_parsing=True,
                               max_num_fields=16, errors="strict"))
    state = fields.get("state", "")
    if not re.fullmatch(r"[0-9a-f]{64}", state):
        raise ValueError("Invalid state")
    if "error" in fields:
        if not fields["error"] or "code" in fields or "realmId" in fields:
            raise ValueError("Invalid denial")
        return {"state": state, "error": "denied"}
    code, realm = fields.get("code", ""), fields.get("realmId", "")
    if not re.fullmatch(r"[!-~]{1,512}", code) or not re.fullmatch(r"[0-9]{1,32}", realm):
        raise ValueError("Invalid callback")
    return {"state": state, "code": code, "realmId": realm}


class _Relay(http.server.HTTPServer):
    # One request at a time makes verification and consumption atomic. nginx
    # buffers requests and the backend accepts only small loopback requests.
    def __init__(self, port):
        self.pending = {}
        super().__init__(("127.0.0.1", port), _Handler)

    def service_actions(self):
        # serve_forever calls this even during idle periods.
        now = monotonic()
        for ticket, (expiry, _) in list(self.pending.items()):
            if expiry <= now:
                del self.pending[ticket]

    def handle_error(self, *args):
        pass  # Never print request data or tracebacks.


class _Handler(http.server.BaseHTTPRequestHandler):
    timeout = 3

    def log_message(self, *args):
        pass  # The callback request line includes an authorization code.

    def send_error(self, code, message=None, explain=None):
        # BaseHTTPRequestHandler would otherwise echo malformed requests.
        self._send(code)

    def _send(self, status, *, ticket=None, result=None):
        body = json.dumps(result).encode("ascii") if result is not None else b""
        self.send_response_only(status)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Connection", "close")
        self.send_header("Content-Length", str(len(body)))
        if result is not None:
            self.send_header("Content-Type", "application/json")
        if ticket is not None:
            self.send_header("Location", FINISH + ticket)
        self.end_headers()
        self.wfile.write(body)
        self.close_connection = True

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path != CALLBACK:
            return self._send(404)
        try:
            payload = _callback(query)
        except ValueError:
            return self._send(400)
        self.server.service_actions()
        if len(self.server.pending) >= MAX_PENDING:
            return self._send(503)
        ticket = secrets.token_urlsafe(32)
        if ticket in self.server.pending:
            return self._send(503)
        self.server.pending[ticket] = (monotonic() + TTL, payload)
        self._send(302, ticket=ticket)

    def do_POST(self):
        if self.path != CLAIM:
            return self._send(404)
        if (len(self.headers.get_all("Content-Type", [])) != 1
                or self.headers.get_content_type() != "application/json"):
            return self._send(415)
        lengths = self.headers.get_all("Content-Length", [])
        if (self.headers.get("Transfer-Encoding") is not None or len(lengths) != 1
                or not re.fullmatch(r"[0-9]{1,3}", lengths[0]) or not 1 <= int(lengths[0]) <= 512):
            return self._send(400)
        try:
            body = self.rfile.read(int(lengths[0]))
            if len(body) != int(lengths[0]):
                return self._send(400)
            data = json.loads(body.decode("utf-8"), object_pairs_hook=_unique)
        except ValueError:
            return self._send(400)
        if (not isinstance(data, dict) or set(data) != {"ticket", "proof"}
                or not all(isinstance(v, str) and NONCE.fullmatch(v) for v in data.values())):
            return self._send(400)
        state = hashlib.sha256(data["proof"].encode("ascii")).hexdigest()
        self.server.service_actions()
        item = self.server.pending.get(data["ticket"])
        if item is None or not hmac.compare_digest(state, item[1]["state"]):
            return self._send(404)
        del self.server.pending[data["ticket"]]
        self._send(200, result=item[1])


def make_server(port=18766):
    return _Relay(port)


def serve():
    with make_server() as server:
        server.serve_forever()


if __name__ == "__main__":
    try:
        serve()
    except KeyboardInterrupt:
        pass
    except Exception:
        raise SystemExit(1) from None
