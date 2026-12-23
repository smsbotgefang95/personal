"""Financial Compass · independent, local Apple Wallet worker."""
import argparse
import getpass
import json
import os
from pathlib import Path
import resource
import stat
import sys
from datetime import datetime

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import storage, wallet_ledger as ledger
else:
    from . import storage, wallet_ledger as ledger

INBOX = (Path.home() / "Library/Mobile Documents/iCloud~is~workflow~my~workflows"
         / "Documents/FinancialCompassWallet.csv")
MAX_FILE = 8 * 1024 * 1024


def snapshot(path, now):
    """Read one complete, user-owned export, never a placeholder or a link."""
    if path.resolve() != path:
        raise ledger.Review("unexpected-path")
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as file:
        info = os.fstat(file.fileno())
        if (info.st_uid != os.getuid() or not stat.S_ISREG(info.st_mode)
                or info.st_nlink != 1 or not 0 < info.st_size <= MAX_FILE):
            raise ledger.Review("invalid-file")
        age = now.timestamp() - info.st_mtime
        if age < 5 or age > 24 * 3600:
            raise ledger.Review("waiting-for-fresh-export")
        raw = file.read(MAX_FILE + 1)
        after = path.lstat()
        if (len(raw) != info.st_size or info.st_mtime_ns != after.st_mtime_ns
                or info.st_size != after.st_size or not os.path.samestat(info, after)):
            raise ledger.Review("export-in-progress")
        return raw, info.st_mtime_ns


def run(store, path, command, now, observation=None):
    with store.locked():
        state = store.load()
        if command == "enroll" and state is not None:
            raise ledger.Review("already-enrolled")
        if command != "enroll" and not state:
            raise ledger.Review("not-enrolled")
        if command in ("status", "balances", "report"):
            return ledger.summary(state, now, command)
        if command == "verify":
            raw, stamp = snapshot(path, now)
            if stamp != state["source_ns"] or ledger.digest_of(raw) != state["digest"]:
                raise ledger.Review("sync-before-verifying")
            result = ledger.verify(state, now, observation)
            store.save(state)
            return result
        try:
            raw, stamp = snapshot(path, now)
            if command == "enroll":
                updated = ledger.enroll(raw, stamp, observation, now)
            else:
                updated = ledger.refresh(state, raw, stamp, now, scheduled=command == "scheduled")
        except (OSError, ledger.Review) as exc:
            reason = str(exc) if isinstance(exc, ledger.Review) else "cannot-read-export"
            if state and state.get("issue") != reason:
                state["issue"] = reason
                store.save(state)
            raise ledger.Review(reason) from None
        if updated != state:
            store.save(updated)
        return ledger.summary(updated, now, "status")


def main():
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("command", choices=("enroll", "sync", "scheduled", "status",
                                           "balances", "verify", "report"))
    args = parser.parse_args()
    observation = None
    if args.command in ("enroll", "verify"):
        # Keep the observed balances out of the process list, files and shell history.
        line = (getpass.getpass("Apple Card owed and Apple Cash available, in dollars: ")
                if sys.stdin.isatty() else sys.stdin.readline(100))
        observation = ledger.observation(line)
    result = run(storage.WalletStore(), INBOX, args.command,
                 datetime.now(ledger.EASTERN), observation)
    if args.command != "scheduled":
        print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ledger.Review as problem:
        print("Wallet needs attention:", problem)
        sys.exit(1)
    except storage.Busy:
        print("Another Wallet check is running.")
        sys.exit(2)
    except (storage.StorageError, OSError):
        print("Check the local Wallet vault, iCloud and login Keychain.")
        sys.exit(3)
    except Exception:
        # Neither tracebacks nor file contents belong in launchd logs.
        print("Wallet check failed. Last successful state retained.")
        sys.exit(4)
