"""Private Life Events store. Never read or write the public life-events.json.

Run with the service user's account:
  python3 server/life_journal.py register iphone  # stdin: SHA-256 hex of token text
  python3 server/life_journal.py initialize       # stdin: journal data, once only
  python3 server/life_journal.py status           # counts and readback only
  python3 server/life_journal.py approve-web REQUEST_ID LABEL
  python3 server/life_journal.py revoke-web LABEL
  python3 server/life_journal.py install-web-data # stdin: pinned webResources JSON
"""

import argparse
import base64
from contextlib import contextmanager
from datetime import datetime, timezone
import fcntl
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import stat
import sys
import threading
import tempfile
import time

if __package__:
    from . import life_push
else:
    import life_push


MAX_BYTES = 12 * 1024 * 1024
WEB_DATA_SHA256 = "37a8d16c8f7b4f9af288131827011066f4a12018b04f9f4a1b369c38f5b377c2"
LABEL = re.compile(r"[a-z0-9][a-z0-9_-]{0,47}")
HEX64 = re.compile(r"[0-9a-f]{64}")
REQUEST_ID = re.compile(r"[0-9a-f]{24}")
WEB_COOKIE = "__Secure-LifeJournal"
WEB_AGE = 180 * 86400
PAIR_AGE = 10 * 60
MAX_PENDING = 64
MAX_BROWSERS = 128
FAILURES = (OSError, ValueError, RuntimeError, OverflowError)


def check(condition):
    if not condition:
        raise ValueError("Invalid journal")


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False,
                      separators=(",", ":")).encode("utf-8")


def decode(raw):
    def unique(pairs):
        obj = dict(pairs)
        check(len(obj) == len(pairs))
        return obj

    obj = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
    check(isinstance(obj, dict))
    encode(obj)  # Also reject non-finite numbers and lone surrogates.
    return obj


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def validate(data):
    # Keep even unusual legacy dates, original whitespace and unknown fields.
    check(isinstance(data, dict))
    items = data.get("events")
    check(isinstance(items, list) and items)
    seen = set()
    for event in items:
        check(isinstance(event, dict))
        key = event.get("id")
        check(isinstance(key, str) and key.strip() and key not in seen)
        check(isinstance(event.get("date"), str))
        seen.add(key)
    deleted = data.get("deletedImportIds")
    check(isinstance(deleted, list) and all(isinstance(k, str) for k in deleted))
    for field in ("topicOrderByArea", "hiddenTopicRows"):
        table = data.get(field)
        check(isinstance(table, dict))
        for topics in table.values():
            check(isinstance(topics, list) and all(isinstance(x, str) for x in topics))
    check(isinstance(data.get("reflections"), dict))


def preserves(before, after):
    # The native clients retain source records and metadata when editing.
    # An old client must not silently drop unknown fields or deleted IDs.
    new = {e["id"]: e for e in after["events"]}
    return (before.keys() <= after.keys()
            and set(before["deletedImportIds"]) <= set(after["deletedImportIds"])
            and before["reflections"].keys() <= after["reflections"].keys()
            and all(e["id"] in new and e.keys() <= new[e["id"]].keys()
                    for e in before["events"]))


def private_dir(path):
    path.mkdir(mode=0o700, exist_ok=True)
    s = path.lstat()
    check(stat.S_ISDIR(s.st_mode) and s.st_uid == os.geteuid() and not s.st_mode & 0o077)


@contextmanager
def locked():
    base = Path.home() / "personal-data"
    check(not base.is_symlink() and not any(base.resolve().is_relative_to(path) for path in (
        Path(__file__).resolve().parents[1], Path("/var/www/personal"))))
    base.mkdir(mode=0o700, exist_ok=True)
    root = base / "life-journal"
    private_dir(root)
    # The API uses threads, and SSH administration may run in another process.
    fd = os.open(root / "store.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield root
    finally:
        os.close(fd)


def read(path, limit=MAX_BYTES + 1024):
    return decode(read_bytes(path, limit))


def read_bytes(path, limit=MAX_BYTES + 1024):
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as stream:
        s = os.fstat(stream.fileno())
        check(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid()
              and not s.st_mode & 0o077 and s.st_size <= limit)
        return stream.read(limit + 1)


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def write(path, value):
    write_bytes(path, encode(value))


def write_bytes(path, raw):
    handle = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    tmp = Path(handle.name)
    try:
        with handle:
            handle.write(raw)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, path)
        sync_dir(path.parent)
    finally:
        tmp.unlink(missing_ok=True)


