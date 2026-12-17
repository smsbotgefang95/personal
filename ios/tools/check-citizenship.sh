#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
node ios/tools/export-citizenship.mjs --check
node --test ios/Tests/YouTubePlayerTests.cjs
plutil -lint ios/Citizenship.xcodeproj/project.pbxproj ios/Citizenship/Info.plist
work="$(mktemp -d "${TMPDIR:-/tmp}/citizenship-check.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
for suite in StudyContent StudyPlaylist PracticeSession StudyProgress; do
    sources=(ios/Citizenship/StudyContent.swift)
    if [[ "$suite" == StudyProgress ]]; then
        sources+=(ios/Citizenship/ProgressTransport.swift)
    fi
    if [[ "$suite" != StudyContent ]]; then
        sources+=("ios/Citizenship/$suite.swift")
    fi
    swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
        "${sources[@]}" "ios/Tests/${suite}Tests.swift" -o "$work/$suite"
    "$work/$suite"
done

if [[ "${1:-}" != "--models-only" ]]; then
    xcodebuild -quiet -project ios/Citizenship.xcodeproj -scheme Citizenship -configuration Debug \
        -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/build" CODE_SIGNING_ALLOWED=NO build
    bundle="$work/build/Build/Products/Debug-iphonesimulator/Citizenship.app"
    test -x "$bundle/Citizenship"
    test -s "$bundle/Assets.car"
    cmp ios/Citizenship/Resources/citizenship.json "$bundle/citizenship.json"
    cmp ios/Citizenship/Resources/YouTubePlayer.html "$bundle/YouTubePlayer.html"
    test "$(plutil -extract UIBackgroundModes.0 raw "$bundle/Info.plist")" = audio
    echo "Citizenship simulator build, bundled deck, artwork and background audio setting passed."
fi
