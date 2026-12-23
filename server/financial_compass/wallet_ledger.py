"""Reconcile overlapping Statement Bureau snapshots in integer USD cents."""
import csv
import hashlib
import io
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

EASTERN = ZoneInfo("America/New_York")
ACCOUNTS = ("Apple Card", "Apple Cash")
DAYS = 30


class Review(Exception):
    """A fixed, nonsensitive reason safe to display to the operator."""


def cents(text):
    if not re.fullmatch(r"-?[0-9]{1,10}(?:\.[0-9]{1,2})?", text):
        raise Review("invalid-amount")
    dollars, _, fraction = text.lstrip("-").partition(".")
    return (-1 if text.startswith("-") else 1) * (int(dollars) * 100 + int(fraction.ljust(2, "0")))


def observation(line):
    fields = line.split()
    if len(fields) != 2:
        raise Review("expected-card-owed-and-cash")
    # Internally liabilities are negative. An overpaid card has negative debt.
    return {"Apple Card": -cents(fields[0]), "Apple Cash": cents(fields[1])}


def moment(ns):
    return datetime.fromtimestamp(ns // 1_000_000_000, EASTERN)


def totals(rows):
    return {a: sum(row["value"] for row in rows.values() if row["account"] == a)
            for a in ACCOUNTS}


def digest_of(raw):
    return hashlib.sha256(raw).hexdigest()


def enroll(raw, stamp, balances, now):
    if abs((now - moment(stamp)).total_seconds()) > 3600:
        raise Review("fresh-baseline-required")
    rows = parse(raw, moment(stamp).date())
    return {
        "format": "apple-wallet-v1",
        "opened": now.date().isoformat(),
        "opened_at": now.isoformat(timespec="seconds"),
        "initial": balances,
        "initial_totals": totals(rows),
        "baseline": rows,
        "rows": rows,
        "source_ns": stamp,
        "digest": digest_of(raw),
        "balances": balances,
        "checks": [],
        "receipts": [],
        "issue": None,
    }


def refresh(state, raw, stamp, now, *, scheduled=False):
    """Always compare net movement against the same baseline, never compound imports."""
    digest = digest_of(raw)
    if stamp < state["source_ns"] or (stamp == state["source_ns"] and digest != state["digest"]):
        raise Review("export-out-of-order")
    result = dict(state, issue=None)
    if scheduled and result.get("agent_source_ns") != stamp:
        result["agent_source_ns"] = stamp
        result["agent_checked"] = now.isoformat(timespec="seconds")
    if stamp == state["source_ns"]:
        return result
    rows = parse(raw, moment(stamp).date())
    previous = state["rows"]
    check_overlap(previous, rows)
    sums = totals(rows)
    balances = {a: state["initial"][a] + sums[a] - state["initial_totals"][a] for a in ACCOUNTS}
    receipt = {
        "source_ns": stamp, "digest": digest, "balances": balances,
        "processed": now.isoformat(timespec="seconds"), "agent": scheduled,
        "added": len(rows.keys() - previous.keys()),
        "removed": len(previous.keys() - rows.keys()),
        "changed": sum(previous[k] != rows[k] for k in previous.keys() & rows.keys()),
    }
    return dict(result, source_ns=stamp, digest=digest, balances=balances, rows=rows,
                receipts=(state["receipts"] + [receipt])[-400:])


def bounds(state):
    opened = date.fromisoformat(state["opened"])
    return opened + timedelta(days=1), opened + timedelta(days=DAYS)


def verify(state, now, observed):
    day = now.date()
    start, end = bounds(state)
    if not start <= day <= end:
        raise Review("outside-verification-window")
    seen = moment(state["source_ns"])
    if (state.get("issue") or seen.date() != day
            or not 0 <= (now - seen).total_seconds() <= 7200):
        raise Review("check-requires-fresh-export")
    delta = {a: state["balances"][a] - observed[a] for a in ACCOUNTS}
    check = {
        "day": day.isoformat(), "checked": now.isoformat(timespec="seconds"),
        "source_ns": state["source_ns"], "digest": state["digest"],
        "observed": observed, "calculated": state["balances"], "delta": delta,
        "result": "different" if any(delta.values()) else "matched",
    }
    # Retain prior evidence when a discrepancy is double-checked.
    if (not state["checks"] or any(state["checks"][-1][field] != check[field]
                                  for field in ("day", "source_ns", "observed"))):
        state["checks"].append(check)
    return {"day": check["day"], "result": check["result"], "delta_cents": delta}


def summary(state, now, command):
    start, end = bounds(state)
    today = now.date()
    days = {}
    for i in range(DAYS):
        day = start + timedelta(days=i)
        if day <= today:
            days[day.isoformat()] = "missing" if day < today else "pending"
    for check in state["checks"]:
        days[check["day"]] = check["result"]
    last = moment(state["source_ns"])
    out = {
        "source_time": last.isoformat(timespec="seconds"),
        "issue": state["issue"], "fresh_today": last.date() == today and not state["issue"],
        "agent_checked": state.get("agent_checked"),
        "agent_read_latest": state.get("agent_source_ns") == state["source_ns"],
        "days_with_any_difference": len({c["day"] for c in state["checks"]
                                         if c["result"] == "different"}),
        "counts": {a: sum(r["account"] == a for r in state["rows"].values()) for a in ACCOUNTS},
        "start": str(start), "end": str(end),
        "days": {k: list(days.values()).count(k) for k in ("matched", "different", "missing", "pending")},
    }
    if command == "balances":
        out["calculated_cents"] = state["balances"]
    if command == "report":
        out["calendar"] = days
        out["observations"] = [{k: c[k] for k in ("checked", "result", "delta")}
                               for c in state["checks"]]
        out["runs"] = [{"time": moment(r["source_ns"]).isoformat(), "agent": r["agent"],
                        "added": r["added"], "removed": r["removed"], "changed": r["changed"]}
                       for r in state["receipts"][-60:]]
    return out


def parse_day(value):
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise Review("invalid-date") from None


def parse(raw, asof):
    try:
        reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
        required = {"Date", "Clearing Date", "Purchased By", "Inflow", "Outflow", "Transaction ID", "Type"}
        if set(reader.fieldnames or []) != required or len(reader.fieldnames) != len(required):
            raise Review("unexpected-columns")
        rows = {}
        for item in reader:
            if None in item or None in item.values():
                raise Review("incomplete-row")
            # Statement Bureau 1.5.4 uses "Wallet Card" for both Account Name
            # values. Purchased By carries the actual name with a nonbreaking
            # space. Verify the mapping with isolated exports on app changes.
            account = " ".join(item["Purchased By"].split())
            key = item["Transaction ID"].strip()
            if account not in ACCOUNTS or not key or len(key) > 256 or key in rows:
                raise Review("invalid-or-duplicate-transaction")
            day = parse_day(item["Date"])
            cleared = parse_day(item["Clearing Date"]) if item["Clearing Date"] else None
            status = item["Type"].rsplit(" - ", 1)[-1].strip().lower()
            if status not in ("booked", "pending"):
                raise Review("unknown-transaction-status")
            if day > asof + timedelta(days=1) or (cleared and cleared > asof + timedelta(days=1)):
                raise Review("future-transaction")
            incoming, outgoing = (cents(item[k] or "0") for k in ("Inflow", "Outflow"))
            if incoming < 0 or outgoing < 0 or (incoming and outgoing) or not any(
                    item[k] for k in ("Inflow", "Outflow")):
                raise Review("ambiguous-sign")
            rows[key] = {"account": account, "day": str(day), "cleared": str(cleared) if cleared else "",
                         "booked": status == "booked",
                         "value": incoming - outgoing}
    except (UnicodeError, csv.Error):
        raise Review("invalid-csv") from None
    if set(r["account"] for r in rows.values()) != set(ACCOUNTS):
        raise Review("incomplete-accounts")
    return rows


def check_overlap(previous, rows):
    # Fixed start date: missing booked entries can signal a truncated download,
    # a renamed template or a change to Wallet access. Never erase them silently.
    for key in previous.keys() & rows.keys():
        if rows[key]["account"] != previous[key]["account"]:
            raise Review("changed-account")
    added = set(rows) - set(previous)
    for key in previous.keys() - rows.keys():
        old = previous[key]
        if old["booked"]:
            raise Review("missing-cleared-transaction")
        # Apple may replace the id and adjust the amount as a charge clears.
        matches = [k for k in added if rows[k]["account"] == old["account"]
                   and rows[k]["booked"] and rows[k]["day"] == old["day"]
                   and (rows[k]["value"] < 0) == (old["value"] < 0)]
        if len(matches) != 1:
            raise Review("unresolved-pending-change")
        added.remove(matches[0])