def devices(root):
    try:
        items = read(root / "devices.json", 65536)
    except FileNotFoundError:
        return {}
    check(all(LABEL.fullmatch(k) and isinstance(v, str) and HEX64.fullmatch(v)
              for k, v in items.items()))
    check(len(items) == len(set(items.values())))
    return items


def browser_sessions(root):
    try:
        sessions = read(root / "web.json", 65536)
    except FileNotFoundError:
        return {"pending": {}, "approved": {}}
    check(sessions.keys() == {"pending", "approved"})
    now = time.time()
    for group, pattern, limit in (("pending", REQUEST_ID, MAX_PENDING),
                                  ("approved", LABEL, MAX_BROWSERS)):
        items = sessions[group]
        check(isinstance(items, dict) and len(items) <= limit)
        for key, item in list(items.items()):
            check(pattern.fullmatch(key) and isinstance(item, dict)
                  and item.keys() == {"digest", "until"}
                  and isinstance(item["digest"], str) and HEX64.fullmatch(item["digest"])
                  and type(item["until"]) is int)
            if item["until"] <= now:
                del items[key]
    return sessions


def cookie_digest(headers):
    values = []
    for line in headers.get_all("Cookie", []):
        for pair in line.split(";"):
            name, _, value = pair.strip().partition("=")
            if name.strip() == WEB_COOKIE:
                values.append(value)
    if len(values) == 1 and HEX64.fullmatch(values[0]):
        return sha(values[0].encode("ascii"))
    return None


def cookie(token):
    return (f"{WEB_COOKIE}={token}; Path=/api/life-journal; Max-Age={WEB_AGE if token else 0}; "
            "Secure; HttpOnly; SameSite=Strict")


def matching(items, digest):
    if digest:
        return next((key for key, item in items.items()
                     if hmac.compare_digest(digest, item["digest"])), None)


def manage_browser(root, headers, action):
    sessions = browser_sessions(root)
    digest = cookie_digest(headers)
    approved, pending = sessions["approved"], sessions["pending"]
    label = matching(approved, digest)
    old = matching(pending, digest)
    if action == "signout":
        if label or old:
            approved.pop(label, None)
            pending.pop(old, None)
            write(root / "web.json", sessions)
        return 200, {"ok": True}, cookie("")
    if label:
        return 409, {"error": "already_paired"}
    pending.pop(old, None)
    if len(pending) >= MAX_PENDING:
        return 429, {"error": "too_many_requests"}
    # The browser sees only the request ID in JSON. It grants no access.
    request_id = secrets.token_hex(12)
    check(request_id not in pending)
    token = secrets.token_hex(32)
    pending[request_id] = {"digest": sha(token.encode("ascii")), "until": int(time.time()) + PAIR_AGE}
    write(root / "web.json", sessions)
    return 200, {"requestId": request_id}, cookie(token)


def approve_web(root, request_id, label):
    check(REQUEST_ID.fullmatch(request_id) and LABEL.fullmatch(label))
    sessions = browser_sessions(root)
    approved = sessions["approved"]
    check(label not in devices(root) and label not in approved and len(approved) < MAX_BROWSERS)
    check(request_id in sessions["pending"])
    item = sessions["pending"].pop(request_id)
    item["until"] += WEB_AGE - PAIR_AGE  # Expire at the same time as the issued cookie.
    approved[label] = item
    # Approval is the first authentication. Older cookies require a fresh code.
    write(root / ("access-" + label + ".json"),
          {"digest": item["digest"], "minutes": 5, "active": int(time.time())})
    (root / ("read-" + label + ".json")).unlink(missing_ok=True)
    write(root / "web.json", sessions)


def revoke_web(root, label):
    sessions = browser_sessions(root)
    check(label in sessions["approved"])
    del sessions["approved"][label]
    write(root / "web.json", sessions)


def authorized(root, headers):
    if headers.get_all("X-Life-Journal", []) == ["web"]:
        return matching(browser_sessions(root)["approved"], cookie_digest(headers))
    lines = headers.get_all("Authorization", [])
    if len(lines) != 1 or not re.fullmatch("Bearer [0-9a-f]{64}", lines[0]):
        return None
    digest = sha(lines[0][7:].encode("ascii"))
    return next((k for k, v in devices(root).items() if hmac.compare_digest(digest, v)), None)


