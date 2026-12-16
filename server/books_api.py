"""Private single-user storage for Books in Practice.

Set BOOKS_ADMIN_KEY or put a dedicated URL-safe random token (e.g. from
secrets.token_urlsafe(32)) in ~/personal-data/books.key, mode 0600.
Only the service user should have access to ~/personal-data/books/.
"""

import fcntl
import hashlib
import hmac
import json
import os
import re
import secrets
import stat
import tempfile
import time
from contextlib import contextmanager
from datetime import date, datetime, timezone
from pathlib import Path


MAX_BYTES = 8 * 1024 * 1024
ASSIST_MAX_BYTES = 256 * 1024
BACKUP_COUNT = 10
SESSION_SECONDS = 30 * 24 * 60 * 60
SESSION_LIMIT = 64


def _private_root():
    path = Path.home() / "personal-data"
    if path.is_symlink() or any(path.resolve().is_relative_to(root) for root in (
        Path(__file__).resolve().parents[1], Path("/var/www/personal"),
    )):
        raise ValueError("unsafe data directory")
    return path


def _private_file(path, limit):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        metadata = os.fstat(fd)
        if (not stat.S_ISREG(metadata.st_mode) or metadata.st_uid != os.geteuid()
                or metadata.st_mode & 0o077 or metadata.st_size > limit):
            raise ValueError("invalid private file")
        return stream.read(limit + 1)


def _key():
    token = os.environ.get("BOOKS_ADMIN_KEY")
    if token is None:
        token = _private_file(_private_root() / "books.key", 512).decode("ascii").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{24,256}", token):
        raise ValueError("invalid books credential")
    return token


def _error(handler, status, reason):
    handler.send_json(status, {"error": reason}, cors=False)
    return False


def _same_origin(handler, require_client):
    headers = handler.headers
    origin = headers.get("X-Forwarded-Proto", "http") + "://" + headers.get("Host", "")
    if (headers.get_all("Origin", []) not in ([], [origin])
            or headers.get_all("Sec-Fetch-Site", []) not in ([], ["same-origin"])):
        return _error(handler, 403, "same_origin_required")
    if require_client and headers.get_all("X-Books-Client", []) != ["1"]:
        return _error(handler, 403, "books_client_required")
    return True


def _cookies(handler):
    # Reject ambiguous duplicates for authentication. Logout revokes every
    # well-formed copy even if multiple cookie paths reached this endpoint.
    values = []
    for line in handler.headers.get_all("Cookie", []):
        for pair in line.split(";"):
            name, _, value = pair.strip().partition("=")
            if name == "books_session":
                values.append(value)
    return values


def authorize(handler, scheme="either"):
    """Check storage and optional AI requests. Never fall back from a bad bearer."""
    auth = handler.headers.get_all("Authorization", [])
    cookies = _cookies(handler)
    use_cookie = scheme == "cookie" or (scheme == "either" and not auth and bool(cookies))
    if not _same_origin(handler, require_client=use_cookie or scheme == "bearer"):
        return False
    if use_cookie and (len(cookies) != 1 or not re.fullmatch("[A-Za-z0-9_-]{43}", cookies[0])):
        return _error(handler, 401, "invalid_session")
    try:
        token = _key()
    except (OSError, ValueError, RuntimeError):
        return _error(handler, 503, "books_not_configured")
    if use_cookie:
        try:
            if not _session_valid(cookies[0], token):
                return _error(handler, 401, "invalid_session")
        except (OSError, ValueError, RuntimeError):
            return _error(handler, 503, "session_unavailable")
    elif len(auth) != 1 or not auth[0].isascii() or not hmac.compare_digest(auth[0], "Bearer " + token):
        return _error(handler, 401, "books_key_required")
    return token


def _encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")


