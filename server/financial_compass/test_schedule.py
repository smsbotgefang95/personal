"""Check the generated agent definition. No launchctl or network access."""
import plistlib
from pathlib import Path
import unittest

from .install import LABEL, PRODUCTION_LABEL, ROOT, WORKER, launch_config


class AgentTests(unittest.TestCase):
    def test_user_job_is_isolated_and_contains_no_credentials(self):
        config = plistlib.loads(plistlib.dumps(launch_config(Path("/opt/homebrew/bin/python3"))))
        self.assertEqual(config["Label"], LABEL)
        self.assertEqual(config["ProgramArguments"], [
            "/opt/homebrew/bin/python3", "-I", "-B", str(WORKER / "run.py"), "scheduled"])
        self.assertTrue(WORKER.is_relative_to(ROOT))
        self.assertNotIn("EnvironmentVariables", config)
        self.assertNotIn("StandardOutPath", config)
        self.assertNotIn("StandardErrorPath", config)
        self.assertEqual(config["Umask"], 0o077)

    def test_login_wake_and_retry_checks(self):
        config = launch_config("python3")
        self.assertTrue(config["RunAtLoad"])
        self.assertEqual(config["StartCalendarInterval"], [{"Minute": 0}, {"Minute": 30}])
        self.assertNotIn("KeepAlive", config)

    def test_production_uses_its_own_agent_and_entrypoint(self):
        sandbox = launch_config("python3")
        live = launch_config("python3", production=True)
        self.assertEqual(live["Label"], PRODUCTION_LABEL)
        self.assertNotEqual(live["Label"], sandbox["Label"])
        expected = ROOT.parent / "QuickBooks Production/financial_compass/production.py"
        self.assertEqual(live["ProgramArguments"], ["python3", "-I", "-B", str(expected), "scheduled"])
        self.assertEqual(live["StartCalendarInterval"], sandbox["StartCalendarInterval"])
        self.assertTrue(live["RunAtLoad"])
        self.assertNotIn("EnvironmentVariables", live)