def register(root, label, digest):
    check(LABEL.fullmatch(label) and HEX64.fullmatch(digest))
    items = devices(root)
    if label in items:
        check(items[label] == digest)
        return
    check(digest not in items.values())
    check(label not in browser_sessions(root)["approved"])
    items[label] = digest
    check(len(encode(items)) <= 65536)
    (root / ("read-" + label + ".json")).unlink(missing_ok=True)
    write(root / "devices.json", items)


def load(root):
    try:
        snapshot = read(root / "journal.json")
    except FileNotFoundError:
        # Losing the live file after initialization is not a new journal.
        check(not (root / "history").exists())
        return {"revision": 0, "data": None}
    return checked_snapshot(snapshot)


def checked_snapshot(snapshot):
    digest = snapshot.pop("sha256", None)
    check(snapshot.keys() == {"revision", "data"} and sha(encode(snapshot)) == digest)
    check(type(snapshot["revision"]) is int and snapshot["revision"] > 0)
    validate(snapshot["data"])
    return snapshot


# One read-only snapshot under store.lock. Recheck permissions and exact
# contents on every hit, including after restores and out-of-process writes.
_verified = None


def foreground_snapshot(root):
    global _verified
    try:
        raw = read_bytes(root / "journal.json")
    except FileNotFoundError:
        return load(root)
    if _verified and _verified[0] == root and _verified[1] == raw:
        return _verified[2]
    snapshot = checked_snapshot(decode(raw))
    _verified = (root, raw, snapshot)
    return snapshot


def save(root, revision, data, *, current=None):
    """Caller holds the file lock across read, compare, archive and replace."""
    global _verified
    compact = current is not None
    if not compact:
        current = load(root)
    if revision != current["revision"]:
        return 409, current
    if revision and not preserves(current["data"], data):
        return 422, {"error": "would_drop_data"}
    snapshot = {"revision": revision + 1, "data": data}
    raw = encode(snapshot)
    if len(raw) > MAX_BYTES:
        return 413, {"error": "payload_too_large"}
    path = root / "journal.json"
    history = root / "history"
    if revision:
        private_dir(history)
        backup = history / f"{revision}.json"
        # No copy of the active file can change because writes always replace.
        try:
            os.link(path, backup)
        except FileExistsError:
            check(backup.samefile(path))  # Prior attempt interrupted before replace.
        sync_dir(history)
    # Append the checksum to the already encoded object using the same schema.
    stored = raw[:-1] + b',"sha256":' + encode(sha(raw)) + b'}'
    write_bytes(path, stored)
    _verified = (root, stored, snapshot) if compact else None
    if not revision:
        private_dir(history)
        sync_dir(root)
    if revision > 25:
        # Retain the initial source snapshot and the last 24 versions.
        (history / f"{revision - 24}.json").unlink(missing_ok=True)
    return 200, snapshot


def browser_access(root, label, headers):
    path = root / ("access-" + label + ".json")
    digest = cookie_digest(headers)
    try:
        state = read(path, 1024)
    except FileNotFoundError:
        state = {}
    if not digest or state.get("digest") != digest:
        state = {"digest": digest, "minutes": 5, "active": 0}
    check(state["minutes"] in (1, 5, 15, 30))
    return path, state


def remaining(state):
    now = int(time.time())
    if not 0 < state["active"] <= now:
        return 0
    return max(0, state["active"] + state["minutes"] * 60 - now)


def issue_code(root):
    # A paired browser still needs its own unexpired HttpOnly cookie.
    code = f"{secrets.randbelow(100_000_000):08d}"
    write(root / "challenge.json", {"digest": sha(code.encode()), "until": int(time.time()) + 120, "tries": 5})
    return {"code": code, "seconds": 120}


def redeem(root, code):
    path = root / "challenge.json"
    try:
        challenge = read(path, 512)
    except FileNotFoundError:
        return False
    success = (challenge["until"] > time.time() and challenge["tries"] > 0
               and isinstance(code, str) and re.fullmatch("[0-9]{8}", code)
               and hmac.compare_digest(challenge["digest"], sha(code.encode())))
    challenge["tries"] -= 1
    if success or challenge["tries"] <= 0 or challenge["until"] <= time.time():
        path.unlink()
        sync_dir(root)
    else:
        write(path, challenge)
    return bool(success)