def _decode(raw):
    def unique(pairs):
        fields = dict(pairs)
        if len(fields) != len(pairs):
            raise ValueError("duplicate field")
        return fields

    value = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
    if not isinstance(value, dict):
        raise ValueError("expected object")
    # Reject non-finite numbers and unpaired surrogates before saving or forwarding.
    _encode(value)
    return value


def _read_request(handler, limit):
    headers = handler.headers
    if len(headers.get_all("Content-Type", [])) != 1 or headers.get_content_type() != "application/json":
        return _error(handler, 415, "json_required")
    try:
        size, = headers.get_all("Content-Length", [])
        if not size.isascii() or not size.isdecimal() or "Transfer-Encoding" in headers:
            raise ValueError
        size = int(size)
        if size > limit:
            return _error(handler, 413, "payload_too_large")
        raw = handler.rfile.read(size)
        if len(raw) != size:
            raise ValueError
        return _decode(raw)
    except (ValueError, RecursionError):
        return _error(handler, 400, "invalid_json")


def _text(value, limit=50000):
    # The browser measures text in UTF-16 code units.
    return isinstance(value, str) and len(value.encode("utf-16-le")) <= 2 * limit


def _date(value, optional=False):
    if optional and value == "":
        return True
    return (isinstance(value, str) and len(value) == 10 and value[0] != "0"
            and date.fromisoformat(value).isoformat() == value)


def _score(value):
    return type(value) is int and 0 <= value <= 5


def _objects(items):
    if not isinstance(items, list):
        raise ValueError("missing collection")
    for item in items:
        if not isinstance(item, dict):
            raise ValueError("expected record")
        yield item


def _records(items):
    seen = set()
    for item in _objects(items):
        if (not isinstance(item.get("id"), str)
                or not re.fullmatch("[A-Za-z0-9_-]{1,128}", item["id"]) or item["id"] in seen):
            raise ValueError("invalid record")
        seen.add(item["id"])
        yield item


def _validate(data):
    """Reject incomplete snapshots before replacing a readable library. See books-core.js."""
    if (not isinstance(data, dict) or type(data.get("schema")) is not int or data["schema"] != 1
            or not _text(data.get("profile"), 2000)):
        raise ValueError("invalid library")
    books = set()
    notes = {}
    for book in _records(data.get("books")):
        if not (_text(book.get("title"), 200) and book["title"].strip() and _text(book.get("author"), 200)
                and _text(book.get("category"), 100) and _text(book.get("review")) and _text(book.get("summary"))
                and _text(book.get("summarySource", ""), 100)
                and book.get("status") in ("Reading", "Finished", "Want to read", "Paused")
                and _date(book.get("started"), True) and _date(book.get("finished"), True)
                and (not book["started"] or not book["finished"] or book["started"] <= book["finished"])
                and isinstance(book.get("ratings"), dict) and all(_score(x) for x in book["ratings"].values())):
            raise ValueError("invalid book")
        books.add(book["id"])
    for note in _records(data.get("notes")):
        if not (_text(note.get("bookId"), 128) and note["bookId"] in books
                and _text(note.get("text"), 4000) and note["text"].strip() and _text(note.get("page"), 100)
                and _text(note.get("situation"), 2000)
                and note.get("kind") in ("Idea", "Highlight", "Question", "Reflection")
                and note.get("area") in ("Work", "Habits", "Relationships", "Health", "Money", "Learning", "Other")
                and isinstance(note.get("tags"), list) and all(_text(t, 300) for t in note["tags"])
                and type(note.get("step")) is int and 0 <= note["step"] <= 5
                and (note.get("next") == "" if note["step"] == 5 else _date(note.get("next")))):
            raise ValueError("invalid note")
        for review in _objects(note.get("reviews")):
            if not (_date(review.get("date")) and type(review.get("remembered")) is bool):
                raise ValueError("invalid review")
        notes[note["id"]] = note["bookId"]
    for book in data["books"]:
        for source in _objects(book.get("sources", [])):
            if not (_text(source.get("text")) and _text(source.get("noteId"), 128)
                    and notes.get(source["noteId"]) == book["id"]):
                raise ValueError("invalid source")
    for trial in _records(data.get("trials")):
        if not (_text(trial.get("bookId"), 128) and _text(trial.get("noteId"), 128)
                and notes.get(trial["noteId"]) == trial["bookId"]
                and _text(trial.get("action")) and trial["action"].strip()
                and _text(trial.get("situation", ""), 2000)
                and all(_text(trial.get(field)) for field in ("measure", "recall", "principle"))
                and trial.get("status") in ("active", "kept", "dropped")
                and (trial["principle"].strip() if trial["status"] == "kept" else trial["principle"] == "")
                and (_date(trial.get("due")) if trial["status"] == "active" else trial.get("due") == "")):
            raise ValueError("invalid experiment")
        for history in _objects(trial.get("history")):
            if not (_date(history.get("date")) and history.get("decision") in ("keep", "adjust", "drop", "later")
                    and (history["decision"] != "later" or history.get("value") == 0)
                    and _text(history.get("result")) and _text(history.get("action")) and _score(history.get("value"))):
                raise ValueError("invalid check-in")
    for item in _records(data.get("reflections", [])):
        if not (_date(item.get("date")) and _text(item.get("text"), 4000)):
            raise ValueError("invalid reflection")


