"""Mac-side encrypted pull backup for the private Life Events journal.

Only encrypted archives, sealed media and non-content status persist. Run with
the dedicated venv. Never import or execute code downloaded over SSH.
"""
import argparse
import contextlib
import time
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
    return ssh_read("cd /home/dev1/personal && python3 server/life_journal.py " + command, payload)


# Full backups are independent of the live journal and the v1 archive rotation.
# The encrypted catalog is the commit marker. Never publish it before its objects.
CLOUD = Path.home() / "Library/Mobile Documents/com~apple~CloudDocs"
MEDIA = BASE.parent / "LifeEvents/AppleMedia"
ORIGINALS = BASE / "AppleJournalEntries/Resources"
CHUNK = 16 * 1024 * 1024
OBJECT = re.compile(r"[a-f0-9]{64}\.sealed")
MEDIA_NAME = re.compile(r"(?:[a-fA-F0-9-]{36}|photos_icon)\.(jpeg|png|heic|gif|mp3|wav|m4a|mov|mp4)", re.I)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def vault_key(key):
    return hmac.digest(key, b"Life Compass backup objects v2", "sha256")


def seal(key, name, data):
    nonce = secrets.token_bytes(12)
    return nonce + AESGCM(key).encrypt(nonce, data, name.encode())


def open_sealed(key, path):
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= CHUNK + 28)
    raw = path.read_bytes()
    return AESGCM(key).decrypt(raw[:12], raw[12:], path.name.encode())


def put_object(folder, key, data):
    name = hmac.digest(key, b'object:' + hashlib.sha256(data).digest(), "sha256").hex() + ".sealed"
    path = folder / name
    if not path.exists():
        create(path, seal(key, name, data))
    require(open_sealed(key, path) == data)
    return name


def source_media():
    files = {}
    for directory in (MEDIA, ORIGINALS):
        require(directory.is_dir() and not directory.is_symlink())
        for path in directory.iterdir():
            if path.name.startswith('.') or path.suffix == '.json':
                continue
            require(path.is_file() and not path.is_symlink() and MEDIA_NAME.fullmatch(path.name))
            name = path.name
            if name in files:
                with path.open("rb") as one, files[name].open("rb") as two:
                    require(hashlib.file_digest(one, "sha256").digest() == hashlib.file_digest(two, "sha256").digest())
            else:
                files[name] = path
    return files


def server_media():
    # Read only finalized attachments, never credentials, drafts or partial uploads.
    command = """import json,pathlib,re
p=pathlib.Path.home()/'personal-data/life-journal/attachments'
print(json.dumps({f.stem: json.loads(f.read_bytes()) for f in p.glob('*.json')
 if re.fullmatch(r'[A-Fa-f0-9-]{36}[.](jpeg|png|gif|heic|mp3|wav|m4a)',f.stem) and not f.is_symlink()}))"""
    import shlex
    return json.loads(ssh_read("python3 -c " + shlex.quote(command)))


def read_parts(path):
    with path.open("rb") as stream:
        while part := stream.read(CHUNK):
            yield part


def media_index(folder, key, snapshot):
    files = source_media()
    manifests = server_media()
    records = {}
    for name in sorted(set(files) | set(manifests)):
        require(MEDIA_NAME.fullmatch(name))
        if name in files:
            parts = read_parts(files[name])
        else:
            parts = [ssh_read("cd ~/personal-data/life-journal/attachments && test ! -L ./" +
                              name + " && cat ./" + name)]
        sha = hashlib.sha256()
        size = 0
        objects = []
        for part in parts:
            require(0 < len(part) <= CHUNK)
            sha.update(part)
            size += len(part)
            objects.append(put_object(folder, key, part))
        require(size > 0)
        info = dict(size=size, sha256=sha.hexdigest())
        if name in manifests:
            require(info == manifests[name])
        records[name] = dict(info, objects=objects)
    check_links(snapshot, records)
    return records


def check_links(snapshot, records):
    names = {name.lower() for name in records}
    for event in snapshot["data"]["events"]:
        for field in ("appleResources", "journalFiles"):
            for ref in event.get(field, []):
                require(Path(ref).name.lower() in names)


def verify_full(catalog, key, output=None):
    folder = catalog.parent
    secret = vault_key(key)
    index = json.loads(open_sealed(secret, catalog))
    require(index["format"] == 2 and NAME.fullmatch(index["archive"]))
    path = folder / index["archive"]
    require(path.stem == catalog.stem)
    snapshot, proof = unpack(path, key)
    require(proof == index["proof"])
    check_links(snapshot, index["media"])
    if output:
        output.mkdir(mode=0o700, exist_ok=False)
        (output/"AppleMedia").mkdir(mode=0o700)
        create(output/"journal.json", encode(snapshot["data"]))
        require(json.loads(read_file(output/"journal.json")) == snapshot["data"])
    total = 0
    for name, record in index["media"].items():
        require(MEDIA_NAME.fullmatch(name))
        sha = hashlib.sha256()
        size = 0
        target = output/"AppleMedia"/name if output else None
        with (target.open("xb") if target else contextlib.nullcontext()) as out:
            for obj in record["objects"]:
                require(OBJECT.fullmatch(obj))
                part = open_sealed(secret, folder/"Objects"/obj)
                sha.update(part)
                size += len(part)
                if out:
                    out.write(part)
        require(size == record["size"] and sha.hexdigest() == record["sha256"])
        if target:
            with target.open("rb") as stream:
                require(hashlib.file_digest(stream, "sha256").hexdigest() == record["sha256"])
        total += size
    return dict(revision=snapshot["revision"], entries=len(snapshot["data"]["events"]),
                files=len(index["media"]), bytes=total)


