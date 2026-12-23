"""Install Financial Compass's independent Apple Wallet worker for this Mac login."""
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

WalletStore = storage.WalletStore
ROOT = storage.WALLET_ROOT
LABEL = "com.homehomehooray.financial-compass.apple-wallet"
HERE = Path(__file__).resolve().parent
AGENTS = Path.home() / "Library/LaunchAgents"
RUNTIME = ("__init__.py", "storage.py", "wallet_ledger.py", "wallet.py")


def launch_config(python):
    entry = ROOT / "financial_compass/wallet.py"
    return {
        "Label": LABEL,
        "ProgramArguments": [str(python), "-I", "-B", str(entry), "scheduled"],
        "RunAtLoad": True,
        # Pick up a delayed iCloud delivery after sleep or loss of connectivity.
        "StartCalendarInterval": [{"Minute": m} for m in (0, 15, 30, 45)],
        "ProcessType": "Background",
        "Umask": 0o077,
    }


def vault_source():
    source = shared.render_vault((HERE / "Vault.swift").read_bytes(), LABEL,
                                 "Apple Wallet", "Apple Wallet worker")
    if b"quickbooks" in source.lower():
        raise SystemExit("Unexpected QuickBooks reference in Apple Wallet helper.")
    return source


def check_existing(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return
    if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
            or info.st_nlink != 1 or info.st_mode & 0o077):
        raise storage.StorageError("Expected a private Apple Wallet worker file")


def install(python):
    store = WalletStore(ROOT)
    worker = ROOT / "financial_compass"
    sources = {}
    for name in RUNTIME:
        path = HERE / name
        if path.is_symlink() or not path.is_file():
            raise SystemExit(f"Missing or unexpected worker source: {name}")
        sources[name] = path.read_bytes()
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
            # Prove the key works before registration. Enrollment is separate.
            store.prepare()
            for name, data in sources.items():
                shared.write_file(worker / name, data)
    print("Registered the Apple Wallet worker for this Mac login.")


def main(argv=None):
    argparse.ArgumentParser(description=__doc__, allow_abbrev=False).parse_args(argv)
    if sys.platform != "darwin" or os.getuid() == 0:
        raise SystemExit("Install as the Mac user who receives the Wallet exports.")
    os.umask(0o077)
    python = Path(sys.executable)
    if python.is_relative_to(Path("/opt/homebrew")):
        python = Path("/opt/homebrew/bin/python3")
    install(python)


if __name__ == "__main__":
    main()
