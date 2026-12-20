#!/bin/sh
# Explicit activation on the Mac only. Never run during a website deployment.
set -eu
umask 077
root="$HOME/Library/Application Support/LifeEventsBackups"
label=com.homehomehooray.personal.life-backup
plist="$HOME/Library/LaunchAgents/$label.plist"
python=${PYTHON:-/opt/homebrew/bin/python3.12}
[ "$(uname -s)" = Darwin ] && [ -x "$python" ] || exit 1
[ ! -L "$root" ] && [ ! -L "$plist" ] || exit 1
mkdir -p "$root" "$HOME/Library/LaunchAgents"
chmod 700 "$root"
"$python" -m venv "$root/venv"
py="$root/venv/bin/python"
"$py" -m pip install --only-binary :all: cryptography==51.0.1 keyring==25.7.0
swiftc "$(dirname "$0")/life-backup-status.swift" -o "$root/life-backup-status"
install -m 600 "$(dirname "$0")/life_backup.py" "$root/life_backup.py"
"$py" -I "$root/life_backup.py" init
"$py" -I - "$root" "$label" "$plist" <<'PY'
from pathlib import Path
import plistlib, sys
root, label, plist = sys.argv[1:]
spec = dict(Label=label, ProgramArguments=[root + "/venv/bin/python", "-I", root + "/life_backup.py", "run"],
            StartCalendarInterval=[dict(Hour=h, Minute=15) for h in (2, 10, 18)],
            StandardErrorPath=root + "/errors.log", ProcessType="Background")
Path(plist).write_bytes(plistlib.dumps(spec))
PY
domain="gui/$(id -u)"
if launchctl print "$domain/$label" >/dev/null 2>&1; then launchctl bootout "$domain/$label"; fi
launchctl bootstrap "$domain" "$plist"
launchctl kickstart "$domain/$label"
echo "Encrypted backup scheduled. Check backup-status.json for upload confirmation. Export a recovery key to separate protected storage."
