# Life Compass Mac installation

Build the signed Release product from a clean checkout of GitHub main. Follow the
device/version, icon and publication checks in AGENTS.md. The Mac installer only
updates an existing installation. Website and iPhone releases remain separate.

Use macOS with Xcode, Python 3.9+ with Pillow, the shared Codex queue and Screen
Recording permission. Open Life Compass and keep the Dock visible. Leave the pointer
away from the Dock. Run from the repository root outside a build job.

```sh
ios/tools/deploy-life-mac.py --preview
ios/tools/deploy-life-mac.py --install "$signed_mac_app"
```

Preview validates the pin and runs capture and analysis without changing preferences,
quitting the app or replacing it. Automatic location reads the bottom strip of the
primary display transiently. For another layout use `--region x,y,width,height` in
screen points around the tile with space above it for the launch bounce. Keep only
one Life Compass icon in this region. A missing or ambiguous pin blocks automatic
replacement. Never create a pin for an unpinned app.

The installer prints a private temporary directory for the preference backup, video,
screenshots and first mismatch, and a separate exchange path for the rollback copy.
Keep this evidence private. Raw decoded pixels are removed after analysis. A failed
check can occur **after** installation. Check the installed version before retrying.
For a same-build verification repeat use `--install "$signed_mac_app" --retry` after
checking both devices again. It requires identical app contents and current main.
A failure means the expected artwork or coverage could not be confirmed. Inspect the
evidence before attributing it to a particular icon. Report initial and repeated
results separately. Never restore the entire Dock plist over unrelated changes.
