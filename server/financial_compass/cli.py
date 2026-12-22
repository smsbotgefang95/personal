"""Shared commands for the two isolated Mac workers."""
import argparse
import os
import resource
import sys

from .setup import serve
from .storage import Busy, StorageError, ProductionStore
from .sync import Sync, summary


def main(store, production_claim):
    env = "production" if production_claim is not None else "sandbox"
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    parser = argparse.ArgumentParser(description=f"Financial Compass · QuickBooks {env}")
    parser.add_argument("action", choices=["prepare", "setup", "status", "scheduled", "sync",
                                           "disconnect", "reconnect"])
    action = parser.parse_args().action
    worker = Sync(store)
    if action == "prepare":
        with store.locked():
            store.prepare()
        print("Verified local vault and Keychain access.", flush=True)
        return 0
    if action in {"setup", "reconnect"}:
        try:
            worker.prepare_authorization(reconnect=action == "reconnect")
        except ValueError:
            print(f"Check {env} status first. Finish any pending disconnect. "
                  "Use setup for initial access and reconnect for a paused connection.")
            return 1
        if action == "setup":
            serve(worker.connect, production_claim=production_claim)
        else:
            serve(worker.reconnect, reconnect_url=worker.reconnect_url, production_claim=production_claim)
        return 0
    if action == "disconnect":
        result = worker.disconnect()
        if result == "disconnect_pending":
            print(f"{env.title()} sync paused. Intuit revocation unconfirmed. Run disconnect again.")
            return 1
        if result == "disconnected":
            print(f"{env.title()} disconnected. Intuit revocation confirmed. Local tokens removed.")
        else:
            print(f"No {env} connection to disconnect.")
        return 0
    if action == "status":
        with store.locked():
            state = store.load()
        for line in summary(state, environment=env):
            print(line)
        return 0
    result = worker.run(force=action == "sync")
    print(f"QuickBooks {env}", result)
    return 1 if result in ("retry", "reconnect", "disconnect_pending") else 0


def execute(store, *, production_claim=None):
    if isinstance(store, ProductionStore) != (production_claim is not None):
        raise SystemExit("Invalid QuickBooks environment")
    try:
        sys.exit(main(store, production_claim))
    except Busy:
        print("Another QuickBooks sync is in progress.")
        sys.exit(2)
    except StorageError:
        print("Vault unavailable. Check the Mac login keychain and private storage.")
        sys.exit(3)
    except Exception:
        # Even unexpected upstream failures must not spill data via traceback.
        print("QuickBooks worker failed. Check local setup and try again.")
        sys.exit(4)