def entry_history(root, ident):
    current = load(root)
    def find(snapshot):
        return next((e for e in snapshot["data"]["events"] if e["id"] == ident), None)
    last = find(current)
    if not last or last.get("archived") or last.get("duplicateOf"):
        return 404, {"error": "entry_unavailable"}
    versions = []
    size = 0
    rev = current["revision"]
    for number in sorted({1, *range(max(1, rev - 24), rev)} - {rev}, reverse=True):
        path = root / "history" / f"{number}.json"
        old = checked_snapshot(read(path))
        check(old["revision"] == number)
        event = find(old)
        if not event or event == last or event.get("archived"):
            continue
        size += len(encode(event)) + 256
        if size > MAX_BYTES:
            return 200, {"revision": rev, "versions": versions, "truncated": True}
        versions.append({"revision": number, "event": event})
        last = event
    return 200, {"revision": rev, "versions": versions}


def push_devices(root):
    try:
        entries = read(root / "push-devices.json", 1024 * 1024)
    except FileNotFoundError:
        return {}
    paired = devices(root)
    return {name: item for name, item in entries.items()
            if name in paired and isinstance(item, dict) and item.get("binding") == paired[name]
            and life_push.valid(item.get("environment"), item.get("token"))}


def push_destination(label, revision=None):
    with locked() as root:
        target = push_devices(root).get(label)
        if target and revision is not None:
            # Reads and APNs acceptance do not confirm local persistence.
            try:
                row = read(root / "sync-dashboard.json").get(label, {})
                if (row.get("binding") == target["binding"] and row.get("clean") is True
                        and row.get("revision", 0) >= revision):
                    return None
            except (OSError, ValueError, AttributeError, TypeError):
                pass  # Missing acknowledgement must not suppress a wakeup.
        return target


def push_result(label, target, revision, result):
    with locked() as root:
        entries = push_devices(root)
        if entries.get(label) != target:
            return
        if result == "invalid":
            del entries[label]
            write(root / "push-devices.json", entries)
        write(root / ("push-result-" + label + ".json"),
              {"revision": revision, "at": int(time.time()), "result": result})


def register_push(root, label, fields):
    env, token = fields.get("environment"), fields.get("token")
    if not life_push.valid(env, token):
        return 400, {"error": "invalid_registration"}
    entries = push_devices(root)
    target = {"binding": devices(root)[label], "environment": env, "token": token}
    if entries.get(label) != target:
        entries = {k: v for k, v in entries.items() if v["token"] != token}
        entries[label] = target
        write(root / "push-devices.json", entries)
    return 200, {"registered": True}


def dashboard(root, label, fields):
    names = ("iphone", "mac")
    paired = devices(root)
    if label not in names or label not in paired:
        return 403, {"error": "native_required"}
    now = int(time.time())
    revision = foreground_snapshot(root)["revision"]
    path = root / "sync-dashboard.json"
    try:
        saved = read(path)
    except FileNotFoundError:
        saved = {}
    rows = {}
    for name in names:
        item = saved.get(name, {})
        if name in paired and item.get("binding") == paired[name]:
            rows[name] = item
    row = rows.setdefault(label, {"binding": paired[label]})
    version = fields.get("revision")
    push = fields.get("received", 0)
    if (type(version) is not int or not 0 < version <= revision or
            type(push) is not int or not 0 <= push <= now + 60 or
            type(fields.get("clean")) is not bool):
        return 400, {"error": "invalid_ack"}
    if version >= row.get("revision", 0):
        row.update(revision=version, checked=now, clean=fields["clean"])
        if fields["clean"] and version == revision:
            row["success"] = now
    row["received"] = max(row.get("received", 0), push)
    if rows != saved or row.get("checked") == now:
        write(path, rows)
    return 200, {"server": revision, "now": now, "device": label,
                 "rows": {name: {k: v for k, v in item.items() if k != "binding"}
                          for name, item in rows.items()}}


