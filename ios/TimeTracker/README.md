# Time Tracker for iPhone

Phase 1 is a SwiftUI app for iOS 17 and later. It shares one online timer with Time Analysis. Detailed history, task management and reporting stay on the website.

## Try the app

1. Open `ios/TimeTracker.xcodeproj` in Xcode, select **TimeTracker** and choose an iPhone simulator. To use your own iPhone, select your signing team under **Signing & Capabilities** and choose the connected device.
2. Run the app and tap **Try with sample activities**. The sample timer and stars are temporary. Choose **Demo → Exit demo** to leave.
3. After deploying the matching server and website, refresh any already-open Time Analysis tabs. Enter the same private Time Analysis admin key in the app and tap **Connect**. The phone verifies the key before saving it in this device’s Keychain. Never put a key in source code or build settings.
4. Tap a star to pin a favorite on this iPhone. Search by activity or list. Tap a row to start or switch. The previous timer ends at the same instant the next one starts. Tap **Stop** to finish.
5. Pull down to refresh. Both screens check for timer changes about every 15 seconds while active. The website pauses checks while you edit. If a change is unconfirmed, refresh and review the current activity before retrying. A timer keeps running on the server when the app closes.

Use **Settings → Disconnect** to remove the key and local favorites. Disconnecting does not stop a timer. The app requires internet for real changes and does not queue offline commands. It does not request notification, background, widget or Live Activity permissions.

## How sync works

The app sends the existing Time Analysis key in the HTTPS request header. The authenticated GET at `/api/time-entries/tracker` returns task labels and identifiers, recent tasks, an optional running timer, and a revision. An unchanged response can use HTTP 304. No historical notes or full history are downloaded to the phone.

POST accepts a switch with list and task IDs or a stop, plus the last observed revision. The server checks and writes under the same lock as web and voice changes. A conflict returns the current snapshot with HTTP 409. The app shows that state and leaves the decision to retry with you. Overnight sleep uses the Eastern time midnight boundary. The website continues to handle automatic task completion and recurrence when it syncs.

The deployment script installs the exact nginx route. The service requires a configured Time Analysis key. The static development server alone cannot serve the API.

## Verification

Run `ios/tools/check-time-tracker.sh` from the repository root with Xcode, Python 3 and Node installed. Use `--models-only` to skip the simulator build. The Swift client connects to a temporary loopback HTTP server with test credentials, a two-task catalog and a temporary history. Its checks include duplicate names, switching, simultaneous taps, conflicts, stale reads and a lost stop response.
