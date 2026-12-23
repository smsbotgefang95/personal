"""Financial Compass's read-only Monarch MCP client. No browser cookies or Codex."""
import base64
import hashlib
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request

ORIGIN = "https://api.monarch.com"
RESOURCE = ORIGIN + "/mcp"
READ = "mcp:read"
AGENT = "FinancialCompass/1.0 (Macintosh; Personal finance MCP client)"
LIMIT = 8 * 1024 * 1024
PROTOCOLS = ("2025-11-25", "2025-06-18", "2025-03-26")
TOOLS = {"get_accounts": "GetAccounts", "get_transactions": "GetTransactions"}


class Error(Exception):
    """Only fixed, non-sensitive messages may be displayed or recorded."""


class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise Error("unexpected-redirect")


def post(path, body, *, headers=None, form=False):
    if path not in ("/mcp", "/oauth/register", "/oauth/token/"):
        raise Error("unsupported-path")
    head = {"User-Agent": AGENT, "Accept": "application/json",
            "Content-Type": "application/x-www-form-urlencoded" if form else "application/json"}
    if path == "/mcp":
        head["Accept"] += ", text/event-stream"
        head.update(headers or {})
    data = (urllib.parse.urlencode(body) if form else json.dumps(body, allow_nan=False)).encode()
    req = urllib.request.Request(ORIGIN + path, data=data, headers=head)
    try:
        with urllib.request.build_opener(Direct()).open(req, timeout=25) as reply:
            if reply.status == 202 and path == "/mcp":
                return {}, None
            if reply.headers.get_content_type() == "text/event-stream" and path == "/mcp":
                payload = event(reply, body.get("id"))
            else:
                raw = reply.read(LIMIT + 1)
                if len(raw) > LIMIT or reply.headers.get_content_type() != "application/json":
                    raise Error("invalid-monarch-response")
                payload = json.loads(raw)
            if not isinstance(payload, dict):
                raise Error("invalid-monarch-response")
            return payload, reply.headers.get("Mcp-Session-Id")
    except urllib.error.HTTPError as exc:
        exc.close()
        if exc.code == 429:
            raise Error("monarch-rate-limit") from None
        if path == "/oauth/token/" and exc.code in (400, 401, 403):
            raise Error("reauthorization-required") from None
        raise Error(f"monarch-http-{exc.code}") from None
    except (OSError, ValueError):
        raise Error("monarch-unavailable") from None


def event(stream, request_id):
    remaining, lines = LIMIT, []
    until = time.monotonic() + 45
    while remaining > 0 and time.monotonic() < until:
        line = stream.readline(remaining + 1)
        remaining -= len(line)
        if not line or remaining < 0:
            break
        if line.startswith(b"data:"):
            lines.append(line[5:].strip())
        if not line.strip() and lines:
            message = json.loads(b"\n".join(lines))
            if isinstance(message, dict) and message.get("id") == request_id:
                return message
            lines = []
    raise Error("incomplete-monarch-stream")


def register(redirect):
    data, _ = post("/oauth/register", {
        "client_name": "Financial Compass", "redirect_uris": [redirect],
        "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"],
        "token_endpoint_auth_method": "none", "scope": READ,
    })
    if (not isinstance(data.get("client_id"), str) or not data["client_id"]
            or data.get("redirect_uris") != [redirect]
            or data.get("token_endpoint_auth_method", "none") != "none"
            or data.get("scope", READ) != READ or data.get("client_secret")):
        raise Error("unexpected-monarch-registration")
    return data["client_id"]


def authorization(client_id, redirect):
    verifier, state = secrets.token_urlsafe(48), secrets.token_urlsafe(32)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    params = dict(response_type="code", client_id=client_id, redirect_uri=redirect,
                  scope=READ, resource=RESOURCE, state=state,
                  code_challenge=challenge, code_challenge_method="S256")
    return ORIGIN + "/oauth/authorize/?" + urllib.parse.urlencode(params), verifier, state


