"""Local transaction annotations. Provider ledgers and the comparison stay read-only."""
from datetime import datetime, timezone
import hashlib
import json

from . import storage


class ReviewStore(storage.EncryptedStore):
    record_format = "transaction-reviews-v1"

    def __init__(self, root=storage.PLAID_ROOT, vault=None):
        super().__init__(root / "Reviews", vault or storage.KeychainVault(root / "vault"))


def _fields(value, *names):
    return isinstance(value, dict) and value.keys() == set(names)


def _text(value, limit):
    return (isinstance(value, str) and len(value) <= limit and "\0" not in value
            and not any(0xD800 <= ord(char) <= 0xDFFF for char in value))


def _choices(catalog):
    """Retain disabled categories in the source catalog without accepting them on edits."""
    if not _fields(catalog, "categories", "tags") or not catalog["categories"]:
        raise storage.StorageError("Invalid review catalog")
    categories, tags = set(), set()
    for key, ids in (("categories", categories), ("tags", tags)):
        items = catalog[key]
        if not isinstance(items, list):
            raise storage.StorageError("Invalid review catalog")
        for item in items:
            fields = ("id", "name", "group", "disabled") if key == "categories" else ("id", "name")
            if (not _fields(item, *fields)
                    or not all(_text(item[k], 256) and item[k].strip() for k in fields if k != "disabled")
                    or ("disabled" in item and type(item["disabled"]) is not bool)
                    or item["id"] in ids):
                raise storage.StorageError("Invalid review catalog item")
            ids.add(item["id"])
    return {c["id"] for c in catalog["categories"] if not c["disabled"]}, tags


def seed_catalog(catalog, *, store=None):
    """One-time private installation. Never reinitialize the provider's Keychain key."""
    _choices(catalog)
    store = store or ReviewStore()
    with store.locked():
        if store.load() is not None:
            raise storage.StorageError("Review catalog already exists")
        state = {"format": store.record_format, "catalog": catalog, "entries": {}}
        store.save(state)
        if store.load() != state:
            raise storage.StorageError("Review catalog readback failed")


def _valid(review, amount, choices):
    categories, tags = choices
    if (not _fields(review, "categoryId", "tagIds", "note", "reviewed", "tax", "splits")
            or not isinstance(review["categoryId"], str)
            or (review["categoryId"] and review["categoryId"] not in categories)
            or not _text(review["note"], 2000)
            or type(review["reviewed"]) is not bool or type(review["tax"]) is not bool
            or not isinstance(review["tagIds"], list)
            or not all(isinstance(tag, str) and tag in tags for tag in review["tagIds"])
            or len(set(review["tagIds"])) != len(review["tagIds"])):
        return False
    parts = review["splits"]
    if not isinstance(parts, list):
        return False
    if not parts:
        return True
    if review["categoryId"] or not 2 <= len(parts) <= 20:
        return False
    for part in parts:
        if (not (_fields(part, "categoryId", "amount") or _fields(part, "categoryId", "amount", "note"))
                or not _text(part.get("note", ""), 500)
                or not isinstance(part["categoryId"], str) or part["categoryId"] not in categories
                or type(part["amount"]) is not int or part["amount"] * amount <= 0):
            return False
    return sum(part["amount"] for part in parts) == amount


def _load(store):
    state = store.load()
    if (not _fields(state, "format", "catalog", "entries")
            or not isinstance(state["entries"], dict)):
        raise storage.StorageError("Unavailable reviews")
    choices = _choices(state["catalog"])
    # Fail closed on a damaged record, even if the affected transaction is no
    # longer in the latest bank snapshot. Never initialize over an existing file.
    for history in state["entries"].values():
        if not isinstance(history, list) or not history:
            raise storage.StorageError("Invalid review history")
        for item in history:
            if (not _fields(item, "amount", "at", "review")
                    or type(item["amount"]) is not int or not isinstance(item["at"], str)
                    or not _valid(item["review"], item["amount"], choices)):
                raise storage.StorageError("Invalid review")
    return state, choices


def _revision(row, history):
    # Include the version number so an edit followed by an undo is still new.
    data = json.dumps([row, len(history), history[-1] if history else None],
                      sort_keys=True, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(data.encode()).hexdigest()


def _display(snapshot, state):
    snapshot["reviewsAvailable"] = state is not None
    snapshot["catalog"] = state["catalog"] if state else {"categories": [], "tags": []}
    for row in snapshot["transactions"]:
        history = state["entries"].get(row["id"], []) if state else []
        row["revision"] = _revision(row, history)
        saved = history[-1] if history else None
        row["review"] = saved["review"] if saved else row.get("initialReview")
        row["reviewChanged"] = bool(saved and saved["amount"] != row["amount"])
        if row["reviewChanged"]:
            # A corrected posting cannot inherit approval or an allocation that
            # no longer balances. Keep the original parts in the editor only.
            row["previousSplits"] = saved["review"]["splits"]
            row["review"] = dict(saved["review"], reviewed=False, splits=[])
    return snapshot


def display(snapshot):
    try:
        state, _ = _load(ReviewStore())
    except (storage.StorageError, OSError):
        state = None
        snapshot["issues"].append("Transaction reviews are unavailable. Editing is paused.")
    return _display(snapshot, state)


def save(request, read_ledgers):
    """Reread the current posting and annotations under the review writer lock."""
    if (not _fields(request, "id", "revision", "review")
            or not isinstance(request["id"], str) or not isinstance(request["revision"], str)):
        return {"error": "invalid"}
    store = ReviewStore()
    with store.locked():
        state, choices = _load(store)
        snapshot = read_ledgers()
        target = [row for row in snapshot["transactions"] if row["id"] == request["id"]]
        if len(target) != 1 or target[0]["pending"]:
            return {"error": "stale"}
        row = target[0]
        history = state["entries"].get(row["id"], [])
        if _revision(row, history) != request["revision"]:
            return {"error": "stale"}
        if not _valid(request["review"], row["amount"], choices):
            return {"error": "invalid"}
        item = {"at": datetime.now(timezone.utc).isoformat(),
                "amount": row["amount"], "review": request["review"]}
        state["entries"][row["id"]] = [*history, item]
        store.save(state)
        if store.load() != state:
            raise storage.StorageError("Review readback failed")
        return _display(snapshot, state)
