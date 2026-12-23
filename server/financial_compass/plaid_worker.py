"""Financial Compass — local read-only imports from seven existing Plaid Items."""
import argparse
from collections import Counter
from datetime import date, datetime, time, timedelta
import json
import os
from pathlib import Path
import re
import resource
import select
import stat
import sys
import termios
import tty
import urllib.error
import urllib.request

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import storage, plaid_source as source, plaid_compare as matcher
else:
    from . import storage, plaid_source as source, plaid_compare as matcher

EASTERN = matcher.EASTERN
DAY_COUNT = 30
START = time(6, 15)
CONFIG = Path.home() / "Library/Application Support/plaid-cli/config.json"
# Public Plaid institution IDs only. Enrollment pins the individual Item IDs in the vault.
PROVIDERS = {
    "ins_12": ("Fidelity", "investments"),
    "ins_115610": ("Merrill", "investments"),
    "ins_132364": ("CIT Bank", "transactions"),
    "ins_127989": ("Bank of America", "transactions"),
    "ins_56": ("Chase", "transactions"),
    "ins_5": ("Citi", "transactions"),
    "ins_128026": ("Capital One", "transactions"),
}
READS = {"/item/get", "/accounts/get", "/transactions/sync",
         "/investments/holdings/get", "/investments/transactions/get"}
Error = source.SourceError


class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise Error("redirect-rejected")


def client(config, item):
    # Ordinary daily imports never gain access to on-demand refresh endpoints.
    return _transport(config, item, READS)


def _transport(config, item, paths):
    production = config["environments"]["production"]
    credentials = {"client_id": config["client_id"], "secret": production["secret"],
                   "access_token": item["access_token"]}
    opener = urllib.request.build_opener(Direct())

    def call(path, body):
        if path not in paths or body.keys() & credentials.keys():
            raise Error("unsupported-call")
        request = urllib.request.Request(
            "https://production.plaid.com" + path,
            headers={"Content-Type": "application/json", "Plaid-Version": "2020-09-14"},
            data=json.dumps(dict(body, **credentials)).encode())
        try:
            with opener.open(request, timeout=25) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            try:
                code = json.load(exc).get("error_code")
            except Exception:
                code = None
            raise Error(code if isinstance(code, str) and re.fullmatch("[A-Z0-9_]{2,80}", code)
                        else "provider-http-error") from None
        except (OSError, ValueError):
            raise Error("network-or-response-error") from None
    return call


def read_config(path=CONFIG):
    if path.resolve() != path:
        raise Error("unsafe-config-path")
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as f:
        info = os.fstat(f.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_nlink != 1
                or info.st_mode & 0o077 or not 0 < info.st_size <= 4 * 1024 * 1024):
            raise Error("expected-private-config")
        config = json.load(f)
    if config.get("env") != "production":
        raise Error("unexpected-environment")
    return config


def stamp(now):
    return now.isoformat(timespec="seconds")


def initialize(config, today):
    items = config["environments"]["production"]["items"]
    ids = {i["institution_id"]: i["item_id"] for i in items}
    if (len(items) != len(PROVIDERS) or set(ids) != set(PROVIDERS)
            or len(set(ids.values())) != len(PROVIDERS) or not all(ids.values())):
        raise Error("review-existing-connections")
    return {"format": "plaid-v1", "opened": today.isoformat(), "ids": ids,
            "sources": {}, "attempts": {}, "daily": {}, "checks": {}, "links": {}}


def source_health(data, now):
    kind = PROVIDERS[data["item"]["institution_id"]][1]
    status = data["status"].get(kind) or {}
    good, bad = (status.get(key) for key in ("last_successful_update", "last_failed_update"))
    try:
        if not good:
            return "no-update-time"
        last = datetime.fromisoformat(good)
        if bad and datetime.fromisoformat(bad) > last:
            return "failed-after-success"
        if now.timestamp() - last.timestamp() > 48 * 3600:
            return "over-48h"
        return "ok"
    except (TypeError, ValueError):
        return "unknown-update-time"


def label(i, account):
    return PROVIDERS[i][0] + " " + str(account.get("mask") or "unmasked")


def configured_item(state, config, i):
    items = [a for a in config["environments"]["production"]["items"]
             if a.get("item_id") == state["ids"][i] and a.get("institution_id") == i]
    if len(items) != 1:
        raise Error("configured-item-changed")
    return items[0]