def _load(path):
    try:
        raw = _private_file(path, MAX_BYTES + 1024)
    except FileNotFoundError:
        # A missing primary with existing history must be recovered deliberately.
        if any(path.parent.glob("library.backup.*.json")):
            raise
        return {"revision": 0, "data": None, "updatedAt": None}
    current = _decode(raw)
    if (current.keys() != {"revision", "data", "updatedAt"}
            or type(current["revision"]) is not int or current["revision"] < 1
            or not isinstance(current["updatedAt"], str)):
        raise ValueError("invalid stored revision")
    _validate(current["data"])
    return current


def _replace(path, payload):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        temp = Path(out.name)
        try:
            out.write(_encode(payload))
            out.flush()
            os.fsync(out.fileno())
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


@contextmanager
def _locked_directory():
    directory = _private_root() / "books"
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        metadata = os.fstat(fd)
        if metadata.st_mode & 0o077 or metadata.st_uid != os.geteuid():
            raise ValueError("unsafe library permissions")
        # Serialize each read-modify-write transaction across workers.
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield directory
    finally:
        os.close(fd)


def _snapshot(update):
    with _locked_directory() as directory:
        path = directory / "library.json"
        current = _load(path)
        if update is None:
            return 200, current
        revision = current["revision"]
        if update["baseRevision"] != revision:
            return 409, {"error": "revision_conflict", "revision": revision}
        incoming = _encode(update["data"])
        if len(incoming) > MAX_BYTES:
            return 413, {"error": "payload_too_large"}
        if incoming == _encode(current["data"]):
            return 200, current
        if revision:
            _replace(directory / f"library.backup.{revision % BACKUP_COUNT}.json", current)
        result = {"revision": revision + 1, "data": update["data"],
                  "updatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")}
        _replace(path, result)
        return 200, result


def _session_id(cookie):
    return hashlib.sha256(cookie.encode("ascii")).hexdigest()


def _signature(key, cookie, expires):
    # The cookie never contains the Books key. Rotation also invalidates old
    # browser sessions, and modifying the on-disk expiry cannot extend them.
    message = f"books-session:{expires}:{cookie}".encode("ascii")
    return hmac.new(key.encode("ascii"), message, "sha256").hexdigest()


def _sessions(directory):
    try:
        data = _decode(_private_file(directory / "sessions.json", 32 * 1024))
    except FileNotFoundError:
        return {}
    if len(data) > SESSION_LIMIT:
        raise ValueError("too many sessions")
    for digest, entry in data.items():
        if not (re.fullmatch("[0-9a-f]{64}", digest) and isinstance(entry, dict)
                and type(entry.get("expires")) is int and isinstance(entry.get("signature"), str)
                and re.fullmatch("[0-9a-f]{64}", entry["signature"])):
            raise ValueError("invalid session store")
    return data


