"""Local Amazon order overlay and Chrome native messaging entry point."""
from collections import defaultdict
from datetime import date, datetime, timezone
import json
from pathlib import Path
import re
import struct
import sys

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import storage
else:
    from . import storage


class Orders(storage.EncryptedStore):
    record_format = "amazon-orders-v1"

    def __init__(self, root=storage.PLAID_ROOT, vault=None):
        super().__init__(root / "Amazon", vault or storage.KeychainVault(root / "vault"))


def validate(row):
    fields = {"id", "items", "date", "mask", "cents"}
    flags = row.get("flags", [])
    allowed = {"cancelled", "gift", "points", "noCard", "multipleCards", "date", "total", "zero", "title"}
    if (not isinstance(flags, list) or not set(flags) <= allowed
            or set(row) != (fields | {"flags"} if flags else fields)
            or not re.fullmatch(r"[0-9]{3}-[0-9]{7}-[0-9]{7}", row["id"])
            or not isinstance(row["items"], list) or len(row["items"]) > 100
            or not all(isinstance(s, str) and s.strip() and len(s) <= 512
                       and s.isprintable() for s in row["items"])
            or (not row["items"]) != ("title" in flags)
            or (row["mask"] is None) != bool({"noCard","multipleCards"}.intersection(flags))
            or (row["mask"] is not None and not re.fullmatch(r"[0-9]{4}", row["mask"]))
            or (row["date"] is None) != ("date" in flags)
            or (row["date"] is not None and date.fromisoformat(row["date"]).isoformat() != row["date"])
            or (row["cents"] is None) != ("total" in flags)
            or (row["cents"] == 0) != ("zero" in flags)
            or (row["cents"] is not None and
                (type(row["cents"]) is not int or not 0 <= row["cents"] < 10**10))
            or (not row["date"] and not row["items"] and row["cents"] is None)):
        raise ValueError


def ingest(rows, store):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 50:
        raise ValueError
    updates = {}
    for row in rows:
        validate(row)
        updates[row["id"]] = row
    with store.locked():
        state = store.load() or {"format": store.record_format, "orders": {}}
        for key, row in updates.items():
            if row.get("flags"):
                # Preserve prior detailed evidence and never match a partial order.
                existing = state["orders"].get(key)
                if existing and not existing.get("flags"):
                    state.setdefault("prior", {})[key] = existing
            state["orders"][key] = row
        state["updated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        store.save(state)
        if store.load() != state:
            raise storage.StorageError("Order verification failed")
    return len(updates)


def annotate(data, store=None):
    try:
        state = (store or Orders()).load()
        if not state:
            return data
        index = defaultdict(list)
        for order in state["orders"].values():
            # Gift cards can leave a positive Grand Total on one identified card.
            # Require the same unique posted debit as a regular order.
            if order.get("flags") and order["flags"] != ["gift"]:
                continue
            index[order["mask"], order["cents"]].append(order)
        masks = {a["id"]: a["mask"] for a in data["accounts"] if a["kind"] == "credit"}
        candidates = defaultdict(list)
        for t in data["transactions"]:
            if not re.search(r"\b(?:amazon|amzn)\b", t["name"], re.I):
                continue
            matches = []
            for order in index.get((masks.get(t["accountId"]), -t["amount"]), ()):
                placed = date.fromisoformat(order["date"])
                when = date.fromisoformat(t.get("authorizedDate") or t["date"])
                if -1 <= (when - placed).days <= 7:
                    matches.append(order)
            for order in matches:
                candidates[order["id"]].append((t, matches))
        count = 0
        for entries in candidates.values():
            t, matches = entries[0]
            if len(entries) == len(matches) == 1 and not t["pending"]:
                t["amazon"] = {k: matches[0][k] for k in ("items", "id")}
                count += 1
        data["amazonSync"] = dict(updated=state["updated"], orders=len(state["orders"]), linked=count)
    except (storage.StorageError, OSError, ValueError, TypeError, KeyError):
        data["issues"].append("Amazon orders unavailable.")
    return data


if __name__ == "__main__":
    try:
        size, = struct.unpack("=I", sys.stdin.buffer.read(4))
        if not 0 < size <= 1024 * 1024:
            raise ValueError
        result = {"saved": ingest(json.loads(sys.stdin.buffer.read(size)), Orders())}
    except Exception:
        result = {"error": True}
    payload = json.dumps(result).encode()
    sys.stdout.buffer.write(struct.pack("=I", len(payload)) + payload)