def private_action(root, label, request, fields, web):
    kind = fields.get("kind")
    if web:
        path, access = browser_access(root, label, request.headers)
        if kind == "unlock":
            if not redeem(root, fields.get("code")):
                return 423, {"error": "code_required"}
        elif not remaining(access):
            return 423, {"error": "code_required"}
        if kind in ("activity", "unlock", "delay", "lock"):
            if kind == "delay":
                delay = fields.get("minutes")
                if type(delay) is not int or delay not in (1, 5, 15, 30):
                    return 400, {"error": "invalid_delay"}
                access["minutes"] = delay
            access["active"] = 0 if kind == "lock" else int(time.time())
            write(path, access)
            return 200, {"minutes": access["minutes"], "seconds": remaining(access)}
    elif kind == "dashboard":
        return dashboard(root, label, fields)
    elif kind == "registerPush":
        return register_push(root, label, fields)
    elif kind == "code":
        return 200, issue_code(root)
    if kind == "history" and isinstance(fields.get("id"), str):
        return entry_history(root, fields["id"])
    if kind == "backup":
        try:
            receipt = read(root / "backup-receipt.json", 1024)
        except FileNotFoundError:
            receipt = {}
        return 200, {"receipt": receipt}
    return 400, {"error": "invalid_action"}


# Only media linked from a saved entry is transferable. Never expose the
# imported Apple Journal archive, drafts, or arbitrary filesystem paths.
MEDIA_NAME = re.compile(r"[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}\.(?:jpeg|png|gif|heic|mp3|wav|m4a)")
MEDIA_CHUNK = 3 * 1024 * 1024


def attachment(root, fields):
    events = (load(root)["data"] or {}).get("events", [])
    linked = {name for e in events if not e.get("deletedAt") and isinstance(e.get("journalFiles"), list)
              for name in e["journalFiles"] if isinstance(name, str) and MEDIA_NAME.fullmatch(name)}
    folder = root / "attachments"
    folder.mkdir(mode=0o700, exist_ok=True)
    check(not folder.is_symlink() and not folder.stat().st_mode & 0o077)
    if fields.get("kind") == "list":
        return 200, {"ready": sorted(n for n in linked if (folder / (n + ".json")).is_file())}
    name = fields.get("name")
    if not isinstance(name, str) or name not in linked:
        return 404, {"error": "not_linked"}
    dest = folder / name
    manifest = folder / (name + ".json")
    pending = folder / (name + ".partial")
    offset = fields.get("offset")
    if type(offset) is not int or not 0 <= offset < MAX_BYTES or offset % MEDIA_CHUNK:
        return 400, {"error": "invalid_offset"}
    if fields.get("kind") == "get":
        if not manifest.exists():
            return 404, {"error": "pending"}
        info = read(manifest, 512)
        if offset >= info["size"]:
            return 400, {"error": "invalid_offset"}
        with dest.open("rb") as stream:
            stream.seek(offset)
            return 200, dict(info, data=base64.b64encode(stream.read(MEDIA_CHUNK)).decode("ascii"))
    total, digest = fields.get("size"), fields.get("sha256")
    if (fields.get("kind") != "put" or type(total) is not int or not offset < total <= MAX_BYTES
            or not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest)):
        return 400, {"error": "invalid_metadata"}
    info = {"size": total, "sha256": digest}
    if manifest.exists():
        if read(manifest, 512) != info:
            return 409, {"error": "immutable"}
        return 200, {"complete": True}
    try:
        chunk = base64.b64decode(fields.get("data"), validate=True)
        check(len(chunk) == min(total - offset, MEDIA_CHUNK))
    except (TypeError, ValueError):
        return 400, {"error": "invalid_chunk"}
    if offset and (not pending.exists() or pending.stat().st_size != offset):
        return 409, {"error": "restart"}
    with os.fdopen(os.open(pending, os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW |
                           (os.O_APPEND if offset else os.O_TRUNC), 0o600), "wb") as stream:
        stream.write(chunk)
        stream.flush()
        os.fsync(stream.fileno())
    complete = offset + len(chunk) == total
    if complete:
        if sha(pending.read_bytes()) != digest:
            pending.unlink()
            return 400, {"error": "checksum"}
        os.replace(pending, dest)
        write(manifest, info)
    return 200, {"complete": complete}


