"""Compare visible Dock tiles with the approved, checksum-verified Pink Bow."""
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

ART = Path(__file__).resolve().parents[1] / 'LifeEvents/Assets.xcassets/PinkBow.appiconset/Mac-128-1.png'
source = Image.open(ART)
reference = source.crop(source.getbbox()).convert('RGB').resize((24, 24))
# Ignore rounded corners, shadows and the running indicator.
mask = Image.new('L', (24, 24))
mask.paste(255, (2, 2, 22, 22))


def locate(image):
    """Find yellow cheek pixels, then compare the entire face including bow and goggles."""
    rgb = image.convert('RGB')
    w, h = rgb.size
    tiny = rgb.resize((max(1, w // 4), max(1, h // 4)))
    candidates = []
    for y in range(tiny.height):
        start = None
        for x in range(tiny.width + 1):
            r, g, b = tiny.getpixel((x, y)) if x < tiny.width else (0, 0, 0)
            if r > 180 and g > 125 and b < 115 and r > g:
                if start is None:
                    start = x
            elif start is not None:
                if x - start >= 4:
                    candidates.append((x - start, start + x, y))
                start = None
    best = (999, None)
    for length, middle, row in sorted(candidates, reverse=True)[:12]:
        for factor in (1, 1.1, 1.25, 1.4):
            side = round(length * 4 * factor)
            for offset in (.72, .78, .84):
                left = round(middle * 2 - side / 2)
                top = round(row * 4 + 2 - offset * side)
                box = left, top, left + side, top + side
                if left < 0 or top < 0 or box[2] > w or box[3] > h:
                    continue
                diff = ImageChops.difference(rgb.crop(box).resize(reference.size), reference)
                error = sum(ImageStat.Stat(diff, mask).mean) / 3
                if error < best[0]:
                    best = error, box
    # Refine the coarse estimate at native resolution for bouncing/scaled tiles.
    if best[0] < 46:
        for step in (4, 2, 1):
            x, y, right, _ = best[1]
            for dx in (-step, 0, step):
                for dy in (-step, 0, step):
                    for ds in (-step, 0, step):
                        size = right - x + ds
                        box = x + dx, y + dy, x + dx + size, y + dy + size
                        diff = ImageChops.difference(rgb.crop(box).resize(reference.size), reference)
                        error = sum(ImageStat.Stat(diff, mask).mean) / 3
                        if error < best[0]:
                            best = error, box
    return best


def visible(image):
    # Reject uncertain matches. A failed match alone cannot identify the old icon.
    return locate(image)[0] <= 29


def review(folder, stills, timestamps=None):
    """Decode all samples. Preserve the movie and mismatches, discard raw buffer."""
    import subprocess
    data = folder / 'pixels'
    data.touch(exist_ok=False)
    failures = []
    try:
        lines = subprocess.check_output(
            ['swift', '-suppress-warnings', Path(__file__).with_name('DockFrames.swift')],
            cwd=folder, text=True, timeout=120).splitlines()
        label, duration = lines.pop().split()
        if label != 'duration' or not lines:
            raise RuntimeError('Missing video metadata')
        last_box = None
        with data.open('rb') as raw:
            for number, line in enumerate(lines):
                index, timestamp, width, height, stride = line.split()
                if int(index) != number:
                    raise RuntimeError('Skipped video frame')
                frame = Image.frombytes('RGBA', (int(width), int(height)),
                                        raw.read(int(stride) * int(height)), 'raw', 'BGRA', int(stride))
                if timestamps is not None:
                    timestamps.append(float(timestamp))
                # Compare every frame. Search again only when the tile moves.
                if last_box:
                    crop = frame.crop(last_box).convert('RGB').resize(reference.size)
                    diff = ImageChops.difference(crop, reference)
                    if sum(ImageStat.Stat(diff, mask).mean) / 3 <= 22:
                        continue
                score, last_box = locate(frame)
                if score > 29:
                    last_box = None
                    if not failures:
                        frame.save(folder / 'first-mismatch.png')
                    failures.append(f'frame {index} at {timestamp}s')
    finally:
        data.unlink(missing_ok=True)
    for path in stills:
        with Image.open(path) as image:
            if not visible(image):
                failures.append(path.name)
    print(f'Checked {len(lines)} video frames and {len(stills)} screenshots')
    if failures:
        raise RuntimeError(f'Pink Bow missing or obscured in {len(failures)} samples. First: {failures[0]}')
    return float(duration)
