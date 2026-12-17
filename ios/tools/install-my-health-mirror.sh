#!/bin/bash
set -euo pipefail
umask 077
if [[ $# != 1 || ! "$1" =~ ^[a-fA-F0-9-]+$ ]]; then
    echo "Supply the paired iPhone identifier."
    exit 64
fi
label=com.homehomehooray.personal.myhealth-mirror
domain="gui/$(id -u)"
folder="$HOME/Library/Application Support/My Health Backup"
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$folder" "$HOME/Library/LaunchAgents"
work="$(mktemp -d "$folder/install.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
    "$(dirname "$0")/MyHealthMirror.swift" -o "$work/MyHealthMirror"
codesign --force --sign - "$work/MyHealthMirror"
codesign --verify --strict "$work/MyHealthMirror"
plutil -create xml1 "$work/job.plist"
plutil -insert Label -string "$label" "$work/job.plist"
plutil -insert ProgramArguments -array "$work/job.plist"
plutil -insert ProgramArguments.0 -string "$folder/MyHealthMirror" "$work/job.plist"
plutil -insert ProgramArguments.1 -string "$1" "$work/job.plist"
plutil -insert RunAtLoad -bool YES "$work/job.plist"
plutil -insert StartInterval -integer 900 "$work/job.plist"
plutil -insert ProcessType -string Background "$work/job.plist"
plutil -lint "$work/job.plist"
if launchctl print "$domain/$label" >/dev/null 2>&1; then
    launchctl bootout "$domain/$label"
fi
mv "$work/MyHealthMirror" "$folder/MyHealthMirror"
mv "$work/job.plist" "$plist"
launchctl bootstrap "$domain" "$plist"
