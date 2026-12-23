"""Optional read-only Monarch comparison for the existing 30-day Plaid window."""
import argparse
from collections import Counter
from datetime import date, datetime, time
import http.server
import json
import os
from pathlib import Path
import resource
import secrets
import sys
import time as clock
from urllib.parse import parse_qs, urlsplit

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import monarch_mcp as mcp, monarch_reference as reference, plaid_worker as w, storage
else:
    from . import monarch_mcp as mcp, monarch_reference as reference, plaid_worker as w, storage

START = time(7, 15)


class Grant(storage.EncryptedStore):
    """Separate ciphertext and lock. The Plaid ledger never holds an OAuth token."""
    record_format = "monarch-read-v1"

    def __init__(self, root=storage.PLAID_ROOT):
        super().__init__(root / "Monarch", storage.KeychainVault(root / "vault"))


def now():
    return datetime.now(w.EASTERN)


def settings(state):
    if not state or not state.get("links") or set(state["ids"]) != set(w.PROVIDERS):
        raise mcp.Error("review-existing-baseline")
    first, last = w.window(state)
    return dict(start=str(first), end=str(last), ids=state["ids"], links=state["links"])


def local_status(grant):
    out = {key: grant[key] for key in ("start", "end", "attempt", "verified", "checked", "issue",
                                       "outcomes", "finished", "summary") if key in grant}
    out.update(registered=bool(grant.get("client_id")),
               enabled=bool(grant.get("refresh") and grant.get("verified")))
    return out


def due(grant, at):
    if not grant.get("refresh") or not grant["start"] <= str(at.date()) <= grant["end"]:
        return False
    if at.time() < START or grant.get("checked", "")[:10] == str(at.date()):
        return False
    attempt = grant.get("attempt")
    if not attempt or attempt["at"][:10] != str(at.date()):
        return True
    return (attempt["count"] < 3
            and at.timestamp() - datetime.fromisoformat(attempt["at"]).timestamp() >= 3600)


def paired_providers(grant, state):
    return {i for i, a in w.roster(state) if a["account_id"] in grant["links"]}


def retirement_ready(grant, state, days):
    # Use the enrolled links, independent of which accounts the app displays.
    # Excluding unpaired rows must never shrink the set we expect to verify.
    expected = {w.label(i, a): "balance-only" if a["type"] == "investment" else "matched"
                for i, a in w.roster(state) if a["account_id"] in grant["links"]}
    if (grant.get("issue") or state["links"] != grant["links"] or state["ids"] != grant["ids"]
            or len(expected) != len(grant["links"]) or "matched" not in expected.values()
            or len(days) != w.DAY_COUNT):
        return False
    # A stale unpaired feed still appears in the import report. It cannot
    # invalidate an otherwise complete day for the enrolled accounts.
    paired = paired_providers(grant, state)
    independent = {name for i, (name, _) in w.PROVIDERS.items() if i not in paired}
    for day, receipt in days.items():
        if not isinstance(receipt, dict) or set(receipt["missing"]) - independent:
            return False
        latest = state["checks"][day][-1]["accounts"]
        observed = {name: row["result"] for name, row in latest.items() if row["result"] != "unpaired"}
        if observed != expected:
            return False
    return True


def finish(grant, state, at):
    report = w.calendar(state, at)
    days = report["days"]
    totals = Counter()
    for d in days.values():
        if isinstance(d, dict):
            totals.update(d["outcomes"])
    final = state["checks"].get(grant["end"], [])
    all_clear = retirement_ready(grant, state, days)
    grant["summary"] = {
        "observed_days": sum(isinstance(d, dict) for d in days.values()),
        "missed_days": [d for d, v in days.items() if not isinstance(v, dict)],
        "partial_days": [d for d, v in days.items() if isinstance(v, dict) and v["missing"]],
        "ever_different_days": sum(any(c["outcomes"].get("different") for c in state["checks"][d])
                                   for d, v in days.items() if isinstance(v, dict)),
        "ever_posting_delay_days": sum(any(c["outcomes"].get("posting-delay") for c in state["checks"][d])
                                       for d, v in days.items() if isinstance(v, dict)),
        "paired_accounts": len(grant["links"]),
        "account_days": dict(totals),
        "last_day": final[-1]["outcomes"] if final else None,
        "recommendation": "review-for-retirement" if all_clear else "keep-monarch-and-review",
    }
    grant.pop("refresh", None)
    grant["finished"] = w.stamp(at)


