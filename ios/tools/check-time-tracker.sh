#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
plutil -lint ios/TimeTracker.xcodeproj/project.pbxproj
bash -n deploy.sh
python3 scripts/test-time-tracker.py
node scripts/test-time-analysis-tracker-sync.js
work="$(mktemp -d "${TMPDIR:-/tmp}/time-tracker.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
    ios/TimeTracker/Tracker{Model,Transport,Store}.swift ios/Tests/TimeTrackerTests.swift -o "$work/tracker-tests"
python3 - "$work" <<'PY'
from pathlib import Path
import json, subprocess, sys, threading
from server import vocabulary_api as api

root = Path(sys.argv[1])
api.TIME_ENTRIES_ADMIN_KEY = "test-key"
api.TIME_ENTRIES_DATA_PATH = root / "test-entries.json"
api.TIME_TASK_CATALOG_PATH = root / "test-catalog.json"
api.TIME_TASK_CATALOG_PATH.write_text(json.dumps({"entries": [
    {"listId": group, "listName": group, "taskName": "📖 Read", "taskId": "same"}
    for group in ("Business", "Personal")
]}))

class TestHandler(api.Handler):
    def log_message(self, *args):
        pass

with api.ThreadingHTTPServer(("127.0.0.1", 0), TestHandler) as httpd:
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        subprocess.run([str(root / "tracker-tests"), str(httpd.server_port)], check=True, timeout=60)
    finally:
        httpd.shutdown()
saved = json.loads(api.TIME_ENTRIES_DATA_PATH.read_text())
assert saved["activeEntry"] is None
latest, first = saved["entries"]
assert latest["listId"] == "Personal" and first["listId"] == "Business"
assert latest["start"] == first["stop"]
print("Verified two contiguous records in the temporary website store.")
PY

if [[ "${1:-}" != "--models-only" ]]; then
    xcodebuild -quiet -project ios/TimeTracker.xcodeproj -scheme TimeTracker -configuration Debug \
        -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/build" CODE_SIGNING_ALLOWED=NO build
    bundle="$work/build/Build/Products/Debug-iphonesimulator/TimeTracker.app"
    test -x "$bundle/TimeTracker"
    test -s "$bundle/Assets.car"
    echo "Time Tracker simulator build passed"
fi