def exchange(client_id, *, code=None, redirect=None, verifier=None, refresh=None):
    args = {"client_id": client_id, "resource": RESOURCE}
    if refresh:
        args.update(grant_type="refresh_token", refresh_token=refresh, scope=READ)
    else:
        args.update(grant_type="authorization_code", code=code, redirect_uri=redirect,
                    code_verifier=verifier)
    reply, _ = post("/oauth/token/", args, form=True)
    # RFC 6749 §5.1 permits omitting scope only when unchanged from the request.
    next_refresh = reply.get("refresh_token", refresh)
    token = reply.get("access_token")
    if (reply.get("scope", READ) != READ or str(reply.get("token_type")).lower() != "bearer"
            or not all(isinstance(v, str) and v and v.isprintable() for v in (next_refresh, token))):
        raise Error("expected-read-only-renewable-access")
    return token, next_refresh


class Client:
    """A single short-lived session, limited to the two reviewed read operations."""

    def __init__(self, token):
        self.headers = {"Authorization": "Bearer " + token}
        self.number = 0
        opened = self.rpc("initialize", {"protocolVersion": PROTOCOLS[0], "capabilities": {},
                                         "clientInfo": {"name": "Financial Compass", "version": "1.0"}})
        protocol = opened.get("protocolVersion")
        if protocol not in PROTOCOLS:
            raise Error("unsupported-monarch-protocol")
        self.headers["MCP-Protocol-Version"] = protocol
        self.rpc("notifications/initialized", {}, notification=True)
        self.tools = {}
        cursor = None
        for _ in range(10):
            listing = self.rpc("tools/list", {"cursor": cursor} if cursor else {})
            for tool in listing["tools"]:
                name = tool["name"]
                for alias, canonical in TOOLS.items():
                    if name in (canonical, alias):
                        self.tools[alias] = name, tool["inputSchema"]["properties"]
            cursor = listing.get("nextCursor")
            if not cursor or len(self.tools) == len(TOOLS):
                break
        if self.tools.keys() != TOOLS.keys():
            raise Error("missing-monarch-read-tools")

    def rpc(self, method, params, *, notification=False):
        if method not in {"initialize", "notifications/initialized", "tools/list", "tools/call"}:
            raise Error("unsupported-method")
        if method == "tools/call" and params.get("name") not in (*TOOLS, *TOOLS.values()):
            raise Error("unsupported-tool")
        message = {"jsonrpc": "2.0", "method": method, "params": params}
        if not notification:
            self.number += 1
            message["id"] = self.number
        result, session = post("/mcp", message, headers=self.headers)
        if session and method == "initialize":
            if not session.isascii() or not session.isprintable():
                raise Error("invalid-monarch-session")
            self.headers["Mcp-Session-Id"] = session
        if notification:
            return
        if (result.get("jsonrpc") != "2.0" or result.get("id") != self.number
                or "error" in result or not isinstance(result.get("result"), dict)):
            raise Error("monarch-protocol-error")
        return result["result"]

    def __call__(self, key, args):
        if key not in TOOLS:
            raise Error("unsupported-tool")
        name, fields = self.tools[key]
        arguments = dict(args)
        if "intent" in fields:
            arguments["intent"] = "organizing_finances"
        if not arguments.keys() <= fields.keys():
            raise Error("changed-monarch-input")
        reply = self.rpc("tools/call", {"name": name, "arguments": arguments})
        if reply.get("isError"):
            raise Error("monarch-read-failed")
        structured = reply.get("structuredContent")
        if isinstance(structured, dict):
            value = structured.get("result", structured)
        else:
            blocks = reply.get("content", [])
            if len(blocks) != 1 or blocks[0].get("type") != "text":
                raise Error("unexpected-monarch-content")
            value = blocks[0]["text"]
        decoded = json.loads(value) if isinstance(value, str) else value
        if not isinstance(decoded, dict):
            raise Error("unexpected-monarch-content")
        return decoded
