"""Register the private Financial Compass Plaid worker for this Mac login."""
import argparse
import os
from pathlib import Path
import stat
import sys

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import install as shared, storage
else:
    from . import install as shared, storage

ROOT = storage.PLAID_ROOT
LABEL = "com.homehomehooray.financial-compass.plaid"
HERE = Path(__file__).resolve().parent
AGENTS = Path.home() / "Library/LaunchAgents"
PYTHON = Path("/opt/homebrew/bin/python3")
RUNTIME = ("__init__.py", "storage.py", "plaid_source.py", "plaid_compare.py",
           "plaid_worker.py", "plaid_recovery.py", "plaid_monarch.js",
           "monarch_mcp.py", "monarch_local.py", "monarch_reference.py")


def launch_config(python=PYTHON):
    entry = ROOT / "financial_compass/plaid_worker.py"
    return {
        "Label": LABEL,
        "ProgramArguments": [str(python), "-I", "-B", str(entry), "scheduled"],
        "RunAtLoad": True,
        # The worker decides when the daily cycle and individual retries are due.
        "StartCalendarInterval": [{"Minute": m} for m in (0, 15, 30, 45)],
        "ProcessType": "Background",
        "Umask": 0o077,
    }


def vault_source():
    return shared.render_vault((HERE / "Vault.swift").read_bytes(), LABEL, "Plaid", "Plaid worker")


def check_existing(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return
    if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
            or info.st_nlink != 1 or info.st_mode & 0o077):
        raise storage.StorageError("Expected a private Plaid worker file")


def install(python=PYTHON):
    store = storage.PlaidStore(ROOT)
    worker = ROOT / "financial_compass"
    sources = {}
    for name in RUNTIME:
        path = HERE / name
        if path.is_symlink() or not path.is_file():
            raise SystemExit(f"Missing or unexpected worker source: {name}")
        sources[name] = path.read_bytes()
        if name.endswith(".py"):
            compile(sources[name], str(path), "exec")
    source = vault_source()
    with shared.register_agent(launch_config(python), AGENTS):
        storage.private_directory(ROOT.parent)
        storage.private_directory(ROOT)
        check_existing(ROOT / "sync.lock")
        with store.locked():
            storage.private_directory(worker)
            for name in ("vault", "vault.sha256", "state.aesgcm"):
                check_existing(ROOT / name)
            for name in RUNTIME:
                check_existing(worker / name)
            shared.install_helper(ROOT, source)
            store.prepare()
            for name, data in sources.items():
                shared.write_file(worker / name, data)
    print("Registered the Plaid worker for this Mac login.")


def main(argv=None):
    argparse.ArgumentParser(description=__doc__, allow_abbrev=False).parse_args(argv)
    if sys.platform != "darwin" or os.getuid() == 0:
        raise SystemExit("Install as the Mac user with the existing Plaid connections.")
    if not PYTHON.is_file() or not os.access(PYTHON, os.X_OK):
        raise SystemExit(f"Missing worker interpreter: {PYTHON}")
    os.umask(0o077)
    install(PYTHON)


if __name__ == "__main__":
    main()