def compare(auth, grant, store, at, *, trial=False):
    state = store.load()
    if settings(state) != settings_from(grant):
        raise mcp.Error("comparison-scope-changed")
    first, last = w.window(state)
    earliest = date.fromisoformat(state["opened"]) if trial else first
    if not earliest <= at.date() <= last:
        raise mcp.Error("outside-verification-window")
    paired = paired_providers(grant, state)
    if not paired or not all(w.fresh(state, i, at) for i in paired):
        raise mcp.Error("waiting-for-paired-imports")
    token, replacement = mcp.exchange(grant["client_id"], refresh=grant["refresh"])
    grant["refresh"] = replacement
    auth.save(grant)  # Persist rotation before any account calls.
    scope = w.reference_scope(state, at)
    client = mcp.Client(token)

    def read(key, args):
        if now().date() != at.date():
            raise mcp.Error("comparison-day-changed")
        return client(key, args)

    payload = reference.fetch(read, scope)
    if not set(grant["links"].values()).issubset({row["id"] for row in payload["accounts"]}):
        raise mcp.Error("monarch-baseline-incomplete")
    with store.locked():
        state = store.load()
        current = now()
        if (at.date() != current.date() or settings(state) != settings_from(grant)
                or scope != w.reference_scope(state, current)):
            raise mcp.Error("comparison-scope-changed")
        result = w.reconcile(state, payload, current)
        if (any(not w.fresh(state, i, current) for i in paired) or state["links"] != grant["links"]
                or result["outcomes"].get("review-link")
                or sum("balance_only" in r for r in result["accounts"].values()) != len(grant["links"])):
            raise mcp.Error("review-account-links")
        # Setup proves access without modifying the baseline or a previous daily receipt.
        if not trial:
            store.save(state)
    return result


def settings_from(grant):
    return {k: grant[k] for k in ("start", "end", "ids", "links")}


def attempt(auth, grant, store, at, *, trial=False):
    if not trial:
        previous = grant.get("attempt", {})
        count = previous.get("count", 0) if previous.get("at", "")[:10] == str(at.date()) else 0
        grant["attempt"] = {"at": w.stamp(at), "count": count + 1}
        auth.save(grant)
    try:
        result = compare(auth, grant, store, at, trial=trial)
    except (mcp.Error, reference.Error) as error:
        grant["issue"] = str(error)
    except storage.Busy:
        grant["issue"] = "import-busy"
    except Exception:
        grant["issue"] = "comparison-failed"
    else:
        grant.pop("issue", None)
        grant["outcomes"] = result["outcomes"]
        grant["verified" if trial else "checked"] = w.stamp(at)
        if not trial and str(at.date()) == grant["end"]:
            finish(grant, store.load(), at)
    if grant.get("issue") == "reauthorization-required":
        grant.pop("refresh", None)
    auth.save(grant)
    return int("issue" in grant)


def scheduled(store, at, auth=None):
    auth = auth or Grant()
    if not auth.path.exists():
        return 0
    with auth.locked():
        grant = auth.load()
        if not grant or grant.get("finished") or not grant.get("end"):
            return 0
        if str(at.date()) > grant["end"]:
            finish(grant, store.load(), at)
            auth.save(grant)
            return 0
        if grant.get("refresh") and not grant.get("verified"):
            # An interrupted setup cannot start unverified scheduled comparisons.
            return 1
        if due(grant, at):
            return attempt(auth, grant, store, at)
    return 0


