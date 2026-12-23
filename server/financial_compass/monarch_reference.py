"""Read the scoped Monarch reference in memory. No credentials or ledger writes."""
from datetime import date
import json
import re

from . import plaid_compare as matcher

MAX_PAGES = 250
FLAGS = ("closed_at_provider", "needs_reconnect", "sync_disabled")
ACCOUNT_FIELDS = ("id", "type", "institution", "balance", "last_synced_at", *FLAGS)
ROW_FIELDS = ("id", "account_id", "date", "amount", "pending", "merchant",
              "cleansed_description", "is_split")


class Error(ValueError):
    """Fixed diagnostics only, never merchant names, IDs or raw responses."""


def _require(condition, reason="invalid-monarch-response"):
    if not condition:
        raise Error(reason)


def _rows(reply, field):
    _require(isinstance(reply, dict))
    rows = reply.get(field)
    _require(isinstance(rows, list) and all(isinstance(row, dict) for row in rows))
    return rows


def _valid_id(value):
    return isinstance(value, str) and bool(value.strip())


def _cents(amount):
    _require(type(amount) in (int, float), "invalid-monarch-amount")
    try:
        return matcher._cents(amount)
    except (ValueError, ArithmeticError):
        raise Error("invalid-monarch-amount") from None


def _accounts(reply, scope):
    rows = _rows(reply, "accounts")
    _require(not reply.get("truncated") and reply.get("next_offset") is None,
             "incomplete-monarch-accounts")
    targets = {tuple(pair) for pair in scope["targets"]}
    accounts, names, ids = [], [], set()
    for row in rows:
        if row.get("is_manual") is True:
            continue
        name, bank = row.get("name"), row.get("institution")
        _require(isinstance(name, str) and (bank is None or isinstance(bank, str)))
        match = re.search(r"([A-Za-z0-9]{4})\)?\s*$", name)
        if not match or (scope["aliases"].get(bank, bank), match[1]) not in targets:
            continue
        key = row.get("id")
        _require(_valid_id(key) and key not in ids, "ambiguous-monarch-account")
        _require(row.get("is_manual") is False and isinstance(row.get("type"), str)
                 and (row.get("last_synced_at") is None or isinstance(row["last_synced_at"], str))
                 and all(type(row.get(flag)) is bool for flag in FLAGS))
        _require(matcher._usd(row), "unsupported-monarch-currency")
        if row.get("balance") is not None:
            _cents(row["balance"])
        ids.add(key)
        names.append(name)
        accounts.append({**{k: row.get(k) for k in ACCOUNT_FIELDS}, "mask": match[1]})
    _require(accounts, "no-monarch-counterparts")
    return accounts, names, ids


def _transaction(row, ids, seen, start, end):
    key, account = row.get("id"), row.get("account_id")
    _require(_valid_id(key) and key not in seen and _valid_id(account) and account in ids,
             "duplicate-or-unscoped-monarch-transaction")
    seen.add(key)
    day = row.get("date")
    try:
        canonical = date.fromisoformat(day).isoformat()
    except (TypeError, ValueError):
        raise Error("invalid-monarch-date") from None
    _require(canonical == day and start <= day <= end, "invalid-monarch-date")
    _require(matcher._usd(row), "unsupported-monarch-currency")
    _require(type(row.get("pending")) is bool)
    _require(all(row.get(k) is None or isinstance(row[k], str)
                 for k in ("merchant", "cleansed_description")))
    amount = _cents(row.get("amount"))
    splits = [] if row.get("splits") is None else _rows(row, "splits")
    parts = [child.get("amount") for child in splits]
    _require(row.get("is_split") is bool(parts) and
             (not parts or sum(_cents(v) for v in parts) == amount), "inconsistent-monarch-split")
    return {**{k: row.get(k) for k in ROW_FIELDS}, "parts": parts}


def fetch(call, scope):
    """Return one complete worker.reconcile payload or raise before any commit."""
    start, end = scope["start"], scope["end"]
    accounts, names, ids = _accounts(call("get_accounts", {}), scope)
    filters = json.dumps({"transaction_type": "All", "accounts": names})
    transactions, seen = [], set()
    total = None
    for _ in range(MAX_PAGES):
        offset = len(transactions)
        reply = call("get_transactions", {
            "filters": filters, "start_date": start, "end_date": end,
            "include_details": True, "sort_by": "date", "limit": 100, "offset": offset,
        })
        rows = _rows(reply, "transactions")
        count = reply.get("transaction_count")
        _require(type(count) is int and count >= 0 and (total is None or count == total),
                 "invalid-monarch-total")
        total = count
        transactions.extend(_transaction(row, ids, seen, start, end) for row in rows)
        following = reply.get("next_offset")
        if following is None:
            _require(not reply.get("truncated"), "truncated-monarch-page")
            break
        _require(type(following) is int and offset < following == len(transactions) <= total,
                 "invalid-monarch-offset")
    else:
        raise Error("too-many-monarch-pages")
    # Monarch offsets count parents, while the reported total can count split children.
    expanded = sum(len(t["parts"]) or 1 for t in transactions)
    _require(total in (len(transactions), expanded), "incomplete-monarch-reference")
    return {"start": start, "end": end, "accounts": accounts,
            "transactions": transactions, "total": len(transactions)}
