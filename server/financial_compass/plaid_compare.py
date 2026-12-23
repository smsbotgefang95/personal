"""Per-account, read-only matching of Plaid rows and Monarch parent transactions."""
from collections import Counter, defaultdict
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo

EASTERN = ZoneInfo("America/New_York")
WINDOW = 30
OVERLAP = 7


def _cents(value):
    try:
        amount = Decimal(str(value))
    except InvalidOperation:
        raise ValueError("invalid-dollar-value") from None
    if not amount.is_finite() or abs(amount) >= 10**15 or amount != amount.quantize(Decimal("0.01")):
        raise ValueError("invalid-dollar-value")
    return int(amount * 100)


def _usd(obj):
    return obj.get("iso_currency_code") in (None, "USD") and not obj.get("unofficial_currency_code")


def _age(value, today):
    if not value:
        return None
    try:
        stamp = datetime.fromisoformat(value)
        if stamp.tzinfo is None:
            return None
        return (today - stamp.astimezone(EASTERN).date()).days
    except (ValueError, TypeError):
        return None


@dataclass(frozen=True)
class _Row:
    day: date
    authorized: date | None
    amount: int
    labels: frozenset
    merchant: str
    descriptor: str
    card_payment: bool


def _normalize(text):
    return "".join(c for c in (text or "").casefold() if c.isalnum())


def _ach(text):
    # Retain both the originator and the operation. The trace fields that
    # follow may be hidden, reordered or replaced by the ACH entry class.
    match = re.match(r"^(.{3,60}?)\s+DES:\s*(PAYROLL|PAYMENT)\s+"
                     r"(?:(?:CO\s+)?ID:|PPD\b|WEB\b|CCD\b)", text.strip(), re.I)
    if match and len(_normalize(match[1])) >= 6:
        return _normalize(match[1]) + ":" + match[2].lower()
    return ""


def _labels(row, fields):
    # Keep text transient. Account reports contain no merchants or record IDs.
    labels = set()
    for k in fields:
        raw = (row.get(k) or "").casefold()
        labels.add(_normalize(raw))
        # The same ACH entry can have differently redacted trace numbers.
        # Require the same long, multiword bank description before the number.
        if k in ("name", "cleansed_description", "original_description"):
            prefix = re.split(r"[0-9*#]", raw, maxsplit=1)[0]
            words = re.findall(r"[a-z]+", prefix)
            if (" des:" in prefix or " mobile " in prefix) and len(words) >= 2 and len("".join(words)) >= 12:
                labels.add("".join(words))
    return frozenset(labels - {""})


def _rows(data, plaid, start, today, account_id):
    buckets = {False: Counter(), True: Counter()}
    seen = set()
    for row in data:
        if account_id and row.get("account_id", account_id) != account_id:
            raise ValueError("wrong-account")
        key = (row.get("transaction_id") or row.get("investment_transaction_id")
               if plaid else row.get("id"))
        if not key or key in seen:
            raise ValueError("missing-or-duplicate-id")
        seen.add(key)
        try:
            day = date.fromisoformat(row["date"])
            auth = row.get("authorized_date") if plaid else None
            auth = date.fromisoformat(auth) if auth else None
        except (ValueError, TypeError, KeyError):
            raise ValueError("invalid-transaction-date") from None
        if day < start - timedelta(days=OVERLAP) or day > today:
            continue
        if not _usd(row):
            raise ValueError("unsupported-currency")
        pending = row.get("pending", False if plaid and "investment_transaction_id" in row else None)
        if type(pending) is not bool:
            raise ValueError("missing-pending-status")
        names = ("merchant_name", "name", "original_description") if plaid else (
            "merchant", "cleansed_description")
        signed = _cents(row.get("amount")) * (-1 if plaid else 1)
        text = row.get("name" if plaid else "cleansed_description") or ""
        merchant = _normalize(row.get("merchant_name" if plaid else "merchant"))
        if plaid:
            card_payment = (not merchant and bool(re.match(r"^\s*AUTOPAY\b", text, re.I))
                            and (row.get("personal_finance_category") or {}).get("detailed")
                            == "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT")
        else:
            card_payment = _normalize(text) == "creditcardpayment"
        buckets[pending][_Row(day, auth, signed, _labels(row, names), merchant,
                              _ach(text), card_payment)] += 1
    return buckets[False], buckets[True]


