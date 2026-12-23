#!/bin/sh
# Run from the approved workspace against any candidate checkout.
set -eu
source_dir=$(cd "$(dirname "$0")/../LifeEvents" && pwd)
icons=Assets.xcassets/AppIcon.appiconset
verify() (
    cd "$1/$icons" || exit 1
    /usr/bin/shasum -a 256 -c "$source_dir/SoftGoldIcon.sha256"
)
if [ "${1:-}" = --apply ]; then
    [ "$#" = 2 ] && [ -d "$2/ios/LifeEvents/$icons" ] || exit 2
    verify "$source_dir"
    shift
    while read -r hash file; do
        cp "$source_dir/$icons/$file" "$1/ios/LifeEvents/$icons/$file"
    done < "$source_dir/SoftGoldIcon.sha256"
fi
[ "$#" = 1 ] || { echo "Usage: $0 [--apply] CHECKOUT_ROOT" >&2; exit 2; }
verify "$1/ios/LifeEvents"