def due(state, i, now):
    if now.time() < START:
        return False
    attempt = state["attempts"].get(i)
    if not attempt or attempt["day"] != str(now.date()):
        return True
    # One early read after an asynchronous refresh, still under the daily cap.
    refresh = state.get("refreshes", {}).get(i)
    if refresh and refresh["result"] in ("accepted", "uncertain"):
        requested = datetime.fromisoformat(refresh["requested_at"])
        if (attempt["tries"] < 4 and datetime.fromisoformat(attempt["at"]) < requested
                and now.timestamp() - requested.timestamp() >= 60):
            return True
    elapsed = now.timestamp() - datetime.fromisoformat(attempt["at"]).timestamp()
    if attempt.get("error"):
        return attempt["tries"] < 4 and elapsed >= 3600
    return (attempt["tries"] < 4 and elapsed >= 4 * 3600 and
            source_health(state["sources"][i], now) in ("failed-after-success", "over-48h"))


def record_snapshot(state, i, data, now, scheduled, *, recovery=False):
    if (data["item"]["item_id"] != state["ids"][i]
            or data["item"]["institution_id"] != i):
        raise Error("identity-changed")
    health = source_health(data, now)
    refresh = state.get("refreshes", {}).get(i)
    if refresh and health == "ok":
        updated = data["status"][PROVIDERS[i][1]]["last_successful_update"]
        if datetime.fromisoformat(updated).timestamp() > datetime.fromisoformat(refresh["failure"]).timestamp():
            refresh["result"] = "recovered"
    day = str(now.date())
    data["read_at"] = stamp(now)
    receipt = {"read_at": stamp(now), "scheduled": scheduled,
               "health": health, "transactions": len(data["transactions"]),
               "balances": {a["account_id"]: a["balances"]["current"] for a in data["accounts"]}}
    state["sources"][i] = data
    # An extra recovery read cannot fill in a missed scheduled observation.
    if recovery:
        previous = state["daily"].get(day, {}).get(i)
        if not previous:
            return
        receipt.update(scheduled=previous["scheduled"], recovery=True)
    state["daily"].setdefault(day, {})[i] = receipt
    for old in sorted(state["daily"])[:-400]:
        del state["daily"][old]


def import_data(store, state, config, now, scheduled, make_client=client):
    day = str(now.date())
    for i, (_, kind) in PROVIDERS.items():
        if scheduled and not due(state, i, now):
            continue
        prior = state["attempts"].get(i, {})
        attempt = {"day": day, "at": stamp(now), "scheduled": scheduled,
                   "tries": prior["tries"] + 1 if prior.get("day") == day else 1}
        previous = state["sources"].get(i)
        try:
            item = configured_item(state, config, i)
            data = source.fetch(make_client(config, item), previous, kind, now.date())
            record_snapshot(state, i, data, now, scheduled)
        except Error as exc:
            attempt["error"] = str(exc)
        except Exception:
            attempt["error"] = "read-failed"
        state["attempts"][i] = attempt
        # One atomic authenticated commit per Item. One failure cannot halt the others.
        store.save(state)


def window(state):
    first = date.fromisoformat(state["opened"]) + timedelta(days=1)
    return first, first + timedelta(days=DAY_COUNT - 1)


def fresh(state, i, now):
    return (i in state["daily"].get(str(now.date()), {}) and
            not state["attempts"].get(i, {}).get("error"))


def status(state, now):
    out = {}
    for i, (name, kind) in PROVIDERS.items():
        data = state["sources"].get(i, {})
        product = data.get("status", {}).get(kind) or {}
        out[name] = {"today": fresh(state, i, now), "read": data.get("read_at"),
                     "agent": state["attempts"].get(i, {}).get("scheduled"),
                     "accounts": len(data.get("accounts", [])),
                     "transactions": len(data.get("transactions", {})),
                     "holdings": len(data.get("holdings", [])),
                     "health": source_health(data, now) if data else "unavailable",
                     "last_success": product.get("last_successful_update"),
                     "last_failure": product.get("last_failed_update"),
                     "refresh": state.get("refreshes", {}).get(i),
                     "error": state["attempts"].get(i, {}).get("error")}
    return out


ALIASES = {"CIT Bank - Personal": "CIT Bank", "Costco Credit Card": "Citi",
           "Citibank Online": "Citi", "Citibank": "Citi"}
SUBTYPES = {"Checking": "checking", "Savings": "savings", "Credit Card": "credit card",
            "Individual Retirement Account (IRA)": "ira", "401k": "401k",
            "Brokerage (Taxable)": "brokerage", "Health Savings Account (HSA)": "hsa"}