def _evidence(a, b):
    if not a.labels or not b.labels:
        return None
    return bool(a.labels & b.labels) or any(
        min(len(x), len(y)) >= 5 and (x in y or y in x)
        for x in a.labels for y in b.labels)


def _single_amounts(posted, pending):
    counts = Counter()
    for group in (posted, pending):
        for row, n in group.items():
            counts[row.amount] += n
    return {amount for amount, n in counts.items() if amount and n == 1}


def _same_merchant(a, b):
    # A substring or a generic bank label is insufficient for an inferred match.
    return (len(a.merchant) >= 5 and a.merchant == b.merchant
            and a.merchant not in {"payment", "deposit", "transfer", "refund", "unknown",
                                   "purchase", "creditcardpayment", "other", "autopay"})


def _posted_reason(a, b, kind, start):
    if min(a.day, b.day) < start:
        return None
    if a.day == b.day:
        if (kind == "depository" and a.descriptor and a.descriptor == b.descriptor
                and a.descriptor.endswith(":payroll" if a.amount > 0 else ":payment")):
            return "ach_matches"
        if kind == "credit" and a.amount > 0 and a.card_payment and b.card_payment:
            return "card_payment_matches"
    # Only infer a purchase date when the posting has no authorization date.
    if (kind == "credit" and a.amount < 0 and a.authorized is None
            and 1 <= (a.day - b.day).days <= 2 and _same_merchant(a, b)):
        return "posting_date_matches"
    return None


def _match(plaid, monarch, start, residuals=None, *, singletons=frozenset(), kind=None):
    # Only equivalent rows can share a counter. Consume each occurrence once.
    # A competing authorization/posting date or merchant leaves a review item.
    left, right = plaid.copy(), monarch.copy()
    by_amount = defaultdict(list)
    for b in right:
        by_amount[b.amount].append(b)
    edges = []
    result = Counter()
    for a in left:
        for b in by_amount[a.amount]:
            if max(a.day, b.day) < start:
                continue
            exact = b.day in (a.day, a.authorized)
            if not exact and abs((a.day - b.day).days) > OVERLAP:
                continue
            evidence = _evidence(a, b)
            if a.amount in singletons and not (exact and evidence):
                reason = _posted_reason(a, b, kind, start)
                if reason:
                    # Both occurrences are unique across posted, pending and
                    # overlap rows, so no other edge can use either one.
                    left[a] -= 1
                    right[b] -= 1
                    result[reason] += 1
                    result["matched"] += 1
                    continue
            if exact:
                edges.append((a, b, 0 if evidence else 1 if evidence is None else 3))
            elif evidence:
                edges.append((a, b, 2))

    for rank in (0, 1, 2):
        while True:
            available = [(a, b, r) for a, b, r in edges if left[a] and right[b] and r <= rank]
            ac = Counter(a for a, _, _ in available)
            bc = Counter(b for _, b, _ in available)
            unique = [(a, b) for a, b, r in available if ac[a] == bc[b] == 1 and r == rank]
            if not unique:
                break
            for a, b in unique:
                n = min(left[a], right[b])
                left[a] -= n
                right[b] -= n
                if rank == 2:
                    result["date_candidates"] += n
                    continue
                result["matched"] += n
                result["authorized_matches"] += n * (b.day != a.day)
                result["edge_plaid"] += n * (a.day < start)
                result["edge_monarch"] += n * (b.day < start)
                result["without_label"] += n * (rank == 1)
    result["ambiguous"] = sum(left[a] for a in {
        a for a, b, r in edges if r != 3 and left[a] and right[b]})
    result["merchant_conflicts"] = sum(left[a] for a in {
        a for a, b, r in edges if r == 3 and left[a] and right[b]})
    if residuals is not None:
        residuals.extend((+left, +right))
    return result


