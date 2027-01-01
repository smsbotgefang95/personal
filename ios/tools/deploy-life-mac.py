#!/usr/bin/env python3
"""Install an already built, published Life Compass Mac release under Dock capture."""
import argparse
import ctypes
import os
import plistlib
import re
import subprocess as sp
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from threading import Event
from pathlib import Path

sys.dont_write_bytecode = True
from life_dock import Image, locate, visible, review

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parents[1]
APP = Path('/Applications/Life Compass.app')
BUNDLE = 'com.homehomehooray.personal.LifeEvents'
URL = APP.as_uri() + '/'
LS = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'
QUEUE = Path.home() / '.codex/build-queue/queue'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def run(*args, **kwargs):
    return sp.check_output(args, **kwargs).decode().strip()


def pins(items):
    matches = []
    for i, tile in enumerate(items):
        data = tile.get('tile-data', {})
        url = data.get('file-data', {}).get('_CFURLString')
        bundle = data.get('bundle-identifier')
        if url == URL or bundle == BUNDLE:
            require(url == URL and bundle == BUNDLE, 'Ambiguous Life Compass shortcut')
            matches.append(i)
    require(len(matches) <= 1, 'Duplicate Life Compass shortcuts')
    return matches[0] if matches else None


def dock(folder, preview):
    backup = folder / 'dock.plist'
    run('defaults', 'export', 'com.apple.dock', backup)
    before = plistlib.loads(backup.read_bytes())['persistent-apps']
    index = pins(before)
    if index is None:
        print('Unpinned. Leaving Dock preferences untouched.')
        return False
    run('osascript', '-l', 'JavaScript', TOOLS / 'refresh-life-dock.js',
        backup, str(index), 'preview' if preview else 'refresh')
    if not preview:
        run('killall', '-HUP', '-u', run('id', '-un'), 'Dock')
        time.sleep(4)
    after = plistlib.loads(sp.check_output(['defaults', 'export', 'com.apple.dock', '-']))
    current = after['persistent-apps']
    def order(entries):
        return [t.get('tile-data', {}).get('file-data', {}).get('_CFURLString', t.get('GUID'))
                for t in entries]
    require(order(current) == order(before), 'Dock order changed. Check private backup.')
    require(current[index]['tile-data']['file-label'] == 'Life Compass', 'Pin moved')
    return True


def identity(app):
    info = plistlib.loads((app / 'Contents/Info.plist').read_bytes())
    require(info['CFBundleIdentifier'] == BUNDLE, 'Wrong application')
    return info['CFBundleShortVersionString'], int(info['CFBundleVersion'])


def release(candidate):
    run('git', 'fetch', 'origin', 'main')
    commit = run('git', 'rev-parse', 'HEAD')
    require(commit == run('git', 'rev-parse', 'origin/main'), 'GitHub main moved')
    require(not run('git', 'status', '--porcelain'), 'Use a clean release checkout')
    run(TOOLS / 'check-life-events-icon.sh', ROOT)
    project = (ROOT / 'ios/LifeEvents.xcodeproj/project.pbxproj').read_text()
    version, build = identity(candidate)
    for key, value in [('MARKETING_VERSION', version), ('CURRENT_PROJECT_VERSION', str(build))]:
        require(set(re.findall(r'\b' + key + r' = ([^;]+);', project)) == {value},
                'Candidate does not match published project')
    run('codesign', '--verify', '--strict', '-R',
        '=anchor apple generic and identifier "' + BUNDLE +
        '" and certificate leaf[subject.OU] = "MFXH6TW4WT"', candidate)
    resources = candidate / 'Contents/Resources'
    info = plistlib.loads((candidate / 'Contents/Info.plist').read_bytes())
    require(info.get('CFBundleIconName') == 'PinkBow' and
            info.get('CFBundleIconFile', '').removesuffix('.icns') == 'PinkBow' and
            not (resources / 'AppIcon.icns').exists(), 'Unexpected candidate artwork')
    icns = resources / 'PinkBow.icns'
    require(icns.read_bytes() == (APP / 'Contents/Resources/PinkBow.icns').read_bytes(),
            'Compiled artwork changed. Review before replacement.')
    print('Verified', commit, version, build, flush=True)


