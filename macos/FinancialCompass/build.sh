#!/bin/sh
# Pass a new .app path in a private build directory. Never replace an installation.
set -eu
umask 022
if [ "$#" -ne 1 ] || [ "${1##*.}" != app ]; then
    echo 'Usage: build.sh "/path/to/Financial Compass.app"' >&2
    exit 2
fi
src=$(CDPATH= cd "$(dirname "$0")" && pwd)
ledger="$src/../../server/financial_compass"
contents="$1/Contents"
resources="$contents/Resources"
mkdir "$1"
mkdir "$contents" "$contents/MacOS" "$resources" "$resources/Web" "$resources/financial_compass"
cp -X "$src/Info.plist" "$contents/"
cp -X "$src/register-amazon.py" "$resources/"
cp -R "$src/AmazonSync" "$resources/"
cp -X "$src/AppIcon.icns" "$resources/"
cp -X "$src/Web/index.html" "$src/Web/styles.css" "$src/Web/app.js" "$resources/Web/"
cp -X "$ledger/__init__.py" "$ledger/storage.py" "$ledger/reviews.py" "$ledger/monarch_history.py" "$ledger/amazon.py" "$ledger/viewer.py" "$resources/financial_compass/"
/usr/bin/xcrun --sdk macosx swiftc -swift-version 5 -O -parse-as-library \
    -target "$(uname -m)-apple-macosx14.0" -framework AppKit -framework WebKit \
    "$src/main.swift" -o "$contents/MacOS/FinancialCompass"
/usr/bin/codesign --sign - --timestamp=none --options runtime "$1"
/usr/bin/codesign --verify --strict "$1"
