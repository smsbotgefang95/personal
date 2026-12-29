"""Read-only Monarch backfill for the already paired Amazon history account."""
from collections import Counter, defaultdict
from contextlib import ExitStack
from datetime import date, timedelta
import json
from pathlib import Path
import re
import resource
import sys
import unicodedata

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import amazon, monarch_history as history, monarch_local as local
    from financial_compass import monarch_reference as ref, monarch_mcp as mcp, reviews, storage, viewer
else:
    from . import amazon, monarch_history as history, monarch_local as local
    from . import monarch_reference as ref, monarch_mcp as mcp, reviews, storage, viewer


def require(value, reason):
    if not value:
        raise ValueError(reason)


def client():
    # Use the same nonblocking lock and rotation policy as the comparison.
    # No secondary copy of the renewal token and no extension of its lifetime.
    auth = local.Grant()
    with auth.locked():
        grant = auth.load()
        require(grant and grant.get("refresh") and grant.get("verified")
                and not grant.get("finished") and str(local.now().date()) <= grant["end"],
                "authorization-required")
        require(local.settings(storage.PlaidStore().load()) == local.settings_from(grant),
                "changed-account-scope")
        token, replacement = mcp.exchange(grant["client_id"], refresh=grant["refresh"])
        grant["refresh"] = replacement
        auth.save(grant)
    return mcp.Client(token)


def fetch(call, name, remote, first, last):
    rows, seen, total = [], set(), None
    for _ in range(ref.MAX_PAGES):
        reply = call("get_transactions", dict(start_date=str(first), end_date=str(last),
                     filters=json.dumps(dict(transaction_type="All", accounts=[name])),
                     sort_by="date", include_details=True, limit=100, offset=len(rows)))
        count = reply.get("transaction_count")
        require(type(count) is int and count >= 0 and total in (None, count), "changed-page-count")
        total = count
        page = ref._rows(reply, "transactions")
        for row in page:
            ref._transaction(row, {remote}, seen, str(first), str(last))
        rows.extend(page)
        if reply.get("next_offset") is None:
            require(not reply.get("truncated") and total in
                    (len(rows), sum(len(r.get("splits") or []) or 1 for r in rows)), "incomplete")
            return rows
        require(page and reply["next_offset"] == len(rows) <= total, "invalid-offset")
    raise ValueError("too-many-pages")


def words(text):
    return re.findall(r"\w+", unicodedata.normalize("NFKC", text).casefold())


def evidence(order, row):
    note = row.get("notes") or ""
    refs = set(re.findall(r"\b\d{3}-\d{7}-\d{7}\b",
                          "\n".join([note]+[p.get("notes") or "" for p in row.get("splits") or []])))
    if refs:
        return "order" if refs == {order["id"]} else None
    # No fuzzy merchant-only or price-only matching. Require every title.
    if not order["items"] or "orderid=" in note.lower():
        return None
    text = " " + " ".join(words(note)) + " "
    # A single item can have a revised listing. Match brand + long model
    # number + product noun phrase, never a size or generic price alone.
    if len(order["items"]) == 1:
        title = words(order["items"][0])
        tokens = words(note)
        if (len(title) >= 4 and len(tokens) >= 4 and title[0].isalpha()
                and len(title[0]) >= 4 and title[:2] == tokens[:2]
                and re.fullmatch(r"[0-9]{5,}", title[1])
                and all(w.isalpha() and len(w)>=3 for w in title[2:4])
                and " "+" ".join(title[2:4])+" " in text):
            return "model"
    for item in order["items"]:
        title = words(item)
        if len(title) < 4 or len(item) < 20 or " "+" ".join(title)+" " not in text:
            return None
    return "title"


def fingerprint(row):
    return row["date"], history.cents(row), row.get("cleansed_description") or None


def validate(batch, account, bank, orders, catalog, entries):
    # Normalize only for validation. Preserve omitted vs null in the archived source.
    normalized = [dict(item,source=dict(item["source"],
                  cleansed_description=item["source"].get("cleansed_description") or None))
                  for item in batch]
    history.verify(normalized,account,bank,orders,catalog,entries)


def select(rows, targets, orders, account, remote, bank, prior, catalog, entries):
    used = {item["source"]["id"] for item in prior}
    posts = {fingerprint(item["source"]) for item in prior}
    taken = {item["order"] for item in prior}
    options = defaultdict(list)
    counts = Counter()
    same_day = Counter(p[:2] for p in posts)
    incomplete = {p[:2] for p in posts if not p[2]}
    for row in rows:
        if (row["account_id"] != remote or row["id"] in used or row["pending"]
                or row["merchant"] != "Amazon" or row["amount"] >= 0):
            continue
        fp = fingerprint(row)
        counts[fp] += 1
        same_day[fp[:2]] += 1
        if not fp[2]:
            incomplete.add(fp[:2])
        if fp in posts:
            continue
        for key in targets - taken:
            order = orders[key]
            lag = (date.fromisoformat(row["date"]) - date.fromisoformat(order["date"])).days
            if order["cents"] != -fp[1] or not -1 <= lag <= 7:
                continue
            proof = evidence(order, row)
            if proof:
                options[key].append((row, proof))
    frequency = Counter(row["id"] for group in options.values() for row, _ in group)
    result = []
    for key, group in options.items():
        row, proof = group[0]
        if len(group) != 1 or frequency[row["id"]] != 1 or counts[fingerprint(row)] != 1:
            continue
        fp = fingerprint(row)
        if (not fp[2] and proof != "order") or (fp[:2] in incomplete and same_day[fp[:2]] != 1):
            continue
        item = dict(order=key, source=row, evidence=proof)
        try:
            for part in [row, *(row.get("splits") or [])]:
                require(type(part.get("reviewed")) is bool and not part.get("hide_from_reports")
                        and (part.get("notes") is None or isinstance(part["notes"], str))
                        and ref.matcher._usd(part), "unsupported-fields")
            validate([item], account, bank, orders, catalog, entries)
        except (KeyError, ValueError, TypeError, ArithmeticError):
            continue
        result.append(item)
    return result