def _session_valid(cookie, key):
    with _locked_directory() as directory:
        entry = _sessions(directory).get(_session_id(cookie))
        return (entry is not None and entry["expires"] > time.time()
                and hmac.compare_digest(entry["signature"], _signature(key, cookie, entry["expires"])))


def _replace_session(cookies, key=None):
    """Rotate this browser's session on login, or revoke it alone on logout."""
    remove = {_session_id(c) for c in cookies if re.fullmatch("[A-Za-z0-9_-]{43}", c)}
    if key is None and not remove:
        return ""
    with _locked_directory() as directory:
        current = _sessions(directory)
        now = int(time.time())
        keep = {digest: entry for digest, entry in current.items()
                if digest not in remove and entry["expires"] > now}
        cookie = ""
        if key is not None:
            if len(keep) >= SESSION_LIMIT:
                del keep[min(keep, key=lambda digest: keep[digest]["expires"])]
            cookie = secrets.token_urlsafe(32)
            expires = now + SESSION_SECONDS
            keep[_session_id(cookie)] = {"expires": expires, "signature": _signature(key, cookie, expires)}
        if keep != current:
            _replace(directory / "sessions.json", keep)
        return cookie


def _cookie_header(cookie):
    age = SESSION_SECONDS if cookie else 0
    return f"books_session={cookie}; Max-Age={age}; Path=/api/books; Secure; HttpOnly; SameSite=Strict"


def _send_snapshot(handler, update=None):
    try:
        status, payload = _snapshot(update)
    except (OSError, ValueError, RuntimeError):
        return _error(handler, 503, "sync_unavailable")
    handler.send_json(status, payload, cors=False)


def handle_session(handler):
    if handler.command == "GET":
        if authorize(handler, "cookie"):
            return _send_snapshot(handler)
        return
    if handler.command == "POST":
        key = authorize(handler, "bearer")
        if not key:
            return
        body = _read_request(handler, 1024)
        if body is False:
            return
        if body.keys() != {"remember"} or body["remember"] is not True:
            return _error(handler, 400, "explicit_opt_in_required")
    elif handler.command == "DELETE":
        if not _same_origin(handler, require_client=True):
            return
        key = None
    else:
        return _error(handler, 405, "method_not_allowed")
    try:
        cookie = _replace_session(_cookies(handler), key)
    except (OSError, ValueError, RuntimeError):
        # Clear the local credential on logout even if server revocation failed.
        if key is None:
            return handler.send_json(503, {"error": "revocation_failed"}, cors=False, set_cookie=_cookie_header(""))
        return _error(handler, 503, "session_unavailable")
    handler.send_json(200, {"ok": True}, cors=False, set_cookie=_cookie_header(cookie))


def handle(handler):
    if handler.command not in ("GET", "PUT"):
        return _error(handler, 405, "method_not_allowed")
    if not authorize(handler):
        return
    update = None
    if handler.command == "PUT":
        update = _read_request(handler, MAX_BYTES)
        if update is False:
            return
        try:
            if (update.keys() != {"baseRevision", "data"}
                    or type(update["baseRevision"]) is not int or update["baseRevision"] < 0):
                raise ValueError
            _validate(update["data"])
        except ValueError:
            return _error(handler, 400, "invalid_snapshot")
    return _send_snapshot(handler, update)


def handle_assist(handler, assist):
    if handler.command != "POST":
        return _error(handler, 405, "method_not_allowed")
    if not authorize(handler):
        return
    payload = _read_request(handler, ASSIST_MAX_BYTES)
    if payload is not False:
        status, result = assist(payload)
        handler.send_json(status, result, cors=False)
