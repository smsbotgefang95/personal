# Time Tracker for iPhone

Time Tracker 1.1 for iOS 17 and later shares one online timer with Time Analysis. You can use the app, a Home Screen widget, or a Live Activity on the Lock Screen and Dynamic Island. Detailed history, task management and reporting stay on the website.

## Try the app

1. Open `ios/TimeTracker.xcodeproj` in Xcode, select **TimeTracker** and choose an iPhone simulator. For a physical iPhone, select the same paid signing team for **TimeTracker** and **TimeTrackerWidgets**. Both need the App Group `group.com.homehomehooray.personal.TimeTracker` in their provisioning profiles. Keep the original app bundle ID to preserve Keychain access and favorites when upgrading.
2. Run the app and tap **Try with sample activities**. The sample timer and stars are temporary. Choose **Demo → Exit demo** to leave.
3. After deploying the matching server and website, refresh any already-open Time Analysis tabs. Enter the same private Time Analysis admin key in the app and tap **Connect**. The phone verifies the key before saving it in this device’s Keychain. Never put a key in source code or build settings.
4. Tap a star to pin a favorite on this iPhone. Search by activity or list. Tap a row to start or switch. The previous timer ends at the same instant the next one starts. Tap **Stop** to finish.
5. Pull down to refresh. Both screens check for timer changes about every 15 seconds while active. The website pauses checks while you edit. If a change is unconfirmed, refresh and review the current activity before retrying. A timer keeps running on the server when the app closes.

Use **Settings → Disconnect** to remove the key, local favorites and widget data and end the Live Activity. Disconnecting leaves a running timer on the server. Real changes require internet. The app never queues an offline command.

## Quick controls

- **Lock Screen** — Start a timer and allow Live Activities if iOS asks. Stop it, switch straight to the suggested activity or tap the list icon to pick another. Unlock the phone if prompted. If you prefer to keep activity names private, turn off **Show timer on Lock Screen** in Time Tracker settings. Dismissing the Live Activity leaves the timer running.
- **Dynamic Island** — On supported phones, press and hold the timer to see the same controls. Tap the timer to open the full list.
- **Home Screen** — Touch and hold the Home Screen, choose **Edit → Add Widget**, search for **Time Tracker**, then add the small or medium size. When idle, small shows up to two shortcuts and medium shows four. During tracking, both show elapsed time and Stop. Medium also has two switches. Starred activities come first, then recent activities. The running activity is excluded.

The clocks advance locally from the confirmed start time. While the app is suspended, a web change can leave the displayed activity out of date. Open Time Tracker to refresh. After 15 minutes without a fresh snapshot the surfaces indicate the last known state. A stale tap never retries against a newer timer. If the service cannot confirm a change, check the current timer before trying again.

[Apple limits a Live Activity to eight hours](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities). The server timer continues until stopped or switched. This version uses local updates and does not set up remote push notifications.

## How sync works

The app sends the existing Time Analysis key in the HTTPS request header. The authenticated GET at `/api/time-entries/tracker` returns task labels and identifiers, recent tasks, an optional running timer, and a revision. An unchanged response can use HTTP 304. No historical notes or full history are downloaded to the phone.

The widget reads an atomic App Group file containing only the display state, up to four shortcuts, opaque activity IDs and the server revision. Button intents run in the app process and await the server response. The widget extension has no transport or credential code. Only the app can retrieve the key, which stays in the original device-only Keychain item. The custom URL opens the activity list and cannot issue a command.

POST accepts a switch with list and task IDs or a stop, plus the last observed revision. The server checks and writes under the same lock as web and voice changes. A conflict returns the current snapshot with HTTP 409. The app shows that state and leaves the decision to retry with you. Overnight sleep uses the Eastern time midnight boundary. The website continues to handle automatic task completion and recurrence when it syncs.

The deployment script installs the exact nginx route. The service requires a configured Time Analysis key. The static development server alone cannot serve the API.

## Verification

Run `ios/tools/check-time-tracker.sh` from the repository root with Xcode, Python 3 and Node installed. Use `--models-only` to skip the simulator build. The Swift client connects to a temporary loopback HTTP server with test credentials, a two-task catalog and a temporary history. Its checks include duplicate names, widget ordering, cold starts, simultaneous taps, old Stop actions, conflicts, stale reads, disconnected state and a lost stop response.

For an interactive check, use sample activities. Add the widget, start a timer from it, expand the Live Activity and switch tasks. Verify that one timer remains. Stop it, confirm the widget returns to idle, then exit demo and confirm that the widget clears.
