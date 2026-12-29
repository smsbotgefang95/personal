"""Read local ledgers and write only the Mac app's separate review record."""
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import hashlib
import json
from pathlib import Path
import re
import resource
import sys
from zoneinfo import ZoneInfo

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import amazon, monarch_history, reviews, storage
else:
    from . import amazon, monarch_history, reviews, storage


EASTERN = ZoneInfo("America/New_York")
INSTITUTIONS = {
    "ins_12": "Fidelity", "ins_115610": "Merrill", "ins_132364": "CIT Bank",
    "ins_127989": "Bank of America", "ins_56": "Chase", "ins_5": "Citi",
    "ins_128026": "Capital One",
}


def _id(provider, account):
    return hashlib.sha256(f"{provider}\0{account}".encode()).hexdigest()[:24]


def _label(value):
    # Some ACH descriptions have long reference or account numbers.
    text = " ".join((value or "").split())
    return re.sub(r"\d{7,}", "••••", text)[:160]


def _usd(row, field, sign=1, currency=None):
    if (row.get("iso_currency_code") or currency) != "USD" or row.get("unofficial_currency_code"):
        return None
    try:
        amount = Decimal(str(row.get(field)))
        if amount.is_finite() and abs(amount) < 10**13:
            return sign * int((amount * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    except InvalidOperation:
        pass
    return None


def _time(value):
    try:
        stamp = datetime.fromisoformat(value)
        if stamp.tzinfo:
            return stamp.astimezone(EASTERN)
    except (TypeError, ValueError, OverflowError):
        pass
    return None


def _business(source, account):
    # Use explicit account labels only. Never infer tax treatment from activity.
    labels = [account.get(k) or "" for k in ("name", "official_name")]
    if source == "ins_115610" and any(name.strip().casefold() == "bia-edge" for name in labels):
        return True
    return bool(re.search(r"\b(?:business|llc|corporation|corp)\b", " ".join(labels), re.IGNORECASE))


def _bank(source, data, attempt, now):
    investing = "holdings" in data
    product = "investments" if investing else "transactions"
    status = data["status"].get(product) or {}
    last = _time(status.get("last_successful_update"))
    failed = _time(status.get("last_failed_update"))
    warning = ""
    if attempt.get("error"):
        warning = "Latest import failed"
    elif failed and (not last or failed > last):
        warning = "Bank update delayed"
    elif not last:
        warning = "Update time unavailable"
    elif now.timestamp() - last.timestamp() > 48 * 3600:
        warning = "Over two days old"

    institution = INSTITUTIONS.get(source, "Bank")
    accounts, transactions, currency, issues = {}, [], {}, []
    active = {row["account_id"] for row in data["transactions"].values()}
    active.update(row["account_id"] for row in data.get("holdings", []))
    for account in data["accounts"]:
        key = account["account_id"]
        balance = account["balances"]
        currency[key] = None if balance.get("unofficial_currency_code") else balance.get("iso_currency_code")
        kind = {"credit": "credit", "loan": "credit", "investment": "investment"}.get(account["type"], "cash")
        current = _usd(balance, "current", -1 if kind == "credit" else 1)
        business = _business(source, account)
        # Only an investment feed can confirm both holdings and activity.
        inactive = (investing and kind == "investment" and not business and not warning
                    and current == 0 and key not in active)
        accounts[key] = {
            "id": _id(source, key), "institution": institution,
            "name": _label(account.get("name") or account.get("official_name")) or "Account",
            "mask": (account.get("mask") or "")[-4:], "kind": kind, "business": business,
            "inactive": inactive,
            "balance": current, "calculated": False,
            "updatedAt": last.isoformat(timespec="seconds") if last else None,
            "warning": warning or ("USD balance unavailable" if current is None else ""),
        }

    for receipt, row in data["transactions"].items():
        key = row["account_id"]
        # Plaid reports debits as positive, including purchases of securities.
        amount = _usd(row, "amount", -1, currency[key])
        if amount is None:
            if not issues:
                issues.append(f"{institution} has activity without a USD amount.")
            continue
        if investing:
            detail = _label(row.get("subtype") or row.get("type") or "Investment").replace("_", " ").capitalize()
        else:
            category = row.get("personal_finance_category") or {}
            detail = _label(category.get("primary")).replace("_", " ").capitalize()
        name = _label(row.get("merchant_name") or row.get("name")) or detail or "Transaction"
        transactions.append({
            "id": _id(accounts[key]["id"], receipt),
            "accountId": accounts[key]["id"], "name": name,
            "date": date.fromisoformat(row["date"]).isoformat(),
            "authorizedDate": date.fromisoformat(row["authorized_date"]).isoformat()
            if row.get("authorized_date") else None,
            "amount": amount, "pending": bool(row.get("pending")), "detail": detail,
        })
    return list(accounts.values()), transactions, issues


def _wallet(state, now):
    updated = datetime.fromtimestamp(state["source_ns"] // 1_000_000_000, EASTERN)
    warning = ""
    if state.get("issue"):
        warning = "Wallet update delayed"
    elif now.timestamp() - updated.timestamp() > 86400:
        warning = "Over one day old"
    accounts, transactions = {}, []
    for name in ("Apple Card", "Apple Cash"):
        accounts[name] = {
            "id": _id("wallet", name), "institution": "Apple Wallet", "name": name, "mask": "",
            "kind": "credit" if name == "Apple Card" else "cash", "business": False, "inactive": False,
            "balance": state["balances"][name], "calculated": True,
            "updatedAt": updated.isoformat(timespec="seconds"), "warning": warning,
        }
    for receipt, row in state["rows"].items():
        name = row["account"]
        amount = row["value"]
        # The export stores only dates, movement, account and booking status.
        label = "Credit" if amount > 0 else "Debit" if amount < 0 else "Transaction"
        transactions.append({
            "id": _id(accounts[name]["id"], receipt),
            "accountId": accounts[name]["id"], "date": date.fromisoformat(row["day"]).isoformat(),
            "authorizedDate": None, "name": f"{name} {label.lower()}", "amount": amount,
            "pending": not row["booked"], "detail": "Merchant unavailable",
        })
    return list(accounts.values()), transactions, []


def _ledgers(now=None):
    now = now.astimezone(EASTERN) if now else datetime.now(EASTERN)
    accounts, transactions, issues = [], [], []

    def include(result):
        accounts.extend(result[0])
        transactions.extend(result[1])
        issues.extend(result[2])

    # Each writer atomically replaces its file. A reader should never create a
    # storage directory, lock file or new Keychain entry for a missing ledger.
    try:
        state = storage.PlaidStore().load()
        sources = state["sources"]
        providers = dict.fromkeys([*state.get("ids", {}), *sources])
        if not providers:
            issues.append("Bank data is unavailable.")
        for source in providers:
            try:
                attempt = state.get("attempts", {}).get(source) or {}
                include(_bank(source, sources[source], attempt, now))
            except (KeyError, TypeError, ValueError, AttributeError):
                issues.append(f"{INSTITUTIONS.get(source, 'One bank')} data is unavailable.")
    except (storage.StorageError, OSError, KeyError, TypeError, ValueError, AttributeError):
        issues.append("Bank data is unavailable.")
    try:
        include(_wallet(storage.WalletStore().load(), now))
    except (storage.StorageError, OSError, KeyError, TypeError, ValueError, AttributeError, OverflowError):
        issues.append("Apple Wallet data is unavailable.")
    transactions.sort(key=lambda t: t["date"], reverse=True)
    return monarch_history.include(amazon.annotate({"asOf": now.isoformat(timespec="seconds"), "today": now.date().isoformat(),
            "accounts": accounts, "transactions": transactions, "issues": issues}))


def snapshot(now=None):
    return reviews.display(_ledgers(now))


def _unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate field")
    return obj


def serve(argv, stream):
    if not argv:
        return snapshot()
    if argv != ["save-review"]:
        return {"error": "invalid"}
    data = stream.read(65537)
    if len(data) > 65536:
        return {"error": "invalid"}
    try:
        request = json.loads(data.decode("utf-8"), object_pairs_hook=_unique_fields)
    except (ValueError, RecursionError):
        return {"error": "invalid"}
    try:
        return reviews.save(request, _ledgers)
    except storage.Busy:
        return {"error": "busy"}
    except (storage.StorageError, OSError):
        return {"error": "unavailable"}


if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    output = serve(sys.argv[1:], sys.stdin.buffer)
    sys.stdout.buffer.write(json.dumps(output, allow_nan=False, separators=(",", ":")).encode())
