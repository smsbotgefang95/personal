"""Publish fingerprints of public pages and their directly linked local code."""
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import sys
import tempfile
from urllib.parse import urlsplit


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script":
            url = attrs.get("src")
        elif tag == "link" and attrs.get("rel") == "stylesheet":
            url = attrs.get("href")
        else:
            return
        if url:
            parsed = urlsplit(url)
            if not parsed.netloc and not parsed.scheme and parsed.path.endswith((".js", ".css")):
                self.paths.add(parsed.path.lstrip("/"))


def publish(root):
    def digest(name):
        path = (root / name).resolve()
        path.relative_to(root)
        return hashlib.sha256(path.read_bytes()).hexdigest()

    pages = {}
    for page in sorted(root.glob("*.html")):
        html = page.read_text(encoding="utf-8")
        if 'src="assets/site-update.js?' not in html:
            continue
        parser = Assets()
        parser.feed(html)
        pages[page.name] = {name: digest(name) for name in sorted(parser.paths | {page.name})}
    with tempfile.NamedTemporaryFile(mode="w", dir=root, delete=False) as out:
        json.dump(pages, out, sort_keys=True)
    os.chmod(out.name, 0o644)
    os.replace(out.name, root / "site-revisions.json")


if __name__ == "__main__":
    publish(Path(sys.argv[1]).resolve())
