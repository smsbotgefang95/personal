#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

node tools/export-trip.mjs --check
plutil -lint Traveling.xcodeproj/project.pbxproj
xmllint --noout Traveling.xcodeproj/xcshareddata/xcschemes/Traveling.xcscheme

build=$(mktemp -d "${TMPDIR:-/tmp}/traveling-check.XXXXXXXX")
trap 'rm -rf "$build"' EXIT
arch=$(uname -m)
flags=(-swift-version 5 -module-cache-path "$build/modules")
for suite in TripTests TravelEditingTests TravelFeedTests TwoWaySyncTests PrivateNotesTests; do
    swiftc "${flags[@]}" -target "$arch-apple-macosx14.0" \
        Traveling/Trip.swift Traveling/TripStore.swift Traveling/TripSync.swift \
        "Tests/$suite.swift" -o "$build/$suite"
    "$build/$suite" Traveling/Resources/italy-2027.json
done

if xcrun --sdk iphonesimulator --show-sdk-path >/dev/null 2>&1; then
    xcodebuild -project Traveling.xcodeproj -scheme Traveling -configuration Debug \
        -destination 'generic/platform=iOS Simulator' -derivedDataPath "$build/DerivedData" \
        CODE_SIGNING_ALLOWED=NO build
    cmp Traveling/Resources/italy-2027.json \
        "$build/DerivedData/Build/Products/Debug-iphonesimulator/Traveling.app/italy-2027.json"
else
    echo "iOS Simulator SDK unavailable. Skipping the iPhone build."
    # The 27.2 Command Line Tools SDK lacks the SwiftUIMacros plugin.
    sdk="$(xcode-select -p)/SDKs/MacOSX26.5.sdk"
    if [[ -d "$sdk" ]]; then
        swiftc "${flags[@]}" -parse-as-library -typecheck -sdk "$sdk" \
            -target "$arch-apple-ios17.0-macabi" \
            -F "$sdk/System/iOSSupport/System/Library/Frameworks" \
            -I "$sdk/System/iOSSupport/usr/include" Traveling/*.swift
        echo "SwiftUI and MapKit sources type-checked with the Mac Catalyst SDK."
    else
        echo "No compatible fallback SDK found. UI checks skipped."
    fi
fi
