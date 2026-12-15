#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
node ios/tools/export-grocery.mjs --check
plutil -lint ios/Grocery.xcodeproj/project.pbxproj
work="$(mktemp -d "${TMPDIR:-/tmp}/grocery-check.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
sources=()
for name in GroceryPrice GroceryDocument GroceryTransport GroceryStore; do
    sources+=("ios/Grocery/$name.swift")
    if [[ "$name" == GroceryStore ]]; then
        sources+=("ios/Grocery/GroceryModel.swift")
    fi
    swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
        "${sources[@]}" "ios/Tests/${name}Tests.swift" -o "$work/$name"
    "$work/$name"
done

if [[ "${1:-}" != "--models-only" ]]; then
    xcodebuild -quiet -project ios/Grocery.xcodeproj -scheme Grocery -configuration Debug \
        -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/build" CODE_SIGNING_ALLOWED=NO build
    bundle="$work/build/Build/Products/Debug-iphonesimulator/Grocery.app"
    test -x "$bundle/Grocery"
    cmp ios/Grocery/Resources/grocery.json "$bundle/grocery.json"
    test -s "$bundle/Assets.car"
    node - "$bundle" <<'NODE'
const fs = require("node:fs");
const bundle = process.argv[2];
const { photos } = JSON.parse(fs.readFileSync(bundle + "/grocery.json"));
for (const photo of photos) {
  if (!fs.statSync(bundle + "/food/" + photo.file).size) throw Error("Empty photo " + photo.file);
}
console.log("Grocery simulator build and bundled assets passed");
NODE
fi
