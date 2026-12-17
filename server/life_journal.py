"""Private Life Events store. Never read or write the public life-events.json.

Run with the service user's account:
  python3 server/life_journal.py register iphone  # stdin: SHA-256 hex of token text
  python3 server/life_journal.py initialize       # stdin: journal data, once only
  python3 server/life_journal.py status           # counts and readback only
"""

import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import fcntl
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile


MAX_BYTES = 12 * 1024 * 1024
LABEL = re.compile(r"[a-z0-9][a-z0-9_-]{0,47}")
HEX64 = re.compile(r"[0-9a-f]{64}")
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
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as stream:
        s = os.fstat(stream.fileno())
        check(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid()
              and not s.st_mode & 0o077 and s.st_size <= limit)
        return decode(stream.read(limit + 1))


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def write(path, value):
    handle = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    tmp = Path(handle.name)
    try:
        with handle:
            handle.write(encode(value))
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


def authorized(root, headers):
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
    items[label] = digest
    check(len(encode(items)) <= 65536)
    write(root / "devices.json", items)


def load(root):
    try:
        snapshot = read(root / "journal.json")
    except FileNotFoundError:
        # Losing the live file after initialization is not a new journal.
        check(not (root / "history").exists())
        return {"revision": 0, "data": None}
    digest = snapshot.pop("sha256", None)
    check(snapshot.keys() == {"revision", "data"} and sha(encode(snapshot)) == digest)
    check(type(snapshot["revision"]) is int and snapshot["revision"] > 0)
    validate(snapshot["data"])
    return snapshot


def save(root, revision, data):
    """Caller holds the file lock across read, compare, archive and replace."""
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
    write(path, dict(snapshot, sha256=sha(raw)))
    if not revision:
        private_dir(history)
        sync_dir(root)
    if revision > 25:
        # Retain the initial source snapshot and the last 24 versions.
        (history / f"{revision - 24}.json").unlink(missing_ok=True)
    return 200, snapshot


def body(request):
    headers = request.headers
    if (len(headers.get_all("Content-Type", [])) != 1
            or headers.get_content_type() != "application/json"):
        return 415, {"error": "json_required"}
    try:
        size, = headers.get_all("Content-Length", [])
        check(re.fullmatch("[0-9]+", size) and "Transfer-Encoding" not in headers)
        size = int(size)
        if size > MAX_BYTES:
            return 413, {"error": "payload_too_large"}
        raw = request.rfile.read(size)
        check(len(raw) == size)
        incoming = decode(raw)
        check(incoming.keys() == {"revision", "data"})
        check(type(incoming["revision"]) is int and 0 <= incoming["revision"] < 2**53)
        validate(incoming["data"])
        return 200, incoming
    except (ValueError, RecursionError, OverflowError):
        return 400, {"error": "invalid_snapshot"}


def process(request):
    if request.command not in ("GET", "POST"):
        return 405, {"error": "method_not_allowed"}
    if request.path != "/api/life-journal":
        return 400, {"error": "unexpected_query"}
    headers = request.headers
    if (headers.get_all("X-Forwarded-Proto", []) != ["https"]
            or headers.get_all("Host", []) != ["personal.homehomehooray.com"]
            or headers.get_all("Origin", []) not in ([], ["https://personal.homehomehooray.com"])
            or headers.get_all("Sec-Fetch-Site", []) not in ([], ["same-origin"])):
        return 403, {"error": "https_same_origin_required"}
    with locked() as root:
        label = authorized(root, headers)
        if not label:
            return 401, {"error": "device_required"}
        if request.command == "GET":
            value = load(root)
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
        return save(root, value["revision"], value["data"])


def handle(request):
    try:
        code, value = process(request)
    except FAILURES:
        code, value = 503, {"error": "journal_unavailable"}
    return request.send_json(code, value, cors=False)


def status(root):
    current = load(root)
    data = current["data"] or {}
    ids = sorted(e["id"] for e in data.get("events", []))
    labels = sorted(devices(root))
    seen = {}
    for label in labels:
        try:
            item = read(root / ("read-" + label + ".json"), 512)
        except FileNotFoundError:
            continue
        seen[label] = {"revision": item.get("revision"), "at": item.get("at")}
    return {"revision": current["revision"], "events": len(ids), "idsSha256": sha(encode(ids)),
            "deletedImportIds": len(data.get("deletedImportIds", [])),
            "reflections": len(data.get("reflections", {})), "devices": labels, "lastRead": seen}


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="cmd", required=True)
    commands.add_parser("register").add_argument("label")
    commands.add_parser("initialize")
    commands.add_parser("status")
    args = parser.parse_args()
    if args.cmd == "initialize":
        raw = sys.stdin.buffer.read(MAX_BYTES + 1)
        check(len(raw) <= MAX_BYTES)
        data = decode(raw)
        validate(data)
    if args.cmd == "register":
        digest = sys.stdin.buffer.read(128).decode("ascii").strip()
    with locked() as root:
        if args.cmd == "register":
            register(root, args.label, digest)
            print("Registered", args.label)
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
