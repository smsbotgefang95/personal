# Life Compass Mac installation

Build the signed Release product from a clean checkout of GitHub main. Follow the
device/version, icon and publication checks in AGENTS.md. The Mac installer only
updates an existing installation. Website and iPhone releases remain separate.

Use macOS 15 or later with Xcode, Python 3.9+ with Pillow, the shared Codex queue and Screen
Recording permission. Open Life Compass and keep the Dock visible. The verifier tracks movement and magnification. Keep the icon unobstructed when possible.
Avoid hiding the Dock or switching displays mid-update. Run from the repository root outside a build job.

```sh
ios/tools/deploy-life-mac.py --preview
ios/tools/deploy-life-mac.py --install "$signed_mac_app"
```

Preview validates the pin and runs capture and analysis without changing preferences,
quitting the app or replacing it. Automatic location reads the bottom strip of the
primary display transiently. To follow magnification, the recording includes up to
800 × 192 screen points around the tile, including neighboring icons and possibly
the bottom edge of open windows. Treat the entire recording as private.
For another layout use `--region x,y,width,height` in
screen points around the tile with room on both sides for movement and above for bounce. Keep only
one Life Compass icon in this region. A missing or ambiguous pin blocks automatic
replacement. Never create a pin for an unpinned app.

DockCapture.swift records a cropped ScreenCaptureKit movie without audio. The
installer waits for recorder startup and a matching supplemental screenshot
before quitting. Capture continues for 6.5 seconds after the app process is
observed running again. The movie and separate screenshots must each cover
at least five seconds after relaunch. Keep the screen unlocked. A recorder
failure or missing frame still blocks successful verification.

The installer prints a private temporary directory for the preference backup, video,
screenshots and first mismatch, and a separate exchange path for the rollback copy.
Keep this evidence private. Decoded frames stream through memory. Each video frame and supplemental still
must independently match the approved artwork. The previous position speeds up
the search. Movement triggers a nearby search followed by a full-region search if
needed. Never infer a missing frame from neighboring frames. A failed
check can occur **after** installation. Check the installed version before retrying.
For a same-build verification repeat use `--install "$signed_mac_app" --retry` after
checking both devices again. It requires identical app contents and current main.
A failure means the expected artwork or coverage could not be confirmed. Inspect the
evidence before attributing it to a particular icon. Report initial and repeated
results separately. Never restore the entire Dock plist over unrelated changes.
