#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
plutil -lint ios/TimeTracker.xcodeproj/project.pbxproj
plutil -lint ios/TimeTracker/Info.plist ios/TimeTrackerWidgets/Info.plist ios/TimeTrackerShared/TimeTracker.entitlements
bash -n deploy.sh
python3 scripts/test-time-tracker.py
python3 scripts/test-time-history.py
node scripts/test-time-analysis-day-audit.js
node scripts/test-time-analysis-past-entries.js
node scripts/test-time-analysis-tracker-sync.js
work="$(mktemp -d "${TMPDIR:-/tmp}/time-tracker.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
    ios/TimeTrackerShared/TrackerSurface.swift ios/TimeTracker/HistoryModel.swift \
    ios/TimeTracker/Tracker{Model,Transport,Store}.swift \
    ios/TimeTracker/ActivitySearch.swift macos/TimeTracker/ActivitySearchRank.swift \
    ios/TimeTrackerWidgets/IslandTaskLabel.swift \
    ios/Tests/TimeTrackerTests.swift -o "$work/tracker-tests"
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

def run_tests(*args):
    with api.ThreadingHTTPServer(("127.0.0.1", 0), TestHandler) as httpd:
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            subprocess.run([str(root / "tracker-tests"), str(httpd.server_port), *args], check=True, timeout=60)
        finally:
            httpd.shutdown()
    return json.loads(api.TIME_ENTRIES_DATA_PATH.read_text())

saved = run_tests()
assert saved["activeEntry"] is None
manual = [row for row in saved["entries"] if row["id"].startswith("manual-")]
assert len(manual) == 1 and manual[0]["listId"] == "Personal" and manual[0]["durationMs"] == 3000000
last, latest, first = [row for row in saved["entries"] if not row["id"].startswith("manual-")]
assert last["listId"] == "Business" and last["stop"]
assert latest["listId"] == "Personal" and first["listId"] == "Business"
assert latest["start"] == first["stop"]
print("Verified the contiguous switch and the cold-start interval in the temporary website store.")

created = run_tests("--add-tasks")
assert created["activeEntry"] is None
rows = {row["id"]: row for row in created["entries"]}
for original in saved["entries"]:
    assert rows.pop(original["id"]) == original
assert len(rows) == 3
intervals = {row["taskName"]: row for row in rows.values()}
assert intervals["📖 Read"]["stop"] == intervals["Review schedule"]["start"]
assert intervals["Review schedule"]["stop"] == intervals["Write notes"]["start"]
overrides = created["taskOverrides"]
assert len(overrides) == 5 and all(task["privateTask"] and task["status"] == "todo" for task in overrides.values())
scheduled = [task for task in overrides.values() if task["dueDate"]]
assert len(scheduled) == 1 and scheduled[0]["taskName"] == "🪴 Water plants"
assert scheduled[0]["dueDate"] == "2031-03-09" and scheduled[0]["dueDateManaged"]
print("Verified saved tasks, original history and exact switch boundaries in the temporary store.")
PY

if [[ "${1:-}" != "--models-only" ]]; then
    xcodebuild -quiet -project ios/TimeTracker.xcodeproj -scheme TimeTracker -configuration Debug \
        -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/build" CODE_SIGNING_ALLOWED=NO build
    bundle="$work/build/Build/Products/Debug-iphonesimulator/TimeTracker.app"
    test -x "$bundle/TimeTracker"
    test -s "$bundle/Assets.car"
    extension="$bundle/PlugIns/TimeTrackerWidgets.appex"
    test -x "$extension/TimeTrackerWidgets"
    test "$(plutil -extract NSSupportsLiveActivities raw "$bundle/Info.plist")" = true
    test "$(plutil -extract NSExtension.NSExtensionPointIdentifier raw "$extension/Info.plist")" = com.apple.widgetkit-extension
    echo "Time Tracker app and embedded widget simulator build passed"
fi