def publish(src, dest):
    # New content only. A provider conflict must not overwrite another backup.
    if not dest.exists():
        import shutil
        with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as tmp:
            try:
                with src.open("rb") as source:
                    shutil.copyfileobj(source, tmp)
                tmp.flush()
                os.fsync(tmp.fileno())
                require(not dest.exists() and not dest.is_symlink())
                os.rename(tmp.name, dest)
            finally:
                Path(tmp.name).unlink(missing_ok=True)
    require(not dest.is_symlink() and dest.is_file())
    with src.open("rb") as a, dest.open("rb") as b:
        require(hashlib.file_digest(a,"sha256").digest() == hashlib.file_digest(b,"sha256").digest())


def full_backup(archive, key):
    local = BASE / "Full"
    local.mkdir(mode=0o700, exist_ok=True)
    require(stat.S_ISDIR(private(local).st_mode))
    objects = local / "Objects"
    objects.mkdir(mode=0o700, exist_ok=True)
    require(stat.S_ISDIR(private(objects).st_mode))
    snapshot, proof = unpack(archive, key)
    secret = vault_key(key)
    catalog = local / (archive.stem + ".lcindex")
    if not catalog.exists():
        records = media_index(objects, secret, snapshot)
        index = dict(format=2, archive=archive.name, proof=proof, media=records)
        publish(archive, local/archive.name)
        create(catalog, seal(secret, catalog.name, encode(index)))
    result = verify_full(catalog, key)
    print("Local verified", result, flush=True)
    require(CLOUD.is_dir() and not CLOUD.is_symlink())
    cloud = CLOUD / "Life Compass Backups"
    for path in (cloud, cloud/"Objects"):
        path.mkdir(mode=0o700, exist_ok=True)
        require(path.is_dir() and not path.is_symlink())
    for obj in objects.glob("*.sealed"):
        require(OBJECT.fullmatch(obj.name))
        publish(obj, cloud/"Objects"/obj.name)
    for path in list(archive.parent.glob("*.lebackup")) + list(local.glob("*.lebackup")):
        if NAME.fullmatch(path.name):
            unpack(path, key)
            publish(path, cloud/path.name)
    for path in local.glob("*.lcindex"):
        publish(path, cloud/path.name)
    require(verify_full(cloud/catalog.name, key) == result)
    print("iCloud Drive folder verified", result, flush=True)
    return result


def ssh_read(command, payload=b""):
    for attempt in range(3):
        try:
            return subprocess.run([
                "/usr/bin/ssh", "-T", "-oBatchMode=yes", "-oStrictHostKeyChecking=yes",
                "-oConnectTimeout=25", "-oServerAliveInterval=15", "-oServerAliveCountMax=3",
                "-oCompression=yes", "personal-prod", command,
            ], input=payload, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180, check=True).stdout
        except (subprocess.TimeoutExpired, subprocess.CalledProcessError) as error:
            if attempt == 2 or (isinstance(error, subprocess.CalledProcessError) and error.returncode != 255):
                raise
            print("Transient SSH failure, retrying", file=sys.stderr, flush=True)
            time.sleep((15, 60)[attempt])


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


def status(stage, **fields):
    with tempfile.NamedTemporaryFile(dir=BASE, delete=False) as f:
        f.write(encode(dict(at=dt.datetime.now(dt.timezone.utc).isoformat(), stage=stage, **fields)))
    os.replace(f.name, BASE / "backup-status.json")


def confirm_upload(result):
    checker = BASE / "life-backup-status"
    for delay in (0, 60, 180, 360, 600):
        if delay:
            time.sleep(delay)
        check = subprocess.run([str(checker)], capture_output=True, text=True, timeout=120)
        detail = check.stdout.strip()
        require(re.fullmatch(r"expected=\d+ uploaded=\d+ errors=\d+ conflicts=\d+", detail))
        if check.returncode == 0:
            status("uploaded", cloud=detail, **result)
            return
        status("upload_pending", cloud=detail, **result)
    raise RuntimeError("iCloud upload unconfirmed")


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="operation", required=True)
    sub.add_parser("init")
    sub.add_parser("run")
    sub.add_parser("export-key").add_argument("output", type=Path)
    for name in ("verify", "restore", "verify-full", "restore-full"):
        task = sub.add_parser(name)
        task.add_argument("archive", type=Path)
        task.add_argument("--recovery-key", type=Path)
        if name.startswith("restore"):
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
            status("started")
            path = backup(folder, key, dt.datetime.now(dt.timezone.utc).date())
            print("Verified", path.name, flush=True)
            result = full_backup(path, key)
            confirm_upload(result)
        elif args.operation.endswith("-full"):
            print(verify_full(args.archive, key, getattr(args, "output", None)))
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
        if sys.argv[1:] == ["run"]:
            if not isinstance(error, RuntimeError):
                status("failed", error=type(error).__name__)
            print(dt.datetime.now(dt.timezone.utc).isoformat(), file=sys.stderr)
            with contextlib.suppress(Exception):
                subprocess.run(["/usr/bin/osascript", "-e",
                    'display notification "Check the latest local backup and iCloud upload status." with title "Life Compass backup needs attention"'],
                    capture_output=True, timeout=10)
        sys.exit("Life Events backup operation failed (" + type(error).__name__ +
                 "). Check SSH, Keychain, permissions and archive integrity.")
