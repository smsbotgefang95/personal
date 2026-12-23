"""Wallet storage and installer tests. No real Keychain, launchd or iCloud access."""
from contextlib import ExitStack
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest.mock import Mock, patch

from . import storage, wallet_install as wallet
from .test_sync import FakeVault


class WalletInstallTests(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        temp = Path(stack.enter_context(tempfile.TemporaryDirectory())).resolve()
        self.root = temp / "private/Apple Wallet"
        self.worker = self.root / "financial_compass"
        self.agent = temp / "agents" / (wallet.LABEL + ".plist")
        self.source = temp / "source"
        self.source.mkdir()
        for name in wallet.RUNTIME:
            (self.source / name).write_text(f"# synthetic {name}\n")
        (self.source / "Vault.swift").write_bytes((wallet.HERE / "Vault.swift").read_bytes())
        stack.enter_context(patch.multiple(wallet, ROOT=self.root, HERE=self.source, AGENTS=self.agent.parent))
        stack.enter_context(patch.multiple(storage, ROOT=self.root.with_name("QuickBooks Sandbox"),
                                           PRODUCTION_ROOT=self.root.with_name("QuickBooks Production")))
        self.vault = FakeVault()
        self.helper = stack.enter_context(patch.object(storage, "KeychainVault", return_value=self.vault))
        self.commands = stack.enter_context(patch.object(wallet.shared.subprocess, "run", side_effect=self.simulate))
        stack.enter_context(patch.object(wallet, "print", create=True))
        self.loaded = False

    def simulate(self, args, **kwargs):
        if args[0] == "/usr/bin/xcrun":
            rendered = Path(args[3]).read_text()
            self.assertIn(f'let service = "{wallet.LABEL}"', rendered)
            self.assertIn('let binding = Data((service + ".state.v1").utf8)', rendered)
            self.assertIn("kSecAttrService as String: service", rendered)
            self.assertNotIn("quickbooks", rendered.lower())
            Path(args[-1]).write_bytes(b"wallet helper")
        elif args[:2] == ["/bin/launchctl", "print"]:
            self.assertTrue(args[2].endswith("/" + wallet.LABEL))
            return Mock(returncode=0 if self.loaded else 1)
        elif args[:2] == ["/bin/launchctl", "bootstrap"]:
            self.assertEqual(args[-1], self.agent)
            self.assertFalse(self.loaded)
            self.assertEqual({p.name for p in self.worker.iterdir()}, set(wallet.RUNTIME))
            self.loaded = True
        else:
            self.assertEqual(args[:2], ["/usr/bin/codesign", "--verify"])
        return Mock(returncode=0)

    def test_install_before_enrollment_and_update_without_rekeying(self):
        wallet.install("python3")
        self.assertTrue(self.loaded)
        self.helper.assert_called_once_with(self.root / "vault")
        self.assertEqual(self.vault.initializations, 1)
        self.assertFalse((self.root / "state.aesgcm").exists())
        config = plistlib.loads(self.agent.read_bytes())
        self.assertEqual(config["Label"], wallet.LABEL)
        self.assertEqual(config["ProgramArguments"],
                         ["python3", "-I", "-B", str(self.worker / "wallet.py"), "scheduled"])
        self.assertEqual(config["StartCalendarInterval"], [{"Minute": m} for m in (0, 15, 30, 45)])
        self.assertTrue(config["RunAtLoad"])
        self.assertEqual(config["Umask"], 0o077)
        self.assertNotIn("StandardOutPath", config)
        self.assertNotIn("StandardErrorPath", config)
        store = wallet.WalletStore(self.root, self.vault)
        data = {"format": "apple-wallet-v1", "synthetic": "private fixture"}
        with store.locked():
            store.save(data)
            self.assertEqual(store.path.stat().st_mode & 0o777, 0o600)
            self.assertNotIn(b"private fixture", store.path.read_bytes())
            with self.assertRaises(storage.Busy), wallet.WalletStore(self.root, self.vault).locked():
                self.fail("An active lock must not be shared")
        self.commands.reset_mock()
        (self.source / "wallet.py").write_text("# updated\n")
        wallet.install("python3")
        self.assertEqual([c.args[0][1] for c in self.commands.call_args_list], ["print", "print"])
        self.assertEqual((self.worker / "wallet.py").read_text(), "# updated\n")
        self.assertEqual(self.vault.initializations, 1)
        self.assertEqual(store.load(), data)
        self.assertFalse(storage.PRODUCTION_ROOT.exists())
        self.assertFalse(storage.ROOT.exists())

    def test_rejects_quickbooks_paths_and_wrong_state(self):
        for path in (storage.ROOT, storage.PRODUCTION_ROOT, storage.ROOT / "financial_compass"):
            with self.assertRaises(storage.StorageError):
                wallet.WalletStore(path)
        store = wallet.WalletStore(self.root, self.vault)
        with store.locked():
            with self.assertRaises(storage.StorageError):
                store.save({"format": storage.ProductionStore.record_format})
            storage.Store(self.root, self.vault).save({"format": storage.Store.record_format})
            with self.assertRaises(storage.StorageError):
                store.prepare()
            self.assertEqual(self.vault.initializations, 0)

    def test_rejects_unmanaged_service_or_conflicting_config(self):
        self.loaded = True
        with self.assertRaises(SystemExit):
            wallet.install("python3")
        self.agent.write_bytes(plistlib.dumps({"Label": wallet.LABEL, "ProgramArguments": ["other"]}))
        with self.assertRaises(SystemExit):
            wallet.install("python3")
        self.assertFalse(self.root.exists())
        self.assertEqual(self.vault.initializations, 0)

    def test_detects_helper_replacement_and_preserves_existing_state(self):
        wallet.install("python3")
        store = wallet.WalletStore(self.root, self.vault)
        with store.locked():
            store.save({"format": store.record_format})
        sealed = store.path.read_bytes()
        (self.root / "vault").write_bytes(b"replacement")
        with self.assertRaises(SystemExit):
            wallet.install("python3")
        self.assertEqual(store.path.read_bytes(), sealed)
        self.assertEqual(self.vault.initializations, 1)

    def test_unsafe_target_or_broken_source_stops_before_registration(self):
        (self.source / "wallet.py").write_text("invalid worker source!")
        with self.assertRaises(SyntaxError):
            wallet.install("python3")
        self.assertFalse(self.root.exists())
        (self.source / "wallet.py").write_text("# valid\n")
        self.root.parent.mkdir(mode=0o700)
        self.root.mkdir(mode=0o700)
        self.worker.mkdir(mode=0o700)
        (self.worker / "wallet.py").symlink_to(self.source / "wallet.py")
        with self.assertRaises(storage.StorageError):
            wallet.install("python3")
        self.assertFalse(self.loaded)
        self.assertFalse(self.agent.exists())
        self.assertEqual(self.vault.initializations, 0)
