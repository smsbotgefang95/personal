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
    def test_full_coverage_follows_actual_relaunch(self):
        check = installer['coverage']
        check([i/2 for i in range(41)], [0, 1, 3, 18], 20, 15)
        with self.assertRaisesRegex(RuntimeError, 'Insufficient'):
            check([i/2 for i in range(35)], [0, 1, 3, 7], 7.42, 5)
        with self.assertRaisesRegex(RuntimeError, 'Insufficient'):
            check([i/2 for i in range(35)], [0, 1, 3, 17], 18, 13)

    def test_capture_must_cover_both_streams(self):
        for stamps,frames in [([0,1,2,5,6,7],[0,1]), ([0,1,2],[]),
                              ([0,1,2,3,4,5,6,7],[3,4,5])]:
            with self.subTest(stamps=stamps,frames=frames), self.assertRaises(RuntimeError):
                installer['coverage'](stamps,frames,8,2)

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

    def test_magnified_tile_moves_across_capture(self):
        from PIL import ImageDraw
        region = installer['dock_region']
        self.assertEqual(region(1512, 982, 1047), '647,790,800,192')
        self.assertEqual(region(1512, 982, 35), '0,790,800,192')
        self.assertEqual(region(1512, 982, 1450), '712,790,800,192')
        for side, center, top in [(76, 800, 288), (120, 494, 244), (188, 106, 176),
                                  (252, 1400, 112), (96, 1010, 268), (83, 1094, 221)]:
            frame = detector.Image.new('RGB', (1600, 384), '#273646')
            icon = detector.source.resize((side, side))
            frame.paste(icon, (center - side // 2, top), icon)
            for fx, fy in [(.23, .22), (.46, .66), (.67, .38), (.23, .56)]:
                hovered = frame.copy()
                x, y = center + int((fx - .5) * side), top + int(fy * side)
                ImageDraw.Draw(hovered).polygon(
                    [(x, y), (x, y + 26), (x + 6, y + 20), (x + 12, y + 30), (x + 16, y + 28),
                     (x + 11, y + 18), (x + 20, y + 18)], fill='black', outline='white', width=2)
                self.assertTrue(detector.visible(hovered), (side, fx, fy))

    def test_follow_bounce_jump_and_clipping(self):
        def sample(left, top):
            frame = detector.Image.new('RGBA', (1600, 384), '#202c30')
            frame.paste(detector.source, (left, top), detector.source)
            return frame

        box = None
        for x, y in [(715, 228), (715, 228), (715, 175), (331, 208), (1200, 228)]:
            box = detector.track(sample(x, y), box)
            self.assertIsNotNone(box)
            self.assertAlmostEqual((box[0]+box[2])/2, x+64, delta=6)
        self.assertIsNone(detector.track(sample(-90, 228), box))

    def test_stills_recheck_artwork_without_repeated_full_search(self):
        from unittest.mock import patch
        good = detector.Image.new('RGB', (800, 192), '#222')
        good.paste(detector.source, (312, 30), detector.source)
        with TemporaryDirectory() as tmp:
            path = Path(tmp)
            good.save(path/'good.png')
            detector.Image.new('RGB',good.size,'#222').save(path/'bad.png')
            with patch.object(detector,'decode',return_value=[(0,good),(1,None)]), \
                 patch.object(detector,'locate',wraps=detector.locate) as locate:
                detector.review(path, [path/'good.png']*8)
                self.assertEqual(locate.call_count,2)
            with patch.object(detector,'decode',return_value=[(0,good),(1,None)]):
                with self.assertRaisesRegex(RuntimeError, 'bad.png'):
                    detector.review(path,[path/'good.png',path/'bad.png',path/'good.png'])

    def test_single_missing_frame_is_never_skipped(self):
        from unittest.mock import patch
        frame = detector.Image.new('RGB', (800, 192), '#222')
        frame.paste(detector.source, (412, 32), detector.source)
        missing = detector.Image.new('RGB', frame.size, '#222')
        stream = [(0, frame), (.01, missing), (.02, frame), (1, None)]
        with TemporaryDirectory() as tmp, patch.object(detector, 'decode', return_value=stream):
            with self.assertRaisesRegex(RuntimeError, 'frame 1 at'):
                detector.review(Path(tmp), [])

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
