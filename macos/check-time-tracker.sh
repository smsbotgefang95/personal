#!/bin/bash
# Local Mac build. No installation, login registration, or connection to the live service.
set -euo pipefail
cd "$(dirname "$0")/.."
plutil -lint macos/TimeTrackerMac.xcodeproj/project.pbxproj macos/TimeTracker/Info.plist
bash -n deploy.sh
work="$(mktemp -d "${TMPDIR:-/tmp}/TimeTrackerMac.XXXXXXXX")"
swiftc macos/TimeTracker/BreakClock.swift macos/Tests/BreakClockTests.swift -o "$work/break-tests"
"$work/break-tests"
swiftc macos/TimeTracker/ActivitySearchRank.swift macos/Tests/ActivitySearchTests.swift -o "$work/search-tests"
"$work/search-tests"
swiftc macos/TimeTracker/MenuBarTimer.swift macos/Tests/MenuBarTimerTests.swift -o "$work/menu-bar-tests"
"$work/menu-bar-tests"
xcodebuild -quiet -project macos/TimeTrackerMac.xcodeproj -scheme TimeTrackerMac \
    -configuration Release -destination "platform=macOS,arch=$(uname -m)" \
    -derivedDataPath "$work" CODE_SIGNING_ALLOWED=NO build
bundle="$work/Build/Products/Release/Time Tracker.app"
test -x "$bundle/Contents/MacOS/Time Tracker"
test -s "$bundle/Contents/Resources/TimeTracker.icns"
test "$(plutil -extract LSUIElement raw "$bundle/Contents/Info.plist")" = false
test "$(plutil -extract CFBundleIdentifier raw "$bundle/Contents/Info.plist")" = com.homehomehooray.personal.TimeTrackerMac
codesign --force --options runtime --timestamp=none --sign "${MAC_SIGN_IDENTITY:--}" "$bundle"
codesign --verify --strict --verbose "$bundle"
printf 'Verified %s\n' "$bundle"
