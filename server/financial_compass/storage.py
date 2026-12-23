"""One encrypted record per environment. Lock a separate inode across replaces."""
import fcntl
import json
import os
from pathlib import Path
import stat
import subprocess
import tempfile
from contextlib import contextmanager

ROOT = Path.home() / "Library/Application Support/Financial Compass/QuickBooks Sandbox"
PRODUCTION_ROOT = ROOT.with_name("QuickBooks Production")
WALLET_ROOT = ROOT.with_name("Apple Wallet")
PLAID_ROOT = ROOT.with_name("Plaid")
MAX_RECORD = 32 * 1024 * 1024


class StorageError(Exception):
    pass


class Busy(Exception):
    pass


def private_directory(path):
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    info = path.lstat()
    if (not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid()
            or info.st_mode & 0o077 or path.resolve() != path):
        raise StorageError("Private directory required")


class KeychainVault:
    """The native helper runs locally and never takes keys or tokens as arguments."""

    def __init__(self, executable):
        self.executable = executable

    def __call__(self, operation, data=b""):
        info = self.executable.lstat()
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or info.st_mode & 0o077):
            raise StorageError("Invalid helper")
        try:
            result = subprocess.run(
                [self.executable, operation], input=data, stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL, timeout=20, env={"PATH": "/usr/bin:/bin"},
                check=True,
            )
        except (OSError, subprocess.SubprocessError):
            raise StorageError("Keychain unavailable or invalid encrypted data") from None
        return result.stdout


class EncryptedStore:
    """A locked, authenticated record. Each worker supplies its own format and root."""
    record_format: str

    def __init__(self, root, vault=None):
        self.root = root
        self.vault = vault or KeychainVault(root / "vault")
        self.path = root / "state.aesgcm"

    @contextmanager
    def locked(self):
        private_directory(self.root)
        fd = os.open(self.root / "sync.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        try:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Busy from None
            yield
        finally:
            os.close(fd)

    def prepare(self):
        """Initialize only for a new installation. Never replace a lost key."""
        if self.load() is None:
            self.vault("initialize")
        trial = os.urandom(32)
        if self.vault("open", self.vault("seal", trial)) != trial:
            raise StorageError("Vault verification failed")

    def load(self):
        try:
            info = self.path.lstat()
        except FileNotFoundError:
            return None
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or info.st_mode & 0o077 or not 28 < info.st_size <= MAX_RECORD):
            raise StorageError("Invalid state file")
        with os.fdopen(os.open(self.path, os.O_RDONLY | os.O_NOFOLLOW), "rb") as file:
            data = file.read(MAX_RECORD + 1)
        try:
            state = json.loads(self.vault("open", data))
        except (ValueError, RecursionError):
            raise StorageError("Unreadable state") from None
        if not isinstance(state, dict) or state.get("format") != self.record_format:
            raise StorageError("Unexpected state format")
        return state

    def save(self, state):
        if state.get("format") != self.record_format:
            raise StorageError("Wrong storage environment")
        data = json.dumps(state, separators=(",", ":"), allow_nan=False).encode()
        sealed = self.vault("seal", data)
        if len(sealed) != len(data) + 28 or len(sealed) > MAX_RECORD:
            raise StorageError("Unexpected sealed record size")
        # mkstemp uses mode 0600. Never place plaintext in a temporary file.
        fd, tmp = tempfile.mkstemp(dir=self.root, prefix=".sealed-")
        try:
            with os.fdopen(fd, "wb") as target:
                target.write(sealed)
                target.flush()
                os.fsync(target.fileno())
            os.replace(tmp, self.path)
            directory = os.open(self.root, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
        finally:
            Path(tmp).unlink(missing_ok=True)


class PlaidStore(EncryptedStore):
    record_format = "plaid-v1"

    def __init__(self, root=PLAID_ROOT, vault=None):
        location = root.resolve()
        if any(location.is_relative_to(other.resolve()) or other.resolve().is_relative_to(location)
               for other in (ROOT, PRODUCTION_ROOT, WALLET_ROOT)):
            raise StorageError("Separate Plaid storage is required")
        super().__init__(root, vault)


class WalletStore(EncryptedStore):
    record_format = "apple-wallet-v1"

    def __init__(self, root=WALLET_ROOT, vault=None):
        location = root.resolve()
        if any(location.is_relative_to(qbo.resolve()) or qbo.resolve().is_relative_to(location)
               for qbo in (ROOT, PRODUCTION_ROOT)):
            raise StorageError("Separate Wallet storage is required")
        super().__init__(root, vault)


class Store(EncryptedStore):
    record_format = "qbo-sandbox-v1"

    def __init__(self, root=ROOT, vault=None):
        super().__init__(root, vault)

    def load(self):
        state = super().load()
        if state is None:
            return None
        if not all(isinstance(state.get(k), str) and state[k]
                   for k in ("realm", "client_id", "client_secret")):
            raise StorageError("Unexpected state format")
        # Older connected records predate the connection flag. A missing or
        # partial token pair must never implicitly enable or disable syncing.
        connection = state.get("connection", "connected")
        tokens = state.get("tokens")
        if connection == "connected":
            valid = (isinstance(tokens, dict) and tokens.get("access") and tokens.get("refresh")
                     and all(type(tokens.get(k)) in (int, float)
                             for k in ("access_until", "refresh_until")))
        elif connection == "disconnect_pending":
            valid = isinstance(tokens, dict) and set(tokens) == {"refresh"} and tokens["refresh"]
        else:
            valid = connection == "disconnected" and "tokens" not in state
        if not valid:
            raise StorageError("Unexpected connection state")
        return state


class ProductionStore(Store):
    record_format = "qbo-production-v1"

    def __init__(self, root=PRODUCTION_ROOT, vault=None):
        if root.resolve() == ROOT.resolve():
            raise StorageError("Separate production storage is required")
        super().__init__(root, vault)
