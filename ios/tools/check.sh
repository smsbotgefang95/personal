#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

node tools/export-trip.mjs --check
node tools/export-photos.mjs --check
plutil -lint Traveling.xcodeproj/project.pbxproj
plutil -lint Traveling/Info.plist
xmllint --noout Traveling.xcodeproj/xcshareddata/xcschemes/Traveling.xcscheme

build=$(mktemp -d "${TMPDIR:-/tmp}/traveling-check.XXXXXXXX")
trap 'rm -rf "$build"' EXIT
arch=$(uname -m)
flags=(-swift-version 5 -module-cache-path "$build/modules")
for suite in TripTests TravelEditingTests TravelFeedTests TwoWaySyncTests PrivateNotesTests BackgroundSyncTests; do
    swiftc "${flags[@]}" -target "$arch-apple-macosx14.0" \
        Traveling/Trip.swift Traveling/TripStore.swift Traveling/TripSync.swift \
        "Tests/$suite.swift" -o "$build/$suite"
    "$build/$suite" Traveling/Resources/italy-2027.json
done

# Let the Foundation executable perform the same Bundle.main lookups as iOS.
ln -s "$PWD/Traveling/Resources/italy-2027.json" "$build/italy-2027.json"
ln -s "$PWD/Traveling/Resources/place-photos.json" "$build/place-photos.json"
ln -s "$PWD/../assets/travel-places" "$build/travel-places"
swiftc "${flags[@]}" -target "$arch-apple-macosx14.0" \
    Traveling/Trip.swift Traveling/TripStore.swift Traveling/TripPresentation.swift \
    Traveling/PlacePhotos.swift Tests/PresentationTests.swift -o "$build/PresentationTests"
"$build/PresentationTests"

if xcrun --sdk iphonesimulator --show-sdk-path >/dev/null 2>&1; then
    xcodebuild -project Traveling.xcodeproj -scheme Traveling -configuration Debug \
        -destination 'generic/platform=iOS Simulator' -derivedDataPath "$build/DerivedData" \
        CODE_SIGNING_ALLOWED=NO build
    app="$build/DerivedData/Build/Products/Debug-iphonesimulator/Traveling.app"
    cmp Traveling/Resources/italy-2027.json "$app/italy-2027.json"
    cmp Traveling/Resources/place-photos.json "$app/place-photos.json"
    python3 - "$app/Info.plist" <<'PY'
import pathlib, plistlib, sys
plist = pathlib.Path(sys.argv[1])
source = pathlib.Path("../assets/travel-places")
photos = plist.parent / "travel-places"
expected = {p.name for p in source.glob("*.webp")}
assert expected and photos.is_dir() and not photos.is_symlink()
assert {p.name for p in photos.glob("*.webp")} == expected, "Incorrect offline photo set"
for name in expected:
    assert not (photos / name).is_symlink() and (photos / name).read_bytes() == (source / name).read_bytes(), name
print(f"All {len(expected)} offline photos match the originals in the built app.")
info = plistlib.loads(plist.read_bytes())
identifier = info["CFBundleIdentifier"] + ".refresh"
assert info["UIBackgroundModes"] == ["fetch"]
assert info["BGTaskSchedulerPermittedIdentifiers"] == [identifier]
assert '"' + identifier + '"' in pathlib.Path("Traveling/TravelBackground.swift").read_text()
print("Background task registration matches the built app.")
PY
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
