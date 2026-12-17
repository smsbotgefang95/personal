"""Mac-side encrypted pull backup for the private Life Events journal.

Only the encrypted archives and a count-only receipt persist locally. Run with
the dedicated venv. Never import or execute code downloaded over SSH.
"""
import argparse
import datetime as dt
import fcntl
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import stat
import subprocess
import sys
import tempfile

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

BASE = Path.home() / "Library/Application Support/LifeEventsBackups"
SERVICE = "com.homehomehooray.personal.LifeEvents.backup"
MAGIC = b"LifeEvents\x00v1\x00"
MAX = 12 * 1024 * 1024 + 1024
NAME = re.compile(r"(\d{4}-\d{2}-\d{2})-r([1-9][0-9]*)\.lebackup")
LABEL = "com.homehomehooray.personal.life-backup"


def require(ok):
    if not ok:
        raise ValueError("Backup verification failed")


def private(path):
    info = path.lstat()
    require(info.st_uid == os.geteuid() and not info.st_mode & 0o077)
    return info


def read_file(path, limit=MAX):
    info = private(path)
    require(stat.S_ISREG(info.st_mode) and info.st_size <= limit)
    return path.read_bytes()


def create(path, payload):
    # Never overwrite any existing archive, key, or recovery output.
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        try:
            temp.write(payload)
            temp.flush()
            os.fsync(temp.fileno())
            os.link(temp.name, path)
        finally:
            os.unlink(temp.name)


def encode(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()


def validate(raw):
    require(len(raw) <= MAX)
    obj = json.loads(raw)
    require(set(obj) == {"revision", "data", "sha256"} and encode(obj) == raw)
    digest = obj.pop("sha256")
    require(hmac.compare_digest(digest, hashlib.sha256(encode(obj)).hexdigest()))
    require(type(obj["revision"]) is int and obj["revision"] > 0)
    data = obj["data"]
    require(all(isinstance(data[k], dict) for k in ("reflections", "hiddenTopicRows", "topicOrderByArea")))
    require(isinstance(data["deletedImportIds"], list))
    events = data["events"]
    require(isinstance(events, list) and events and len({e["id"] for e in events}) == len(events))
    require(all(isinstance(e["id"], str) and e["id"].strip() and isinstance(e["date"], str) for e in events))
    return obj, {"revision": obj["revision"], "sha256": digest}


def unpack(path, key):
    match = NAME.fullmatch(path.name)
    require(match)
    payload = read_file(path, MAX + 128)
    require(payload.startswith(MAGIC))
    start = len(MAGIC)
    raw = AESGCM(key).decrypt(payload[start:start + 12], payload[start + 12:], MAGIC + path.name.encode())
    obj, receipt = validate(raw)
    require(int(match[2]) == obj["revision"])
    return obj, receipt


def retain(paths):
    # Choose the last available snapshot for each retained UTC period.
    days, months, years = {}, {}, {}
    for path in paths:
        match = NAME.fullmatch(path.name)
        if not match:
            continue
        day = dt.date.fromisoformat(match[1])
        for group, period in ((days, day), (months, (day.year, day.month)), (years, day.year)):
            group[period] = max(group.get(period, ()), (day, int(match[2]), path))
    keep = set()
    for group, count in ((days, 30), (months, 12), (years, len(years))):
        keep.update(group[k][2] for k in sorted(group, reverse=True)[:count])
    return keep


def remote(command, payload=b""):
    require(command in ("backup-export", "backup-verified"))
    return subprocess.run([
        "/usr/bin/ssh", "-T", "-oBatchMode=yes", "-oStrictHostKeyChecking=yes",
        "-oConnectTimeout=15", "personal-prod",
        "cd /home/dev1/personal && python3 server/life_journal.py " + command,
    ], input=payload, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90, check=True).stdout


def backup(folder, key, day):
    raw = remote("backup-export")
    snapshot, receipt = validate(raw)
    path = folder / f"{day.isoformat()}-r{snapshot['revision']}.lebackup"
    existing = [p for p in folder.iterdir() if NAME.fullmatch(p.name)]
    if existing:
        latest = max(existing, key=lambda p: int(NAME.fullmatch(p.name)[2]))
        prior, prior_receipt = unpack(latest, key)
        require(prior["revision"] <= snapshot["revision"])
        require(prior["revision"] != snapshot["revision"] or prior_receipt == receipt)
    if not path.exists():
        nonce = secrets.token_bytes(12)
        sealed = AESGCM(key).encrypt(nonce, raw, MAGIC + path.name.encode())
        create(path, MAGIC + nonce + sealed)
    # Reopen the actual file, authenticate, reconstruct and compare every field.
    verified, proof = unpack(path, key)
    require(verified == snapshot and proof == receipt)
    remote("backup-verified", encode(proof))
    keep = retain([*existing, path])
    obsolete = [p for p in existing if p not in keep]
    for old in obsolete:
        unpack(old, key)
    for old in obsolete:
        old.unlink()
    return path


def keychain(folder, initialize=False):
    from keyring.backends.macOS import Keyring
    vault = Keyring()
    key = vault.get_password(SERVICE, "v1")
    if key is None and initialize:
        require(not any(folder.glob("*.lebackup")))
        generated = secrets.token_hex(32)
        vault.set_password(SERVICE, "v1", generated)
        key = vault.get_password(SERVICE, "v1")
        require(key == generated)
    require(key and re.fullmatch("[a-f0-9]{64}", key))
    return bytes.fromhex(key)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="operation", required=True)
    sub.add_parser("init")
    sub.add_parser("run")
    sub.add_parser("export-key").add_argument("output", type=Path)
    for name in ("verify", "restore"):
        task = sub.add_parser(name)
        task.add_argument("archive", type=Path)
        task.add_argument("--recovery-key", type=Path)
        if name == "restore":
            task.add_argument("output", type=Path)
    args = parser.parse_args()
    BASE.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(stat.S_ISDIR(private(BASE).st_mode))
    folder = BASE / "Archives"
    folder.mkdir(mode=0o700, exist_ok=True)
    require(stat.S_ISDIR(private(folder).st_mode))
    with (BASE / "backup.lock").open("ab") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if getattr(args, "recovery_key", None):
            key = bytes.fromhex(read_file(args.recovery_key, 128).decode().strip())
            require(len(key) == 32)
        else:
            key = keychain(folder, args.operation == "init")
        if args.operation == "init":
            print("Backup key ready in the login Keychain.")
        elif args.operation == "export-key":
            require(not args.output.resolve().is_relative_to(BASE.resolve()))
            create(args.output, key.hex().encode() + b"\n")
            print("Private recovery key exported. Store separately from the archives.")
        elif args.operation == "run":
            print("Verified", backup(folder, key, dt.datetime.now(dt.timezone.utc).date()).name)
        else:
            snapshot, _ = unpack(args.archive, key)
            if args.operation == "restore":
                create(args.output, encode(snapshot["data"]))
                require(json.loads(read_file(args.output)) == snapshot["data"])
            print("Verified revision", snapshot["revision"], "entries", len(snapshot["data"]["events"]))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit("Life Events backup operation failed (" + type(error).__name__ +
                 "). Check SSH, Keychain, permissions and archive integrity.")