def running():
    return sp.run(['pgrep', '-fx', str(APP / 'Contents/MacOS/Life Compass')],
                  stdout=sp.DEVNULL, check=False).returncode == 0


def exchange(staged):
    libc = ctypes.CDLL(None, use_errno=True)
    # Darwin AT_FDCWD and RENAME_SWAP. Leave the previous signed app for rollback.
    if libc.renameatx_np(-2, os.fsencode(APP), -2, os.fsencode(staged), 2):
        code = ctypes.get_errno()
        raise OSError(code, os.strerror(code))


def shot(region, path):
    sp.run(['screencapture', '-x', '-R' + region, path], check=True, timeout=8)
    require(path.is_file(), 'Screen recording permission required')


def dock_region(width, height, center):
    # The initial position may itself be magnified. Allow for displacement
    # to either side of the resting position plus the launch bounce.
    span = min(width, 800)
    depth = min(height, 192)
    left = max(0, min(width - span, center - span // 2))
    return f'{left},{height-depth},{span},{depth}'


def detect_region(folder):
    """Find the approved tile on a bottom Dock, keeping only the cropped evidence."""
    screen = run('osascript', '-l', 'JavaScript', '-e',
                 'ObjC.import("AppKit"); let s=$.NSScreen.screens.firstObject; '
                 '[s.frame.size.width,s.frame.size.height].join(",")')
    width, height = map(int, screen.split(','))
    strip = folder / 'locate.png'
    try:
        shot(f'0,{height-192},{width},192', strip)
        with Image.open(strip) as image:
            scale = image.width / width
            score, box = locate(image)
            require(score <= 29, 'Cannot locate Pink Bow. Check Dock visibility or pass --region.')
            center = round((box[0] + box[2]) / (2 * scale))
            return dock_region(width, height, center)
    finally:
        strip.unlink(missing_ok=True)


def samples(region, folder, start, stop):
    stamps = []
    while not stop.is_set() and time.monotonic() - start < 70:
        path = folder / f'still-{len(stamps):04}.png'
        shot(region, path)
        stamps.append(time.monotonic() - start)
        time.sleep(.06)
    return stamps


@contextmanager
def recording(folder, region):
    with sp.Popen(['swift', TOOLS / 'DockCapture.swift', region], cwd=folder) as video:
        try:
            deadline = time.monotonic() + 20
            while not (folder / 'recording.started').exists():
                require(video.poll() is None and time.monotonic() < deadline,
                        'Dock video did not start. Check Screen Recording permission.')
                time.sleep(.05)
            yield video
        finally:
            (folder / 'recording.stop').touch()
            try:
                result = video.wait(timeout=15)
            except sp.TimeoutExpired:
                video.kill()
                raise
        require(result == 0 and (folder / 'recording.finished').is_file(),
                'Dock recorder did not finish cleanly')


def coverage(stamps, frames, duration, reopened):
    require(len(stamps) >= 3 and len(frames) > 0, 'Missing Dock evidence')
    points = sorted(stamps + frames)
    gap = max(b - a for a, b in zip(points, points[1:]))
    print(f'Video {duration:.2f}s, relaunch at {reopened:.2f}s, last still '
          f'{stamps[-1]:.2f}s, largest combined sample gap {gap:.2f}s')
    require(stamps[0] < 2 and frames[0] < 2 and gap < 1.5
            and min(duration, stamps[-1]) >= reopened + 5, 'Insufficient recording coverage')


def capture(folder, region, staged, original):
    shot(region, folder / 'before.png')
    require(visible(Image.open(folder / 'before.png')), 'Pink Bow not visible before quit')
    stop = Event()
    with recording(folder, region) as video, ThreadPoolExecutor(max_workers=1) as pool:
        start = time.monotonic()
        stills = pool.submit(samples, region, folder, start, stop)
        try:
            time.sleep(2)
            require(video.poll() is None and not stills.done() and (folder / 'still-0000.png').exists(),
                    'Capture failed to start')
            with Image.open(folder / 'still-0000.png') as first:
                require(visible(first), 'Dock not visible during capture')
            if staged:
                require(running() and identity(APP) == original, 'Installation changed before quit')
                require(video.poll() is None and not stills.done(), 'Recorder stopped before quit')
                run('osascript', '-e', f'tell application id "{BUNDLE}" to quit', timeout=10)
                for _ in range(40):
                    if not running():
                        break
                    time.sleep(.1)
                require(not running(), 'Quit cancelled or timed out')
                try:
                    time.sleep(.7)
                    require(identity(APP) == original and not running(), 'Concurrent installation')
                    exchange(staged)
                    run(LS, '-f', APP)
                finally:
                    run('open', APP)
                for _ in range(100):
                    if running():
                        break
                    time.sleep(.1)
                require(running(), 'Life Compass did not relaunch')
            reopened = time.monotonic() - start
            # Keep both streams active beyond five seconds from actual process startup.
            time.sleep(6.5)
            require(video.poll() is None and not stills.done(), 'Dock capture stopped early')
        finally:
            stop.set()
        stamps = stills.result()
    shot(region, folder / 'after.png')
    frames = []
    duration = review(folder, sorted(folder.glob('still-*.png')), frames)
    coverage(stamps, frames, duration, reopened)
    require(running() and visible(Image.open(folder / 'after.png')), 'Final Dock check failed')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--region', help='Dock tile x,y,width,height in screen points')
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--preview', action='store_true', help='Read-only pin and capture rehearsal')
    action.add_argument('--install', type=Path, help='Signed Life Compass.app')
    parser.add_argument('--retry', action='store_true', help='Repeat only an identical signed install')
    args = parser.parse_args()
    require(not args.retry or args.install, '--retry requires --install')
    if args.region:
        require(re.fullmatch(r'-?\d+,-?\d+,\d+,\d+', args.region), 'Invalid Dock region')
        w, h = map(int, args.region.split(',')[2:])
        require(32 <= w <= 800 and 32 <= h <= 240, 'Limit recording to the Dock tile')
    if not os.getenv('CODEX_QUEUE_JOB'):
        os.execv(QUEUE, [str(QUEUE), 'visual-run', 'Life Compass Dock verification',
                         sys.executable, '-B', *sys.argv])
    if args.install:
        args.install = args.install.resolve()
    os.chdir(ROOT)
    os.umask(0o077)
    require(int(run('sw_vers', '-productVersion').split('.')[0]) >= 15,
            'Dock recording requires macOS 15 or later')
    require(running(), 'Open the installed Life Compass before updating')
    original = identity(APP)
    folder = Path(tempfile.mkdtemp(prefix='life-dock-'))
    print('Private Dock backup and recording:', folder, flush=True)
    staged = None
    if args.install:
        candidate = args.install
        require(candidate != APP, 'Supply the signed build product')
        if args.retry:
            require(identity(candidate) == original, 'Retry version changed')
            run('diff', '-qr', APP, candidate)
        else:
            require(identity(candidate)[1] > original[1], 'Expected a newer build')
        release(candidate)
        staged = Path(tempfile.mkdtemp(prefix='.LifeCompass.', dir=APP.parent)) / APP.name
        print('Exchange and rollback path:', staged, flush=True)
        run('ditto', candidate, staged)
        release(staged)
    else:
        run(TOOLS / 'check-life-events-icon.sh', ROOT)
    region = args.region or detect_region(folder)
    shot(region, folder / 'initial.png')
    require(visible(Image.open(folder / 'initial.png')), 'Cannot confirm initial Dock artwork')
    pinned = dock(folder, args.preview)
    require(pinned or args.preview, 'Unpinned Dock tile. Use supervised verification without adding a pin.')
    if staged:
        release(staged)
    capture(folder, region, staged, original)
    if staged:
        require(identity(APP) == identity(candidate), 'Installed version mismatch')
        release(APP)
        print('Installed and verified Pink Bow throughout replacement')
    else:
        print('Preview passed. No installation or shortcut change.')


if __name__ == '__main__':
    main()