def body(request, *, empty=False, action=False, media=False):
    headers = request.headers
    if (len(headers.get_all("Content-Type", [])) != 1
            or headers.get_content_type() != "application/json"):
        return 415, {"error": "json_required"}
    try:
        size, = headers.get_all("Content-Length", [])
        check(re.fullmatch("[0-9]+", size) and "Transfer-Encoding" not in headers)
        size = int(size)
        if size > (256 if empty else 5 * 1024 * 1024 if media else 4096 if action else MAX_BYTES):
            return 413, {"error": "payload_too_large"}
        raw = request.rfile.read(size)
        check(len(raw) == size)
        incoming = decode(raw)
        if action:
            return 200, incoming
        if empty:
            check(not incoming)
            return 200, incoming
        check(incoming.keys() == {"revision", "data"})
        check(type(incoming["revision"]) is int and 0 <= incoming["revision"] < 2**53)
        validate(incoming["data"])
        return 200, incoming
    except (ValueError, RecursionError, OverflowError):
        return 400, {"error": "invalid_snapshot"}


# The service is one threaded process. The disk snapshot remains authoritative.
# Keep at most one ephemeral preview, never in journal history or public files.
_changed = threading.Event()
_recent = None
_waiters = set()


def published(root, label, result, change=None):
    global _changed, _recent
    if result[0] == 200:
        revision = result[1]["revision"]
        _recent = (root, revision, change)
        previous, _changed = _changed, threading.Event()
        previous.set()
        try:
            for recipient in push_devices(root):
                if recipient != label:
                    life_push.delivery.enqueue(recipient, revision, push_destination, push_result)
        except Exception:
            pass  # The write is already durable.
    return result


def changes(request, fields):
    revision = fields.get("revision")
    if type(revision) is not int or not 0 < revision < 2**53:
        return 400, {"error": "invalid_revision"}
    with locked() as root:
        label = authorized(root, request.headers)
        if label not in ("mac", "iphone"):
            return 401, {"error": "device_required"}
        current = foreground_snapshot(root)
        if fields.get("kind") == "event":
            if revision != current["revision"]:
                return 409, current
            index, event = fields.get("index"), fields.get("event")
            events = list(current["data"]["events"])
            if (type(index) is not int or not 0 <= index < len(events)
                    or not isinstance(event, dict) or event.get("id") != events[index]["id"]):
                return 400, {"error": "invalid_event"}
            change = {"index": index, "event": event}
            name, preview = fields.get("name"), fields.get("preview")
            if (isinstance(name, str) and MEDIA_NAME.fullmatch(name)
                    and isinstance(event.get("journalFiles"), list) and name in event["journalFiles"]
                    and not event.get("deletedAt") and isinstance(preview, str)
                    and len(preview) <= 131072 and re.fullmatch(r"[A-Za-z0-9+/]+=*", preview)):
                change.update(name=name, preview=preview)
                # Single-use photo key. Relay only to the other authenticated
                # native device, never into the journal, history or push payload.
                ticket = fields.get("photoTicket")
                if (isinstance(ticket, str) and re.fullmatch(r"[0-9a-f]{32}:[A-Za-z0-9+/]{43}=", ticket)
                        and name not in (events[index].get("journalFiles") or [])):
                    change["_photo"] = (label, time.monotonic() + 30, ticket)
            events[index] = event
            try:
                updated = dict(current["data"], events=events)
                validate(updated)
            except ValueError:
                return 400, {"error": "invalid_event"}
            result = published(root, label, save(root, revision, updated, current=current), change)
            if result[0] != 200:
                return result
            return 200, {"revision": result[1]["revision"]}
        if fields.get("kind") != "watch":
            return 400, {"error": "invalid_action"}
        signal = _changed
        wait = current["revision"] == revision
        if wait:
            if label in _waiters:
                return 429, {"error": "already_waiting"}
            _waiters.add(label)
    # Never hold the file lock while waiting. Reauthenticate before disclosing data.
    try:
        if wait:
            signal.wait(8)
    finally:
        with locked() as root:
            if wait:
                _waiters.discard(label)
    with locked() as root:
        if authorized(root, request.headers) != label:
            return 401, {"error": "device_required"}
        latest = foreground_snapshot(root)
        version = latest["revision"]
        reply = {"server": version}
        if (_recent and _recent[:2] == (root, version) and _recent[2]
                and version == revision + 1):
            change = _recent[2]
            events = latest["data"]["events"]
            if change["index"] < len(events) and events[change["index"]] == change["event"]:
                reply.update({k: v for k, v in change.items() if k != "_photo"})
                if "_photo" in change:
                    sender, until, ticket = change["_photo"]
                    if sender != label and time.monotonic() < until:
                        reply["photoTicket"] = ticket
        return 200, reply


