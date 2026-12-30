"""Offline regressions. No changes to applications, preferences, or screen state."""
import runpy
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

sys.dont_write_bytecode = True
import life_dock as detector

installer = runpy.run_path(str(Path(__file__).with_name('deploy-life-mac.py')))
pins = installer['pins']
pin = {'tile-data': {'bundle-identifier': installer['BUNDLE'],
                     'file-data': {'_CFURLString': installer['URL']}}}


class DockTests(unittest.TestCase):
    def test_pin(self):
        self.assertIsNone(pins([{}]))
        self.assertEqual(pins([{}, pin, {}]), 1)
        with self.assertRaises(RuntimeError):
            pins([pin, pin])
        with self.assertRaises(RuntimeError):
            pins([{'tile-data': {'bundle-identifier': installer['BUNDLE']}}])

    def test_bouncing_icon(self):
        for side, y in [(64, 70), (76, 30), (96, 12)]:
            frame = detector.Image.new('RGB', (320, 208), '#273646')
            icon = detector.source.resize((side, side))
            frame.paste(icon, (106, y), icon)
            self.assertTrue(detector.visible(frame), (side, detector.locate(frame)))

    def test_missing_and_unrelated(self):
        for color in ['black', 'white', '#ffce00']:
            self.assertFalse(detector.visible(detector.Image.new('RGB', (320, 208), color)))

    def test_exchange(self):
        # Use only disposable directories, including the simulated rollback copy.
        with TemporaryDirectory() as tmp:
            app = Path(tmp) / 'installed'
            candidate = Path(tmp) / 'candidate'
            app.mkdir()
            candidate.mkdir()
            (app / 'old').touch()
            (candidate / 'new').touch()
            exchange = installer['exchange']
            exchange.__globals__['APP'] = app
            exchange(candidate)
            self.assertTrue((app / 'new').exists())
            self.assertTrue((candidate / 'old').exists())


if __name__ == '__main__':
    unittest.main()
