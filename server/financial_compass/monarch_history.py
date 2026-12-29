"""Append-only, encrypted, explicitly paired pre-feed purchases. No balance writes."""
from datetime import date, datetime, timezone
from decimal import Decimal
import hashlib
import re

from . import amazon, reviews, storage


class History(storage.EncryptedStore):
    record_format = "monarch-amazon-history-v1"

    def __init__(self, root=storage.PLAID_ROOT, vault=None):
        super().__init__(root / "MonarchHistory", vault or storage.KeychainVault(root / "vault"))


def cents(row):
    value = Decimal(str(row["amount"])) * 100
    if not value.is_finite() or value != int(value) or value >= 0:
        raise ValueError("Expected exact negative cents")
    return int(value)


def initial_review(source):
    parts = source.get("splits") or []
    return dict(categoryId="" if parts else source["category_id"],
                tagIds=source.get("tag_ids") or [], reviewed=source["reviewed"],
                note=source.get("notes") or "", tax=False,
                splits=[dict(categoryId=p["category_id"], amount=cents(p),
                             note=p.get("notes") or "") for p in parts])


def identity(source):
    return hashlib.sha256(f"monarch:{source['account_id']}:{source['id']}".encode()).hexdigest()[:24]


def verify(batch, account, bank, orders, catalog, entries):
    choices = reviews._choices(catalog)
    names = {c["id"]: c["name"] for c in catalog["categories"]}
    tags = {t["id"]: t["name"] for t in catalog["tags"]}
    dates = [t["date"] for t in bank if t["accountId"] == account["id"]]
    linked = {t["amazon"]["id"] for t in bank if t.get("amazon")}
    used = {t["id"] for t in bank} | set(entries)
    postings = set()
    remote = set()
    for item in batch:
        s, key = item["source"], item["order"]
        order = orders[key]
        remote.add(s["account_id"])
        fingerprint = (s["date"], cents(s), s["cleansed_description"])
        lag = (date.fromisoformat(s["date"]) - date.fromisoformat(order["date"])).days
        refs = re.findall(r"orderID=([0-9-]+)", s.get("notes") or "")
        if (s["pending"] is not False or s["merchant"] != "Amazon"
                or s["account"].split()[-1] != account["mask"] or order["mask"] != account["mask"]
                or account["kind"] != "credit" or not dates or s["date"] >= min(dates)
                or not -1 <= lag <= 7 or cents(s) != -order["cents"]
                or order.get("flags", []) not in ([], ["gift"]) or order["id"] != key
                or key in linked or identity(s) in used or fingerprint in postings
                or (refs and set(refs) != {key}) or not s.get("notes")
                or s["is_split"] != bool(s.get("splits"))
                or not reviews._valid(initial_review(s), cents(s), choices)):
            raise ValueError("Duplicate, overlap or unverified purchase")
        for row in [s, *(s.get("splits") or [])]:
            if (names.get(row["category_id"]) != row["category"] or
                    sorted(tags[t] for t in row.get("tag_ids") or []) != sorted(row.get("tags") or [])):
                raise ValueError("Catalog mismatch")
        used.add(identity(s))
        linked.add(key)
        postings.add(fingerprint)
    if len(remote) != 1:
        raise ValueError("Expected a single source account")


def import_batch(batch, account_id, read_bank, *, commit=False):
    """Only accept a reviewed list of pairs. Refuse to replace a previous import."""
    store, review_store, order_store = History(), reviews.ReviewStore(), amazon.Orders()
    with store.locked(), review_store.locked(), storage.PlaidStore().locked(), order_store.locked():
        prior = store.load()
        if prior is not None:
            if prior["batch"] == batch and prior["account"] == account_id:
                return prior
            raise ValueError("Existing import differs")
        data = read_bank()
        if data["issues"]:
            raise ValueError("Incomplete bank snapshot")
        account, = [a for a in data["accounts"] if a["id"] == account_id]
        state, _ = reviews._load(review_store)
        verify(batch, account, data["transactions"], order_store.load()["orders"],
               state["catalog"], state["entries"])
        result = dict(format=store.record_format, account=account_id, batch=batch,
                      imported=datetime.now(timezone.utc).isoformat())
        if commit:
            store.save(result)
            if store.load() != result:
                raise storage.StorageError("History readback failed")
        return result


def merge(data, state, orders):
    account = state["account"]
    if not any(a["id"] == account for a in data["accounts"]):
        data["issues"].append("Historical card unavailable.")
        return data
    bank = data["transactions"]
    dates = [t["date"] for t in bank if t["accountId"] == account]
    linked = {t["amazon"]["id"] for t in bank if t.get("amazon")}
    seen = {t["id"] for t in bank}
    additions = []
    for item in state["batch"]:
        s, key = item["source"], item["order"]
        # A later bank backfill takes precedence. Keep the archive for reconciliation.
        if not dates or s["date"] >= min(dates) or key in linked or identity(s) in seen:
            data["issues"].append("Overlapping history withheld for review.")
            continue
        row = dict(id=identity(s), accountId=account, date=s["date"], authorizedDate=None,
                   name=s["merchant"], amount=cents(s), pending=False, detail="Monarch history",
                   initialReview=initial_review(s), sourceCategory=s["category"],
                   sourceParts=[dict(category=p["category"], tags=p.get("tags") or [],
                                     note=p.get("notes") or "", amount=cents(p), reviewed=p["reviewed"])
                                for p in s.get("splits") or []])
        order = orders.get(key)
        if order and order["cents"] == -row["amount"] and order.get("flags", []) in ([], ["gift"]) and order["mask"] == s["account"].split()[-1]:
            row["amazon"] = dict(id=key, items=order["items"])
        seen.add(row["id"])
        linked.add(key)
        additions.append(row)
    bank.extend(additions)
    bank.sort(key=lambda t:t["date"], reverse=True)
    if "amazonSync" in data:
        data["amazonSync"]["linked"] += sum("amazon" in r for r in additions)
    return data


def include(data):
    try:
        state = History().load()
        if state:
            orders = amazon.Orders().load()["orders"] if "amazonSync" in data else {}
            return merge(data, state, orders)
    except (storage.StorageError, OSError, KeyError, TypeError, ValueError):
        data["issues"].append("Monarch history unavailable.")
    return data
