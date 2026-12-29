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


def _unique_links(transactions, choices):
    """Resolve only complete, forced assignments within each overlapping date group."""
    by_order = defaultdict(set)
    for i, ids in choices.items():
        for key in ids:
            by_order[key].add(i)
    unseen = set(choices)
    while unseen:
        stack = [unseen.pop()]
        group, orders = {}, set()
        while stack:
            i = stack.pop()
            group[i] = choices[i].copy()
            for key in choices[i] - orders:
                orders.add(key)
                neighbors = by_order[key] & unseen
                unseen.difference_update(neighbors)
                stack.extend(neighbors)
        if len(group) != len(orders) or any(transactions[i]["pending"] for i in group):
            continue
        if len(group) > 1 and (len({transactions[i]["accountId"] for i in group}) != 1
                               or any(not transactions[i].get("authorizedDate") for i in group)):
            continue
        # A unique complete assignment must have a forced charge. Without one,
        # following alternative edges would yield a cycle or no solution.
        forced = []
        while group:
            i = next((i for i, ids in group.items() if len(ids) == 1), None)
            if i is None:
                break
            key = group.pop(i).pop()
            forced.append((i, key))
            for other in by_order[key]:
                if other in group:
                    group[other].discard(key)
        if not group:
            yield from forced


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
        candidates = {}
        for i, t in enumerate(data["transactions"]):
            if not re.search(r"\b(?:amazon|amzn)\b", t["name"], re.I):
                continue
            matches = []
            for order in index.get((masks.get(t["accountId"]), -t["amount"]), ()):
                placed = date.fromisoformat(order["date"])
                when = date.fromisoformat(t.get("authorizedDate") or t["date"])
                if -1 <= (when - placed).days <= 7:
                    matches.append(order)
            if matches:
                candidates[i] = {order["id"] for order in matches}
        count = 0
        for i, key in _unique_links(data["transactions"], candidates):
            order = state["orders"][key]
            data["transactions"][i]["amazon"] = {k: order[k] for k in ("items", "id")}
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