class Callback(http.server.BaseHTTPRequestHandler):
    """Serve a short-lived PKCE browser flow only on this Mac's loopback address."""
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(4)

    def send_page(self, status, text="", location=None):
        raw = text.encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        if location:
            self.send_header("Location", location)
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        server = self.server
        if self.headers.get_all("Host") != [server.host]:
            return self.send_page(400)
        if self.path == server.entry:
            return self.send_page(303, location=server.authorize)
        if self.path == "/result" and server.result:
            server.done = True
            return self.send_page(200, server.result)
        target = urlsplit(self.path)
        if target.path != "/callback" or server.result:
            return self.send_page(404)
        query = parse_qs(target.query, keep_blank_values=True)
        if query.get("state") != [server.state] or query.get("iss", [mcp.ORIGIN]) != [mcp.ORIGIN]:
            return self.send_page(400)
        server.result = "Financial Compass could not verify the connection. Check its local status."
        codes = query.get("code", [])
        if "error" in query:
            server.result = "Monarch access was not approved. No schedule was changed."
        elif len(codes) == 1 and codes[0]:
            try:
                if server.accept_code(codes[0]):
                    server.result = ("Financial Compass connected. Read-only access, renewal and the "
                                     "comparison were verified on this Mac. You can close this tab.")
            except Exception:
                pass
        self.send_page(303, location="/result")


class LocalServer(http.server.HTTPServer):
    allow_reuse_address = False

    def handle_error(self, *args):
        pass  # No callback URL or authorization material in logs.


def connect(auth, store):
    scope = settings(store.load())
    if str(now().date()) > scope["end"]:
        raise mcp.Error("outside-verification-window")
    with auth.locked():
        grant = auth.load() or {"format": auth.record_format}
        if grant.get("refresh") or grant.get("finished"):
            raise mcp.Error("already-enrolled-or-completed")
        with LocalServer(("127.0.0.1", grant.get("port", 0)), Callback) as server:
            server.host = "127.0.0.1:" + str(server.server_port)
            origin = "http://" + server.host
            redirect = origin + "/callback"
            if not grant.get("client_id"):
                grant.update(client_id=mcp.register(redirect), port=server.server_port)
                auth.save(grant)
            client_id = grant["client_id"]
            server.authorize, verifier, server.state = mcp.authorization(client_id, redirect)
            server.entry = "/connect/" + secrets.token_urlsafe(24)
            server.result, server.done, server.timeout = None, False, 1

            def accept_code(code):
                _, refresh = mcp.exchange(client_id, code=code, redirect=redirect, verifier=verifier)
                grant.update(scope, refresh=refresh)
                grant.pop("verified", None)
                auth.save(grant)
                return not attempt(auth, grant, store, now(), trial=True)

            server.accept_code = accept_code
            until = clock.monotonic() + 900
            print(origin + server.entry, flush=True)
            while not server.done and clock.monotonic() < until:
                server.handle_request()
            if not grant.get("verified") or not grant.get("refresh"):
                raise mcp.Error(grant.get("issue", "connection-not-completed"))
            return local_status(grant)


def main():
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("command", choices=["connect", "check", "status", "disable"])
    command = parser.parse_args().command
    auth, store = Grant(), storage.PlaidStore()
    if command == "connect":
        result = connect(auth, store)
    else:
        with auth.locked():
            grant = auth.load() or {}
            if command == "disable" and grant.pop("refresh", None):
                auth.save(grant)
            if command == "check":
                if not grant.get("refresh"):
                    raise mcp.Error("connect-first")
                attempt(auth, grant, store, now(), trial=True)
            result = local_status(grant)
    print(json.dumps(result, indent=2))
    return int(command == "check" and bool(result.get("issue")))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except mcp.Error as error:
        print("Monarch needs attention:", error)
    except storage.Busy:
        print("Monarch check in progress.")
    except Exception:
        print("Check Monarch authorization, login Keychain and local worker.")
    sys.exit(1)