def roster(state):
    for i, data in state["sources"].items():
        for account in data["accounts"]:
            yield i, account


def identify(ref):
    raw = ref["institution"]
    kind = SUBTYPES.get(ref["type"])
    # Monarch's Costco connection reports this credit card as Other.
    if raw == "Costco Credit Card" and ref["type"] == "Other":
        kind = "credit card"
    return ALIASES.get(raw, raw), ref["mask"], kind


def reconcile(state, payload, now):
    today = now.date()
    first, end = window(state)
    if (not first - timedelta(days=1) <= today <= end or payload["end"] != str(today)
            or payload["start"] != str(today - timedelta(days=matcher.WINDOW + matcher.OVERLAP - 1))):
        raise Error("wrong-comparison-window")
    refs, tx = payload["accounts"], payload["transactions"]
    ref_ids = {a["id"] for a in refs}
    if (not refs or len(ref_ids) != len(refs) or len(tx) != payload["total"]
            or len({r["id"] for r in tx}) != len(tx)):
        raise Error("incomplete-monarch-page")
    for row in tx:
        if row["account_id"] not in ref_ids or not payload["start"] <= row["date"] <= payload["end"]:
            raise Error("unscoped-transaction")
        # Compare only parent purchases. Require the split amounts to explain the parent.
        parts = row.get("parts") or []
        if bool(row.get("is_split")) != bool(parts) or (
                parts and sum(matcher._cents(v) for v in parts) != matcher._cents(row["amount"])):
            raise Error("inconsistent-split")
    report, new_links = {}, dict(state["links"])
    identities = Counter((PROVIDERS[i][0], a.get("mask"), a.get("subtype"))
                         for i, a in roster(state))
    for i, a in roster(state):
        name, key = label(i, a), a["account_id"]
        identity = (PROVIDERS[i][0], a.get("mask"), a.get("subtype"))
        possible = [ref for ref in refs if identify(ref) == identity]
        if not identity[1] or identities[identity] != 1 or len(possible) != 1:
            report[name] = {"result": "review-link" if possible or key in new_links else "unpaired"}
            continue
        ref = possible[0]
        if (new_links.get(key, ref["id"]) != ref["id"]
                or any(k != key and v == ref["id"] for k, v in new_links.items())):
            report[name] = {"result": "review-link"}
            continue
        new_links[key] = ref["id"]
        if not fresh(state, i, now):
            report[name] = {"result": "missing-import"}
            continue
        data = state["sources"][i]
        rows = [r for r in data["transactions"].values() if r["account_id"] == key]
        other = [r for r in tx if r["account_id"] == ref["id"]]
        # Investments and Transactions have different semantics. No false match for an
        # IRA returned by accounts/get on a Transactions-only bank connection.
        balance_only = a["type"] == "investment"
        result = matcher.compare(a, [] if balance_only else rows, ref,
                                 [] if balance_only else other, today)
        result["source_health"] = source_health(data, now)
        result["balance_only"] = balance_only
        result["splits"] = sum(bool(r.get("is_split")) for r in other
                               if r["date"] >= str(today - timedelta(days=matcher.WINDOW - 1)))
        unavailable = (result["monarch_stale"] or result["closed_at_provider"]
                       or result["needs_reconnect"] or result["sync_disabled"]
                       or result["balance_unavailable"] or result["source_health"] != "ok")
        different = (result["balance_delta_cents"] or result["plaid_only"] or result["monarch_only"]
                     or result["ambiguous"] or result["merchant_conflicts"])
        if (result["posting_delay"] and not unavailable and not result["merchant_conflicts"]
                and not result["ambiguous"] and not result["date_candidates"]):
            result["result"] = "posting-delay"
        else:
            result["result"] = ("different" if different else "check-source" if unavailable
                                else "balance-only" if balance_only else "matched")
        report[name] = result
    if not new_links:
        raise Error("no-comparable-accounts")
    missing = [name for i, (name, _) in PROVIDERS.items() if not fresh(state, i, now)]
    check = {"at": stamp(now), "accounts": report, "missing": missing,
             "outcomes": dict(Counter(r["result"] for r in report.values()))}
    day = str(today)
    history = state["checks"].setdefault(day, [])
    if not history or history[-1]["accounts"] != report or history[-1]["missing"] != missing:
        history.append(check)
    state["links"] = new_links
    return check


