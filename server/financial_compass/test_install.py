"""Exercise both installer profiles in a temporary tree with no native actions."""
from contextlib import ExitStack
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest.mock import Mock, patch

from . import install
from .test_sync import FakeVault


class InstallTests(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        tmp = Path(stack.enter_context(tempfile.TemporaryDirectory())).resolve()
        self.root = tmp / "private/QuickBooks Production"
        self.sandbox = tmp / "private/QuickBooks Sandbox"
        self.sandbox.mkdir(parents=True, mode=0o700)
        self.sandbox.parent.chmod(0o700)
        (self.sandbox / "state.aesgcm").write_bytes(b"untouched")
        self.agents = tmp / "agents"
        self.agent = self.agents / (install.PRODUCTION_LABEL + ".plist")
        source = tmp / "src"
        source.mkdir()
        for name in (*install.COMMON, "production.py", "run.py", "relay.py"):
            (source / name).write_text(name)
        (source / "Vault.swift").write_bytes((install.HERE / "Vault.swift").read_bytes())
        stack.enter_context(patch.multiple(install, ROOT=self.sandbox, WORKER=self.sandbox / "financial_compass",
                                           HERE=source, AGENTS=self.agents))
        stack.enter_context(patch.multiple(install.storage, ROOT=self.sandbox, PRODUCTION_ROOT=self.root))
        self.vault = FakeVault()
        # Keep the real store's file checks, replacing all calls to Keychain.
        self.helper = stack.enter_context(patch.object(install.storage, "KeychainVault", return_value=self.vault))
        self.commands = stack.enter_context(patch.object(install.subprocess, "run", side_effect=self.simulate))
        stack.enter_context(patch.object(install, "print", create=True))
        self.loaded = False

    def simulate(self, args, **kwargs):
        if args[0] == "/usr/bin/xcrun":
            source = Path(args[3]).read_bytes()
            self.assertEqual(source, install.vault_source(True))
            Path(args[-1]).write_bytes(b"fake binary")
        elif args[:2] == ["/bin/launchctl", "print"]:
            self.assertTrue(args[2].endswith("/" + install.PRODUCTION_LABEL))
            return Mock(returncode=0 if self.loaded else 1)
        elif args[:2] == ["/bin/launchctl", "bootstrap"]:
            self.assertEqual(args[-1], self.agent)
            self.assertFalse(self.loaded)
            self.loaded = True
        elif args[0] == "python3":
            self.assertEqual(args, ["python3", "-I", "-B", self.root / "financial_compass/production.py", "prepare"])
        else:
            self.assertEqual(args[:2], ["/usr/bin/codesign", "--verify"])
        return Mock(returncode=0)

    def test_production_requires_explicit_flag(self):
        with patch.object(install, "install") as run, patch.object(install.os, "umask"), \
                patch.object(install.os, "getuid", return_value=501), patch.object(install.sys, "platform", "darwin"):
            install.main([])
            self.assertFalse(run.call_args.kwargs["production"])
            install.main(["--production"])
            self.assertTrue(run.call_args.kwargs["production"])

    def test_service_and_authenticated_binding(self):
        original = (install.HERE / "Vault.swift").read_bytes()
        self.assertEqual(install.vault_source(False), original)
        live = install.vault_source(True).decode()
        self.assertNotIn("sandbox", live.lower())
        self.assertIn(f'let service = "{install.PRODUCTION_LABEL}"', live)
        self.assertIn('let binding = Data((service + ".state.v1").utf8)', live)
        self.assertIn("kSecAttrService as String: service", live)
        (install.HERE / "Vault.swift").write_bytes(original.replace(b".state.v1", b".state.v2"))
        with self.assertRaises(SystemExit):
            install.vault_source(True)

    def test_reinstall_reuses_matching_helper_and_agent(self):
        install.install("python3", production=True)
        self.helper.assert_called_once_with(self.root / "vault")
        worker = self.root / "financial_compass"
        self.assertEqual({p.name for p in worker.iterdir()}, {*install.COMMON, "production.py"})
        self.assertEqual(plistlib.loads(self.agent.read_bytes()), install.launch_config("python3", production=True))
        self.commands.reset_mock()
        install.install("python3", production=True)
        self.assertEqual([c.args[0][1] for c in self.commands.call_args_list], ["print", "-I", "print"])
        self.assertEqual((self.sandbox / "state.aesgcm").read_bytes(), b"untouched")
        self.assertEqual(list(self.agents.iterdir()), [self.agent])
        (self.root / "vault").write_bytes(b"unexpected replacement")
        with self.assertRaises(SystemExit):
            install.install("python3", production=True)

    def test_unmanaged_job_and_mismatched_plist_are_never_replaced(self):
        self.loaded = True
        with self.assertRaises(SystemExit):
            install.install("python3", production=True)
        conflicting = plistlib.dumps({"Label": install.PRODUCTION_LABEL, "ProgramArguments": ["other"]})
        self.agent.write_bytes(conflicting)
        with self.assertRaises(SystemExit):
            install.install("python3", production=True)
        self.assertEqual(self.agent.read_bytes(), conflicting)
        self.assertFalse(self.root.exists())
        self.helper.assert_not_called()


if __name__ == "__main__":
    unittest.main()
