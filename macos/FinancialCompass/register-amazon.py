"""Register only the chosen local Chrome extension, never a wildcard."""
import json
from pathlib import Path
import re
import shlex
import sys

if len(sys.argv) != 2 or not re.fullmatch('[a-p]{32}', sys.argv[1]):
    sys.exit('Pass the Amazon Sync extension ID from chrome://extensions')
base = Path.home() / 'Library/Application Support'
script = Path(__file__).resolve().parent / 'financial_compass/amazon.py'
if not script.is_file():
    sys.exit('Run the copy inside the new Financial Compass.app/Contents/Resources')
host = base / 'Financial Compass/AmazonSync'
host.mkdir(mode=0o700, parents=True, exist_ok=True)
launcher = host / 'receive'
launcher.write_text('#!/bin/sh\nexec /opt/homebrew/bin/python3 -IB ' + shlex.quote(str(script)) + '\n')
launcher.chmod(0o700)
registry = base / 'Google/Chrome/NativeMessagingHosts'
registry.mkdir(parents=True, exist_ok=True)
name = 'com.homehomehooray.amazon'
(registry / (name + '.json')).write_text(json.dumps({
    'name': name, 'description': 'Financial Compass Amazon order receiver',
    'path': str(launcher), 'type': 'stdio',
    'allowed_origins': ['chrome-extension://' + sys.argv[1] + '/']
}))
print('Registered Amazon Sync for Chrome.')