def calendar(state, now):
    start, end = window(state)
    days = {}
    for n in range(DAY_COUNT):
        d = start + timedelta(days=n)
        if d > now.date():
            break
        history = state["checks"].get(str(d), [])
        days[str(d)] = ({"outcomes": history[-1]["outcomes"], "attempts": len(history),
                         "missing": history[-1]["missing"]} if history
                        else "pending" if d == now.date() else "missing")
    latest = max(state["checks"], default=None)
    counts = {}
    for day, history in sorted(state["checks"].items()):
        if day < str(start):
            continue
        for account, row in history[-1]["accounts"].items():
            totals = counts.setdefault(account, Counter())
            totals[row["result"]] += 1
            totals["ever_different_days"] += int(any(
                c["accounts"].get(account, {}).get("result") == "different" for c in history))
            totals["ever_posting_delay_days"] += int(any(
                c["accounts"].get(account, {}).get("result") == "posting-delay" for c in history))
    return {"start": str(start), "end": str(end), "days": days, "by_account": counts,
            "latest": state["checks"][latest][-1] if latest else None}


def reference_scope(state, now):
    return {"end": str(now.date()),
            "start": str(now.date() - timedelta(days=matcher.WINDOW + matcher.OVERLAP - 1)),
            "targets": [[PROVIDERS[i][0], a.get("mask")] for i, a in roster(state)],
            "aliases": ALIASES}


def read_reference(state, now):
    # This process receives only selected Monarch fields over a private terminal.
    # Disable echo before advertising readiness. Never put rows in argv or logs.
    fd = sys.stdin.fileno()
    old = termios.tcgetattr(fd) if os.isatty(fd) else None
    if old:
        tty.setraw(fd)
    try:
        scope = reference_scope(state, now)
        print(json.dumps(scope, separators=(",", ":")), flush=True)
        buf = bytearray()
        while len(buf) < 4 * 1024 * 1024 and select.select([fd], [], [], 180)[0]:
            block = os.read(fd, 65536)
            if not block:
                break
            buf.extend(block)
            if b"\n" in block:
                return json.loads(buf)
        raise Error("incomplete-input")
    finally:
        if old:
            termios.tcsetattr(fd, termios.TCSANOW, old)


def scheduled_run(store, state, now):
    # Keep the existing launchd wakeup and lock. A health check can be due
    # even before 06:15, when no ordinary import would run.
    if __name__ == "__main__":
        from financial_compass import plaid_recovery as recovery
    else:
        from . import plaid_recovery as recovery

    importing = not state or any(due(state, i, now) for i in PROVIDERS)
    if not importing and not recovery.local_due(state, now):
        return 0
    cfg = read_config()
    if not state:
        state = initialize(cfg, now.date())
    if importing:
        import_data(store, state, cfg, now, True)
    report = recovery.run_local(store, state, cfg, now)
    return int(any(a.get("error") for a in state["attempts"].values())
               or bool(report and report["issues"]))


def main():
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("command", choices=["scheduled", "sync", "status", "compare", "report"])
    command = parser.parse_args().command
    store = storage.PlaidStore()
    now = datetime.now(EASTERN)
    if command == "scheduled":
        with store.locked():
            code = scheduled_run(store, store.load(), now)
        # Never hold the import lock across Monarch network requests.
        if __name__ == "__main__":
            from financial_compass import monarch_local
        else:
            from . import monarch_local
        try:
            return max(code, monarch_local.scheduled(store, datetime.now(EASTERN)))
        except storage.Busy:
            return code
    if command == "compare":
        with store.locked():
            state = store.load()
            if not state or now.date() > window(state)[1]:
                raise Error("outside-verification-window")
        payload = read_reference(state, now)
        now = datetime.now(EASTERN)
    with store.locked():
        state = store.load()
        if command == "sync":
            cfg = read_config()
            if not state:
                state = initialize(cfg, now.date())
            import_data(store, state, cfg, now, False)
        elif not state:
            raise Error("no-import-yet")
        if command == "compare":
            result = reconcile(state, payload, now)
            store.save(state)
        elif command == "report":
            result = calendar(state, now)
        else:
            result = status(state, now)
        print(json.dumps(result, separators=(",", ":")))
        return int(command == "sync" and not all(r["today"] for r in result.values()))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Error as exc:
        print("Review required:", str(exc))
    except storage.Busy:
        print("Plaid import already running.")
    except Exception:
        print("Plaid check failed. Check configuration, input or login Keychain.")
    sys.exit(1)
