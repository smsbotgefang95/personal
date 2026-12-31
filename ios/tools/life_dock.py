"""Compare visible Dock tiles with the approved, checksum-verified Pink Bow."""
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

ART = Path(__file__).resolve().parents[1] / 'LifeEvents/Assets.xcassets/PinkBow.appiconset/Mac-128-1.png'
source = Image.open(ART)
reference = source.crop(source.getbbox()).convert('RGB').resize((24, 24))
# Ignore rounded corners, shadows and the running indicator.
mask = Image.new('L', (24, 24))
mask.paste(255, (2, 2, 22, 22))


def match_error(rgb, box):
    """Use the whole tile, allowing a small foreground pointer over the artwork."""
    crop = rgb.crop(box).convert('RGB').resize(reference.size, Image.Resampling.BILINEAR)
    diff = ImageChops.difference(crop, reference)
    return sum(ImageStat.Stat(diff, mask).mean) / 3


def candidates(rgb):
    """Vote for tile centers at multiple scales, even when the cursor splits a color."""
    small = rgb.reduce(4)
    r, g, b = small.split()

    def above(channel, threshold):
        return channel.point(lambda value: int(value > threshold))

    yellow = ImageChops.darker(above(r, 170), above(ImageChops.subtract(g, b), 55))
    pink = ImageChops.darker(above(ImageChops.subtract(r, g), 45),
                             above(ImageChops.subtract(b, g), 4))
    blue = above(ImageChops.subtract(b, r), 32)
    # Sample multiple independent landmarks. Votes only propose boxes, never
    # authorize a frame. A scale-specific whole-image comparison follows.
    landmarks = [(pink, 5, 5), (yellow, 12, 3), (yellow, 6, 17),
                 (yellow, 12, 16), (yellow, 17, 14), (blue, 16, 20)]
    w, h = small.size
    for side in (6, 7, 8, 9, 10, 12, 14, 16, 18, 21, 24, 28, 32, 37, 42, 48, 55, 63, 72):
        if side > min(w, h):
            break
        votes = Image.new('L', (w - side + 1, h - side + 1))
        for channel, x, y in landmarks:
            dx, dy = int(side * (x + .5) / 24), int(side * (y + .5) / 24)
            votes = ImageChops.add(votes, channel.crop((dx, dy, dx + votes.width, dy + votes.height)))
        for minimum in (6, 5, 4):
            bounds = votes.point(lambda value: int(value >= minimum)).getbbox()
            if bounds:
                x, y, right, bottom = bounds
                # Group nearby offsets, keeping distinct matches separate.
                span = max(4, side // 3)
                for left in range(x, right, span):
                    group = votes.crop((left, y, min(right, left + span), bottom))
                    cluster = group.point(lambda value: int(value >= minimum)).getbbox()
                    if cluster:
                        x0, y0, x1, y1 = cluster
                        # Convert the mean top-left offset back to native pixels.
                        cx = 4 * left + 2 * (x0 + x1 + side - 1)
                        cy = 4 * y + 2 * (y0 + y1 + side - 1)
                        yield cx, cy, 4 * side
                break


def locate(image):
    rgb = image.convert('RGB')

    def measure(cx, cy, side):
        x, y = cx - side // 2, cy - side // 2
        if x < 0 or y < 0 or x + side > rgb.width or y + side > rgb.height:
            return 999, None
        box = x, y, x + side, y + side
        return match_error(rgb, box), box

    # A cursor can split the visible artwork into several plausible sizes.
    # Refine alternatives independently so a small patch cannot win by accident.
    ranked = sorted(measure(*candidate) for candidate in candidates(rgb))
    best = 999, None
    for trial in ranked[:6]:
        if trial[0] > 64:
            break
        for ratio in (.08, .04, .02, .01):
            x, y, right, _ = trial[1]
            side = right - x
            step = max(1, round(side * ratio))
            offsets = (-step, 0, step)
            trial = min(measure(x + side // 2 + dx, y + side // 2 + dy, side + ds)
                        for dx in offsets for dy in offsets for ds in offsets)
        best = min(best, trial)
        if best[0] <= 29:
            break
    return best


def track(image, previous):
    """Recheck the artwork, never the position alone, including during bounce."""
    if previous:
        x, y, right, bottom = previous
        if right <= image.width and bottom <= image.height:
            if match_error(image, previous) <= 22:
                return previous
            # A moving tile usually remains close to its last verified position.
            # Search locally first, then reacquire across the full recording.
            pad = right - x
            left, top = max(0, x - pad), max(0, y - pad)
            area = left, top, min(image.width, right + pad), min(image.height, bottom + pad)
            if area != (0, 0, *image.size):
                score, box = locate(image.crop(area))
                if score <= 29:
                    return tuple(v + offset for v, offset in zip(box, (left, top, left, top)))
    score, box = locate(image)
    return box if score <= 29 else None


def visible(image):
    # Reject uncertain matches. A failed match alone cannot identify the old icon.
    return locate(image)[0] <= 29


def decode(folder):
    """Read one full frame at a time. Require a completion record and successful exit."""
    import subprocess
    command = ['swift', '-suppress-warnings', Path(__file__).with_name('DockFrames.swift')]
    with subprocess.Popen(command, cwd=folder, stdout=subprocess.PIPE) as proc:
        raw = proc.stdout
        count = 0
        while header := raw.readline():
            fields = header.split()
            if fields[0] == b'duration' and count and proc.wait(timeout=10) == 0:
                yield float(fields[1]), None
                return
            index, timestamp, width, height, stride = fields
            if int(index) != count:
                raise RuntimeError('Skipped video frame')
            frame = Image.frombytes('RGBA', (int(width), int(height)),
                                    raw.read(int(stride) * int(height)), 'raw', 'BGRA', int(stride))
            yield float(timestamp), frame
            count += 1
    raise RuntimeError('Incomplete Dock recording')


def review(folder, stills, timestamps=None):
    """Check every frame, reacquiring the tile whenever movement changes the match."""
    failures = []
    last_box = None
    for number, (timestamp, frame) in enumerate(decode(folder)):
        if frame is None:
            duration = timestamp
            break
        if timestamps is not None:
            timestamps.append(timestamp)
        last_box = track(frame, last_box)
        if last_box is None:
            if not failures:
                frame.save(folder / 'first-mismatch.png')
            failures.append(f'frame {number} at {timestamp}s')
    # Stills are a separate chronological sequence, possibly at another scale.
    last_box = None
    for path in stills:
        with Image.open(path) as image:
            last_box = track(image, last_box)
            if last_box is None:
                failures.append(path.name)
    print(f'Checked {number} video frames and {len(stills)} screenshots')
    if failures:
        raise RuntimeError(f'Pink Bow missing or obscured in {len(failures)} samples. First: {failures[0]}')
    return duration