def process(request, time_totals=None, activities=None, shopping=None, business=None, joy=None):
    if request.command not in ("GET", "POST"):
        return 405, {"error": "method_not_allowed"}
    reports = {"/api/life-journal?view=joy-activities": joy,
               "/api/life-journal?view=business-totals": business,
               "/api/life-journal?view=time-totals": time_totals,
               "/api/life-journal?view=health-activities": activities,
               "/api/life-journal?view=shopping-preferences": shopping}
    report = request.path in reports
    if report and (request.command != "GET" or reports[request.path] is None or any(
            name in request.headers for name in ("X-Life-Journal", "X-Life-Action", "X-Life-Transfer"))):
        return 403, {"error": "native_read_only"}
    if not report and request.path != "/api/life-journal":
        return 400, {"error": "unexpected_query"}
    headers = request.headers
    if (headers.get_all("X-Forwarded-Proto", []) != ["https"]
            or headers.get_all("Host", []) != ["personal.homehomehooray.com"]
            or headers.get_all("Origin", []) not in ([], ["https://personal.homehomehooray.com"])
            or headers.get_all("Sec-Fetch-Site", []) not in ([], ["same-origin"])):
        return 403, {"error": "https_same_origin_required"}
    web = headers.get_all("X-Life-Journal", [])
    if web:
        if (web not in (["web"], ["pair"], ["signout"]) or "Authorization" in headers
                or headers.get_all("Sec-Fetch-Site", []) != ["same-origin"]
                or (request.command == "POST"
                    and headers.get_all("Origin", []) != ["https://personal.homehomehooray.com"])):
            return 403, {"error": "https_same_origin_required"}
        if web != ["web"]:
            if request.command != "POST":
                return 405, {"error": "method_not_allowed"}
            code, value = body(request, empty=True)
            if code != 200:
                return code, value
            with locked() as root:
                return manage_browser(root, headers, web[0])
    actions = headers.get_all("X-Life-Action", [])
    if actions == ["changes"]:
        if web or request.command != "POST":
            return 403, {"error": "native_required"}
        with locked() as root:
            if authorized(root, headers) not in ("mac", "iphone"):
                return 401, {"error": "device_required"}
        code, fields = body(request, action=True, media=True)
        return (code, fields) if code != 200 else changes(request, fields)
    if actions == ["media"]:
        if request.command != "POST" or web:
            return 403, {"error": "native_required"}
        with locked() as root:
            device = authorized(root, headers)
            if device not in ("mac", "iphone"):
                return 401, {"error": "device_required"}
        code, fields = body(request, action=True, media=True)
        if code != 200:
            return code, fields
        with locked() as root:
            if authorized(root, headers) != device:
                return 401, {"error": "device_required"}
            return attachment(root, fields)
    if actions:
        if request.command != "POST" or actions != ["1"]:
            return 400, {"error": "invalid_action"}
        code, fields = body(request, action=True)
        if code != 200:
            return code, fields
    with locked() as root:
        label = authorized(root, headers)
        if not label:
            return 401, {"error": "device_required"}
        if report:
            return 200, reports[request.path]()
        if actions:
            return private_action(root, label, request, fields, bool(web))
        if web:
            _, access = browser_access(root, label, headers)
            if not remaining(access):
                return 423, {"error": "code_required"}
        if request.command == "GET":
            # Legacy people/display options are private web presentation data.
            # Never put those options in the app document or return old notes
            # outside an explicit authenticated request from the transfer tool.
            transfer = headers.get_all("X-Life-Transfer", [])
            if transfer and (web != ["web"] or transfer != ["baseline"]):
                return 403, {"error": "browser_required"}
            value = load(root)
            if web == ["web"]:
                try:
                    resources = read(root / "web-data.json")
                except FileNotFoundError:
                    resources = {}
                if transfer:
                    if "baseline" not in resources:
                        return 503, {"error": "baseline_unavailable"}
                    return 200, {"baseline": resources["baseline"]}
                if "directory" in resources:
                    value["directory"] = resources["directory"]
            if web and headers.get_all("X-Life-Privacy", []) == ["1"]:
                value["privacy"] = {"minutes": access["minutes"], "seconds": remaining(access)}
            write(root / ("read-" + label + ".json"), {
                "revision": value["revision"],
                "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            })
            return 200, value
    # Do not hold the lock during network I/O. Recheck membership after reading.
    code, value = body(request)
    if code != 200:
        return code, value
    with locked() as root:
        if authorized(root, headers) != label:
            return 401, {"error": "device_required"}
        if web and not remaining(browser_access(root, label, headers)[1]):
            return 423, {"error": "code_required"}
        return published(root, label, save(root, value["revision"], value["data"]))


def handle(request, time_totals=None, activities=None, shopping=None, business=None, joy=None):
    try:
        code, value, *cookies = process(request, time_totals, activities, shopping, business, joy)
    except FAILURES:
        return request.send_json(503, {"error": "journal_unavailable"}, cors=False)
    if cookies:
        return request.send_json(code, value, cors=False, set_cookie=cookies[0])
    return request.send_json(code, value, cors=False)


def status(root):
    current = load(root)
    data = current["data"] or {}
    ids = sorted(e["id"] for e in data.get("events", []))
    browsers = sorted(browser_sessions(root)["approved"])
    labels = sorted([*devices(root), *browsers])
    seen = {}
    for label in labels:
        try:
            item = read(root / ("read-" + label + ".json"), 512)
        except FileNotFoundError:
            continue
        seen[label] = {"revision": item.get("revision"), "at": item.get("at")}
    return {"revision": current["revision"], "events": len(ids), "idsSha256": sha(encode(ids)),
            "deletedImportIds": len(data.get("deletedImportIds", [])),
            "reflections": len(data.get("reflections", {})), "devices": labels,
            "browsers": browsers, "lastRead": seen}


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="cmd", required=True)
    commands.add_parser("register").add_argument("label")
    approve = commands.add_parser("approve-web")
    approve.add_argument("request_id")
    approve.add_argument("label")
    commands.add_parser("revoke-web").add_argument("label")
    commands.add_parser("initialize")
    commands.add_parser("install-web-data")
    commands.add_parser("status")
    commands.add_parser("unlock-code")
    commands.add_parser("backup-export")
    commands.add_parser("backup-verified")
    args = parser.parse_args()
    if args.cmd == "backup-verified":
        receipt = decode(sys.stdin.buffer.read(1025))
        check(receipt.keys() == {"revision", "sha256"} and type(receipt["revision"]) is int
              and isinstance(receipt["sha256"], str) and HEX64.fullmatch(receipt["sha256"]))
    if args.cmd == "initialize":
        raw = sys.stdin.buffer.read(MAX_BYTES + 1)
        check(len(raw) <= MAX_BYTES)
        data = decode(raw)
        validate(data)
    if args.cmd == "register":
        digest = sys.stdin.buffer.read(128).decode("ascii").strip()
    if args.cmd == "install-web-data":
        raw = sys.stdin.buffer.read(MAX_BYTES + 1)
        check(sha(raw) == WEB_DATA_SHA256)
        resources = decode(raw)
    with locked() as root:
        if args.cmd == "unlock-code":
            print(issue_code(root)["code"])
        elif args.cmd == "backup-export":
            check(not sys.stdout.isatty())
            snapshot = load(root)
            check(snapshot["revision"])
            sys.stdout.buffer.write(encode(dict(snapshot, sha256=sha(encode(snapshot)))))
        elif args.cmd == "backup-verified":
            snapshot = load(root)
            check(snapshot["revision"] == receipt["revision"] > 0
                  and hmac.compare_digest(sha(encode(snapshot)), receipt["sha256"]))
            write(root / "backup-receipt.json", {
                "revision": snapshot["revision"], "entries": len(snapshot["data"]["events"]),
                "verifiedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            })
        elif args.cmd == "install-web-data":
            path = root / "web-data.json"
            if path.exists():
                check(read(path) == resources)
            else:
                write(path, resources)
            print("Verified private web options and historical rows:", len(resources["baseline"]))
        elif args.cmd == "register":
            register(root, args.label, digest)
            print("Registered", args.label)
        elif args.cmd == "approve-web":
            approve_web(root, args.request_id, args.label)
            print("Approved browser", args.label)
        elif args.cmd == "revoke-web":
            revoke_web(root, args.label)
            print("Revoked browser", args.label)
        elif args.cmd == "initialize":
            code, _ = save(root, 0, data)
            if code == 409:
                raise SystemExit("Journal already initialized")
            check(code == 200)
            print(json.dumps({"events": len(data["events"]), "revision": 1}))
        else:
            print(json.dumps(status(root), sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except FAILURES:
        raise SystemExit("Journal operation failed. Check input and storage.") from None
