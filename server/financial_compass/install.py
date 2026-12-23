"""Install a QuickBooks worker and share Mac installation helpers with Wallet."""
import argparse
from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
import plistlib
import shutil
import stat
import subprocess
import sys
import tempfile

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from financial_compass import storage
else:
    from . import storage

ROOT = storage.ROOT
LABEL = "com.homehomehooray.financial-compass.quickbooks.sandbox"
PRODUCTION_LABEL = "com.homehomehooray.financial-compass.quickbooks.production"
COMMON = ("__init__.py", "cli.py", "intuit.py", "setup.py", "storage.py", "sync.py")
HERE = Path(__file__).resolve().parent
AGENTS = Path.home() / "Library/LaunchAgents"
WORKER = ROOT / "financial_compass"


def entrypoint(production):
    return (storage.PRODUCTION_ROOT / "financial_compass/production.py" if production
            else WORKER / "run.py")


def launch_config(python, *, production=False):
    return {
        "Label": PRODUCTION_LABEL if production else LABEL,
        "ProgramArguments": [str(python), "-I", "-B", str(entrypoint(production)), "scheduled"],
        "RunAtLoad": True,
        # Only a due cycle or a throttled retry makes any requests to Intuit.
        "StartCalendarInterval": [{"Minute": 0}, {"Minute": 30}],
        "ProcessType": "Background",
        "Umask": 0o077,
    }


def write_file(path, data):
    fd, name = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


def vault_source(production):
    # The installed sandbox manifest pins the exact original source bytes.
    original = (HERE / "Vault.swift").read_bytes()
    if not production:
        return original
    return render_vault(original, PRODUCTION_LABEL, "QuickBooks Production", "QuickBooks production worker")


def render_vault(original, label, name, description):
    source = original.decode("utf-8")
    # Both the Keychain service and authenticated state binding use service.
    for marker in ('let binding = Data((service + ".state.v1").utf8)',
                   "kSecAttrService as String: service"):
        if source.count(marker) != 1:
            raise SystemExit("Review vault service and binding before compiling.")
    for old, new in (
        (f'let service = "{LABEL}"', f'let service = "{label}"'),
        ("QuickBooks Sandbox", name),
        ("QuickBooks sandbox worker", description),
    ):
        if source.count(old) != 1:
            raise SystemExit("Review vault template before compiling.")
        source = source.replace(old, new)
    if "sandbox" in source.lower():
        raise SystemExit("Unexpected sandbox reference in worker helper.")
    return source.encode("utf-8")


def install_vault(*, production=False):
    root = storage.PRODUCTION_ROOT if production else ROOT
    install_helper(root, vault_source(production))


def install_helper(root, source):
    # Ad hoc signing identity matters to the login keychain. Never silently
    # change the helper, rekey or overwrite an existing encrypted record.
    vault = root / "vault"
    manifest = root / "vault.sha256"
    digest = hashlib.sha256(source).hexdigest()
    if vault.is_symlink() or manifest.is_symlink():
        raise SystemExit("Unexpected vault path.")
    if vault.exists() or manifest.exists():
        if (not vault.is_file() or not manifest.is_file() or manifest.read_text().splitlines() != [
                digest, hashlib.sha256(vault.read_bytes()).hexdigest()]):
            raise SystemExit("Vault differs. Keep the existing helper and review the migration.")
        return
    if os.path.lexists(root / "state.aesgcm"):
        raise SystemExit("Restore the original vault helper before installing.")
    with tempfile.TemporaryDirectory(dir=root) as directory:
        swift = Path(directory) / "Vault.swift"
        swift.write_bytes(source)
        binary = Path(directory) / "vault"
        subprocess.run(["/usr/bin/xcrun", "swiftc", "-O", str(swift), "-o", str(binary)], check=True)
        binary.chmod(0o700)
        subprocess.run(["/usr/bin/codesign", "--verify", str(binary)], check=True)
        shutil.move(binary, vault)
        write_file(manifest, (digest + "\n" + hashlib.sha256(vault.read_bytes()).hexdigest() + "\n").encode())


@contextmanager
def register_agent(config, agents):
    """Check for collisions first. Bootstrap only after the worker is ready."""
    label = config["Label"]
    domain = f"gui/{os.getuid()}"
    target = domain + "/" + label
    agent = agents / (label + ".plist")
    agents.mkdir(mode=0o700, exist_ok=True)
    if agent.is_symlink() or agents.resolve() != agents:
        raise SystemExit("Unexpected launch agent path.")
    if agent.exists():
        info = agent.stat()
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or plistlib.loads(agent.read_bytes()) != config):
            raise SystemExit("Existing launch agent needs review.")
    loaded = subprocess.run(["/bin/launchctl", "print", target],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    if loaded and not agent.exists():
        raise SystemExit("An unmanaged service already uses this label.")
    yield
    if not loaded:
        # Never replace a different job or restart a running worker on update.
        if not agent.exists():
            with agent.open("xb") as handle:
                plistlib.dump(config, handle)
        subprocess.run(["/bin/launchctl", "bootstrap", domain, agent], check=True)
    subprocess.run(["/bin/launchctl", "print", target], stdout=subprocess.DEVNULL, check=True)


def install(python, *, production=False):
    root = storage.PRODUCTION_ROOT if production else ROOT
    if production and storage.PRODUCTION_ROOT == ROOT:
        raise SystemExit("Production and sandbox directories must be separate.")
    config = launch_config(python, production=production)
    entry = entrypoint(production)
    worker = root / "financial_compass"
    if entry.parent != worker:
        raise SystemExit("Unexpected worker path.")
    # Preflight the full runtime before creating the Keychain item or updating files.
    sources = {name: (HERE / name).read_bytes() for name in (*COMMON, entry.name)}
    with register_agent(config, AGENTS):
        storage.private_directory(root.parent)
        store = storage.ProductionStore(root=root) if production else storage.Store(root=root)
        with store.locked():
            storage.private_directory(worker)
            install_vault(production=production)
            store.prepare()
            for name, contents in sources.items():
                write_file(worker / name, contents)
        subprocess.run([python, "-I", "-B", entry, "prepare"], check=True)
    environment = "production" if production else "sandbox"
    print(f"Registered the daily QuickBooks {environment} check for this Mac user.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--production", action="store_true",
                        help="Install the separate production worker. Default is sandbox.")
    args = parser.parse_args(argv)
    if sys.platform != "darwin" or os.getuid() == 0:
        raise SystemExit("Install as the Mac user who will connect QuickBooks.")
    os.umask(0o077)
    python = Path(sys.executable)
    if python.is_relative_to(Path("/opt/homebrew")):
        python = Path("/opt/homebrew/bin/python3")
    install(python, production=args.production)


if __name__ == "__main__":
    main()
