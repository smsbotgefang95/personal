#!/bin/sh
# Verify a release checkout against the approved Pink Bow artwork.
set -eu
approved=9d64070923d1bf8c7fd43d682ea9e86c362831dd
repo=$(cd "$(dirname "$0")/../.." && pwd)
apply=false
if [ "${1:-}" = --apply ]; then
    apply=true
    shift
fi
[ "$#" = 1 ] || { echo "Usage: $0 [--apply] CHECKOUT_ROOT" >&2; exit 2; }
cd "$1/ios/LifeEvents"
for retired in Assets.xcassets/AppIcon.appiconset SoftGold.svg SoftGoldIcon.sha256; do
    if [ -e "$retired" ]; then
        echo "Retired Life Compass artwork found: $retired" >&2
        exit 1
    fi
done
project=../LifeEvents.xcodeproj/project.pbxproj
awk '/ASSETCATALOG_COMPILER_APPICON_NAME[[:space:]]*=/ {
    count++
    if ($NF != "PinkBow;") wrong=1
}
END { exit (count < 2 || wrong) }' "$project" || {
    echo "Expected PinkBow in all LifeEvents build configurations" >&2
    exit 1
}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
read_approved() {
    git -C "$repo" show "$approved:ios/LifeEvents/$1"
}
read_approved PinkBow.sha256 > "$tmp/PinkBow.sha256"
if "$apply"; then
    icons=Assets.xcassets/PinkBow.appiconset
    mkdir -p "$tmp/$icons"
    while read -r hash file; do
        read_approved "$file" > "$tmp/$file"
    done < "$tmp/PinkBow.sha256"
    (cd "$tmp" && /usr/bin/shasum -a 256 -c PinkBow.sha256 >/dev/null)
    mkdir -p "$icons"
    while read -r hash file; do
        cp "$tmp/$file" "$file"
    done < "$tmp/PinkBow.sha256"
    cp "$tmp/PinkBow.sha256" PinkBow.sha256
fi
cmp "$tmp/PinkBow.sha256" PinkBow.sha256
/usr/bin/shasum -a 256 -c PinkBow.sha256