def scope(state, data, orders):
    require(state and state["batch"] and not data["issues"], "incomplete-local-state")
    account, = [a for a in data["accounts"] if a["id"] == state["account"]]
    remote, = {item["source"]["account_id"] for item in state["batch"]}
    ledger = storage.PlaidStore().load()
    key, = [a["account_id"] for provider, a in local.w.roster(ledger)
            if viewer._id(provider, a["account_id"]) == account["id"]]
    require(ledger["links"].get(key) == remote and account["kind"] == "credit"
            and not account["warning"], "unverified-card")
    bank = [t for t in data["transactions"] if "initialReview" not in t]
    cutoff = min(t["date"] for t in bank if t["accountId"] == account["id"])
    used = {item["order"] for item in state["batch"]}
    used.update(t["amazon"]["id"] for t in bank if "amazon" in t)
    available = {k for k,o in orders.items() if k not in used and o.get("mask") == account["mask"]
                 and o.get("date") and o["date"] < cutoff and o.get("cents")
                 and o.get("flags", []) in ([], ["gift"])}
    return account, remote, bank, cutoff, available


def run(commit=False):
    store, archive, notes = history.History(), amazon.Orders(), reviews.ReviewStore()
    at = local.now()
    state = store.load()
    orders = (archive.load() or {"orders": {}})["orders"]
    account, remote, _, cutoff, available = scope(state, viewer._ledgers(), orders)
    checked = state.get("checked", {}) if state.get("matchVersion") == 2 else {}
    due = [k for k in available if checked.get(k,"") <= str(at.date()-timedelta(days=7))]
    if not due:
        return dict(status="idle", imported=0, held=len(available))
    # Fetch bounded, contiguous windows. Never query unrelated years between batches.
    end = max(date.fromisoformat(orders[k]["date"]) for k in due)
    start = end - timedelta(days=89)
    targets = {k for k in available if start <= date.fromisoformat(orders[k]["date"]) <= end}
    call = client()
    accounts, names, _ = ref._accounts(call("get_accounts", {}), dict(
        targets=[(account["institution"], account["mask"])], aliases=local.w.ALIASES))
    require(len(accounts)==1 and accounts[0]["id"] == remote
            and not any(accounts[0][flag] for flag in ref.FLAGS), "changed-remote-card")
    rows = fetch(call, names[0], remote, start-timedelta(days=1),
                 min(end+timedelta(days=7),date.fromisoformat(cutoff)-timedelta(days=1)))
    with ExitStack() as stack:
        for obj in (store, notes, storage.PlaidStore(), archive):
            stack.enter_context(obj.locked())
        require(store.load()==state, "concurrent-history-change")
        current = archive.load()["orders"]
        card, paired, bank, boundary, eligible = scope(state, viewer._ledgers(), current)
        require(paired==remote and boundary==cutoff and targets <= eligible
                and all(current[k]==orders[k] for k in targets), "changed-input")
        review, _ = reviews._load(notes)
        # Check collisions against every eligible order even at window edges.
        candidates = select(rows, eligible, current, card, remote, bank, state["batch"],
                       review["catalog"], review["entries"])
        batch = [item for item in candidates if item["order"] in targets]
        if batch:
            validate(batch,card,bank,current,review["catalog"],review["entries"])
        summary = dict(status="saved" if commit else "preview", candidates=len(targets),
                       imported=len(batch), held=len(available)-len(batch),
                       cents=-sum(history.cents(x["source"]) for x in batch),
                       evidence=dict(Counter(x["evidence"] for x in batch)),
                       splits=sum(x["source"]["is_split"] for x in batch))
        if commit:
            updated = dict(state, matchVersion=2, batch=state["batch"]+batch,
                           checked={**checked, **dict.fromkeys(targets,str(at.date()))},
                           lastRun=dict(summary,at=at.isoformat()))
            store.save(updated)
            require(store.load()==updated, "readback-failed")
        return summary


if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    print(local.now().isoformat(timespec="seconds"), end=" ", flush=True)
    try:
        mode, = sys.argv[1:]
        require(mode in ("preview","scheduled"),"bad-mode")
        print(json.dumps(run(mode=="scheduled")))
    except storage.Busy:
        print("busy-retry")
    except (ValueError, mcp.Error) as error:
        print(str(error) if re.fullmatch("[a-z-]{3,60}",str(error)) else "invalid-input")
        sys.exit(1)
    except Exception as error:
        print(type(error).__name__)
        sys.exit(1)
