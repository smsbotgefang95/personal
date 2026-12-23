"""Collect one existing Plaid Item. Commit the returned snapshot and cursor together."""
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation


MUTATION = "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION"
PAGE_SIZE = 500
MAX_PAGES = 200


class SourceError(Exception):
    """A fixed reason, never raw payloads or Plaid error text."""


def _require(valid, reason="invalid-response"):
    if not valid:
        raise SourceError(reason)


def _id(row, key):
    _require(isinstance(row, dict))
    value = row.get(key)
    _require(isinstance(value, str) and value.strip())
    return value


def _array(data, key):
    _require(isinstance(data, dict))
    values = data.get(key)
    _require(isinstance(values, list) and all(isinstance(r, dict) for r in values))
    return values


def _ids(rows, key):
    keys = {_id(row, key) for row in rows}
    _require(len(keys) == len(rows), "duplicate-id")
    return keys


def _number(value):
    try:
        _require(Decimal(str(value)).is_finite())
    except (InvalidOperation, ValueError):
        raise SourceError("invalid-amount") from None


def _item(data, expected=None):
    _require(isinstance(data, dict))
    item = data.get("item")
    _require(isinstance(item, dict))
    _id(item, "item_id")
    _id(item, "institution_id")
    if expected is not None:
        _require(all(item[k] == expected[k] for k in ("item_id", "institution_id")), "item-changed")
    error = item.get("error")
    if error is not None:
        if isinstance(error, dict) and error.get("error_code") == "ITEM_LOGIN_REQUIRED":
            raise SourceError("ITEM_LOGIN_REQUIRED")
        raise SourceError("active-item-error")
    # In particular, never copy webhook URLs into the local dataset.
    return {k: item[k] for k in ("item_id", "institution_id", "institution_name", "products",
                                "billed_products", "consent_expiration_time", "error") if k in item}


def _transaction(row, accounts):
    _require(_id(row, "account_id") in accounts, "unknown-account")
    _number(row.get("amount"))
    try:
        return date.fromisoformat(_id(row, "date"))
    except ValueError:
        raise SourceError("invalid-date") from None


def _bank_pages(call, previous, accounts):
    # A fresh copy per attempt keeps mutation retries and failed pages atomic.
    ledger = dict(previous["transactions"]) if previous else {}
    cursor = _id(previous, "cursor") if previous else None
    seen = {cursor}
    for _ in range(MAX_PAGES):
        body = {"count": PAGE_SIZE}
        if cursor:
            body["cursor"] = cursor
        page = call("/transactions/sync", body)
        _require(isinstance(page, dict))
        _require(page.get("transactions_update_status") == "HISTORICAL_UPDATE_COMPLETE",
                 "history-not-ready")
        # Only accounts with activity need appear on each sync page.
        _require(_ids(_array(page, "accounts"), "account_id") <= accounts, "unknown-account")
        for action in ("added", "modified", "removed"):
            for row in _array(page, action):
                key = _id(row, "transaction_id")
                old = ledger.get(key)
                if action == "removed":
                    _require(old is None or row.get("account_id", old["account_id"]) == old["account_id"],
                             "transaction-account-changed")
                    ledger.pop(key, None)
                    continue
                _transaction(row, accounts)
                _require(isinstance(row.get("pending"), bool))
                _require(old is None or old["account_id"] == row["account_id"],
                         "transaction-account-changed")
                ledger[key] = row
        cursor = _id(page, "next_cursor")
        if page.get("has_more") is False:
            return {"transactions": ledger, "cursor": cursor}
        _require(page.get("has_more") is True and cursor not in seen, "invalid-pagination")
        seen.add(cursor)
    raise SourceError("excessive-pages")


def _bank(call, previous, accounts):
    try:
        return _bank_pages(call, previous, accounts)
    except Exception as exc:
        # Plaid invalidates *all* pages of the update on a mutation.
        if getattr(exc, "code", None) != MUTATION and exc.args != (MUTATION,):
            raise
    return _bank_pages(call, previous, accounts)


def _investments(call, previous, accounts, item, holdings, today):
    start = today - timedelta(days=44)
    earlier = {key: row for key, row in (previous or {}).get("transactions", {}).items()
               if row["date"] < start.isoformat()}
    positions = _array(holdings, "holdings")
    securities = _array(holdings, "securities")
    _ids(securities, "security_id")
    by_security = {s["security_id"]: s for s in securities}
    for position in positions:
        _require(_id(position, "account_id") in accounts and
                 _id(position, "security_id") in by_security, "invalid-holding")
    rows = {}
    total = None
    for _ in range(MAX_PAGES):
        page = call("/investments/transactions/get", {
            "start_date": start.isoformat(), "end_date": today.isoformat(),
            "options": {"count": PAGE_SIZE, "offset": len(rows)},
        })
        _item(page, item)
        _require(_ids(_array(page, "accounts"), "account_id") <= accounts, "unknown-account")
        count = page.get("total_investment_transactions")
        _require(type(count) is int and count >= 0 and (total is None or count == total),
                 "inconsistent-total")
        total = count
        for security in _array(page, "securities"):
            by_security.setdefault(_id(security, "security_id"), security)
        batch = _array(page, "investment_transactions")
        for row in batch:
            key = _id(row, "investment_transaction_id")
            _require(key not in rows, "duplicate-id")
            _require(start <= _transaction(row, accounts) <= today, "outside-investment-window")
            rows[key] = row
        if len(rows) == total:
            return {"transactions": {**earlier, **rows}, "holdings": positions,
                    "securities": list(by_security.values()), "window_start": start.isoformat()}
        _require(batch and len(rows) < total, "invalid-pagination")
    raise SourceError("excessive-pages")


def fetch(call, previous, kind, today):
    """Fetch an entire Item without reading, advancing or altering the Plaid CLI's cursor."""
    _require(kind in ("transactions", "investments"), "unsupported-product")
    metadata = call("/item/get", {})
    item = _item(metadata, previous["item"] if previous else None)
    _require(any(isinstance(item.get(field), list) and kind in item[field]
                 for field in ("products", "billed_products")),
             "product-not-enabled")
    status = metadata.get("status")
    _require(status is None or isinstance(status, dict))
    path = "/accounts/get" if kind == "transactions" else "/investments/holdings/get"
    data = call(path, {})
    _item(data, item)
    accounts = _array(data, "accounts")
    keys = _ids(accounts, "account_id")
    _require(keys, "empty-accounts")
    if previous:
        _require(_ids(previous["accounts"], "account_id") == keys, "accounts-changed")
    for account in accounts:
        balance = account.get("balances")
        _require(isinstance(balance, dict) and "current" in balance, "missing-balance")
        if balance["current"] is not None:
            _number(balance["current"])
    if kind == "transactions":
        result = _bank(call, previous, keys)
    else:
        result = _investments(call, previous, keys, item, data, today)
    return {"accounts": accounts, "item": item, "status": status or {}, **result}