def _posting_delay(p, m, pp, mp, start, delta, singletons):
    # Diagnose a single pending-to-posted transition, without consuming any
    # posted row or adjusting a balance. Retain all native counters.
    if not delta:
        return False
    # Unpaired rows from the preceding week are outside the reporting period.
    left = [row for row in p + pp if row.day >= start]
    right = [row for row in m + mp if row.day >= start]
    if len(left) != 1 or len(right) != 1:
        return False
    a, b = left[0], right[0]
    return (a.amount == b.amount and a.amount in singletons
            and b.day in (a.day, a.authorized) and _same_merchant(a, b)
            and ((a in pp and b in m and delta == -a.amount)
                 or (a in p and b in mp and delta == a.amount)))


def compare(account, rows, reference, transactions, today):
    """Count each side on its own dates. The previous week supplies counterparts only."""
    start = today - timedelta(days=WINDOW - 1)
    plaid, pending_p = _rows(rows, True, start, today, account.get("account_id"))
    monarch, pending_m = _rows(transactions, False, start, today, reference.get("id"))
    residuals = []
    singletons = _single_amounts(plaid, pending_p) & _single_amounts(monarch, pending_m)
    matches = _match(plaid, monarch, start, residuals, singletons=singletons, kind=account["type"])
    pending = _match(pending_p, pending_m, start, residuals)
    p, m, pp, mp = residuals
    age = _age(reference.get("last_synced_at"), today)
    balances = account.get("balances") or {}
    delta = None
    if (_usd(balances) and _usd(reference)
            and balances.get("current") is not None and reference.get("balance") is not None):
        sign = -1 if account["type"] in ("credit", "loan") else 1
        delta = sign * _cents(balances["current"]) - _cents(reference["balance"])

    def count(items):
        return sum(n for r, n in items.items() if r.day >= start)

    def total(items):
        return sum(r.amount * n for r, n in items.items() if r.day >= start)

    plaid_only = count(plaid) - matches["matched"] + matches["edge_plaid"]
    monarch_only = count(monarch) - matches["matched"] + matches["edge_monarch"]
    return {
        "balance_delta_cents": delta,
        "balance_unavailable": delta is None,
        "posted_plaid": count(plaid), "posted_monarch": count(monarch),
        "posted_plaid_cents": total(plaid), "posted_monarch_cents": total(monarch),
        "matched": matches["matched"],
        "authorized_matches": matches["authorized_matches"],
        "ach_matches": matches["ach_matches"],
        "card_payment_matches": matches["card_payment_matches"],
        "posting_date_matches": matches["posting_date_matches"],
        "edge_plaid": matches["edge_plaid"], "edge_monarch": matches["edge_monarch"],
        "plaid_only": plaid_only, "monarch_only": monarch_only,
        "posting_delay": (plaid_only + monarch_only == 1 and not pending["date_candidates"]
                          and _posting_delay(p, m, pp, mp, start, delta, singletons)),
        "pending_plaid": count(pending_p), "pending_monarch": count(pending_m),
        "pending_matched": pending["matched"],
        "plaid_pending_monarch_posted": _match(pp, m, start)["matched"],
        "monarch_pending_plaid_posted": _match(p, mp, start)["matched"],
        "date_candidates": matches["date_candidates"],
        "ambiguous": matches["ambiguous"],
        "merchant_conflicts": matches["merchant_conflicts"],
        "without_label": matches["without_label"],
        "monarch_age_days": age, "monarch_stale": age is None or age not in (0, 1),
        "closed_at_provider": bool(reference.get("closed_at_provider")),
        "needs_reconnect": bool(reference.get("needs_reconnect")),
        "sync_disabled": bool(reference.get("sync_disabled")),
    }
