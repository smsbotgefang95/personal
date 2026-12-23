"""Install and update in a private fixture with simulated launchd and Keychain."""
from contextlib import ExitStack
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest.mock import Mock, patch

from . import plaid_install as installer, storage
from .test_sync import FakeVault


class PlaidInstallTests(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        temp = Path(stack.enter_context(tempfile.TemporaryDirectory())).resolve()
        self.root = temp / "private/Plaid"
        self.worker = self.root / "financial_compass"
        self.agent = temp / "agents" / (installer.LABEL + ".plist")
        self.source = temp / "src"
        self.source.mkdir()
        for name in installer.RUNTIME:
            (self.source / name).write_text(f"# synthetic {name}\n")
        (self.source / "Vault.swift").write_bytes((installer.HERE / "Vault.swift").read_bytes())
        stack.enter_context(patch.multiple(installer, ROOT=self.root, HERE=self.source,
                                           AGENTS=self.agent.parent))
        stack.enter_context(patch.multiple(storage, ROOT=self.root.with_name("QuickBooks Sandbox"),
                                           PRODUCTION_ROOT=self.root.with_name("QuickBooks Production"),
                                           WALLET_ROOT=self.root.with_name("Apple Wallet")))
        self.vault = FakeVault()
        self.helper = stack.enter_context(patch.object(storage, "KeychainVault", return_value=self.vault))
        self.calls = stack.enter_context(patch.object(installer.shared.subprocess, "run",
                                                      side_effect=self.simulate))
        stack.enter_context(patch.object(installer, "print", create=True))
        self.loaded = False

    def simulate(self, args, **kwargs):
        if args[0] == "/usr/bin/xcrun":
            rendered = Path(args[3]).read_text()
            self.assertIn(f'let service = "{installer.LABEL}"', rendered)
            self.assertIn('let binding = Data((service + ".state.v1").utf8)', rendered)
            self.assertIn("kSecAttrService as String: service", rendered)
            self.assertNotIn("quickbooks", rendered.lower())
            self.assertNotIn("wallet", rendered.lower())
            Path(args[-1]).write_bytes(b"synthetic helper")
        elif args[:2] == ["/bin/launchctl", "print"]:
            self.assertTrue(args[2].endswith("/" + installer.LABEL))
            return Mock(returncode=0 if self.loaded else 1)
        elif args[:2] == ["/bin/launchctl", "bootstrap"]:
            self.assertEqual(args[-1], self.agent)
            self.assertFalse(self.loaded)
            self.assertEqual({p.name for p in self.worker.iterdir()}, set(installer.RUNTIME))
            self.loaded = True
        else:
            self.assertEqual(args[:2], ["/usr/bin/codesign", "--verify"])
        return Mock(returncode=0)

    def test_register_then_update_preserving_encrypted_data_and_other_workers(self):
        installer.install()
        self.assertTrue(self.loaded)
        self.helper.assert_called_once_with(self.root / "vault")
        self.assertFalse((self.root / "state.aesgcm").exists())
        self.assertEqual({p.name for p in self.worker.iterdir()},
                         {"__init__.py", "storage.py", "plaid_source.py", "plaid_compare.py",
                          "plaid_worker.py", "plaid_recovery.py", "plaid_monarch.js",
                          "monarch_mcp.py", "monarch_local.py", "monarch_reference.py"})
        config = plistlib.loads(self.agent.read_bytes())
        self.assertEqual(config["Label"], "com.homehomehooray.financial-compass.plaid")
        self.assertEqual(config["ProgramArguments"], ["/opt/homebrew/bin/python3", "-I", "-B",
                                                      str(self.worker / "plaid_worker.py"), "scheduled"])
        self.assertEqual(config["StartCalendarInterval"], [{"Minute": m} for m in (0, 15, 30, 45)])
        self.assertTrue(config["RunAtLoad"])
        self.assertEqual(config["Umask"], 0o077)
        self.assertNotIn("StandardOutPath", config)
        self.assertNotIn("StandardErrorPath", config)
        store = storage.PlaidStore(self.root, self.vault)
        data = {"format": "plaid-v1", "synthetic": "private fixture"}
        with store.locked():
            store.save(data)
            self.assertEqual(store.path.stat().st_mode & 0o777, 0o600)
            self.assertNotIn(b"private fixture", store.path.read_bytes())
            with self.assertRaises(storage.Busy):
                installer.install()
        self.calls.reset_mock()
        (self.source / "plaid_worker.py").write_text("# updated\n")
        installer.install()
        self.assertEqual([c.args[0][1] for c in self.calls.call_args_list], ["print", "print"])
        self.assertEqual((self.worker / "plaid_worker.py").read_text(), "# updated\n")
        self.assertEqual(self.vault.initializations, 1)
        self.assertEqual(store.load(), data)
        self.assertEqual(list(self.root.parent.iterdir()), [self.root])
        self.assertEqual(list(self.agent.parent.iterdir()), [self.agent])

    def test_unmanaged_agent_and_unexpected_configuration(self):
        self.loaded = True
        with self.assertRaises(SystemExit):
            installer.install()
        conflict = plistlib.dumps({"Label": installer.LABEL, "ProgramArguments": ["other"]})
        self.agent.write_bytes(conflict)
        with self.assertRaises(SystemExit):
            installer.install()
        self.assertEqual(self.agent.read_bytes(), conflict)
        self.assertFalse(self.root.exists())
        self.assertEqual(self.vault.initializations, 0)

    def test_wrong_store_or_changed_helper_never_overwrites_state(self):
        installer.install()
        store = storage.PlaidStore(self.root, self.vault)
        with store.locked():
            with self.assertRaises(storage.StorageError):
                store.save({"format": storage.WalletStore.record_format})
            store.save({"format": store.record_format})
        sealed = store.path.read_bytes()
        (self.root / "vault").write_bytes(b"replacement")
        with self.assertRaises(SystemExit):
            installer.install()
        self.assertEqual(store.path.read_bytes(), sealed)
        self.assertEqual(self.vault.initializations, 1)

    def test_broken_source_and_unsafe_target_abort_before_registration(self):
        path = self.source / "plaid_compare.py"
        path.write_text("invalid worker source!")
        with self.assertRaises(SyntaxError):
            installer.install()
        self.assertFalse(self.root.exists())
        path.write_text("# valid\n")
        self.root.parent.mkdir(mode=0o700)
        self.root.mkdir(mode=0o700)
        self.worker.mkdir(mode=0o700)
        (self.worker / path.name).symlink_to(path)
        with self.assertRaises(storage.StorageError):
            installer.install()
        self.assertFalse(self.loaded)
        self.assertFalse(self.agent.exists())
        self.assertEqual(self.vault.initializations, 0)
