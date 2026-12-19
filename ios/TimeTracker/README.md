# Time Tracker for iPhone

Time Tracker 1.5 for iOS 17 and later shares tasks, a timer and completed time entries with Time Analysis. Use **Track** to create tasks or run the timer and **History** to review a day, fill gaps and correct earlier entries. The website offers additional task settings and longer-term reports.

Tap **＋** beside **Search activities** on **Track**. The name starts with any text you typed in search. Choose a list and an optional due date. **Add Task** saves for later and leaves the timer alone. The task appears under **Just added**. **Add & Start** saves the task and starts timing it, finishing any previous interval. If the timer changed elsewhere during the save, check the new timer before tapping the saved task to switch. Refresh an open Time Analysis page to see newly saved tasks.

On iPhone and Mac, use **Overdue**, **Due today**, **Due tomorrow**, or **Due all** below search. Counts include unfinished activities across lists, including favorites and recent activities once each. Due all includes unscheduled tasks. Search within Due all to find completed tasks. Dates follow Eastern time.

## Try the app

1. Open `ios/TimeTracker.xcodeproj` in Xcode, select **TimeTracker** and choose an iPhone simulator. For a physical iPhone, select the same paid signing team for **TimeTracker** and **TimeTrackerWidgets**. Both need the App Group `group.com.homehomehooray.personal.TimeTracker` in their provisioning profiles. Keep the original app bundle ID to preserve Keychain access and favorites when upgrading.
2. Run the app and tap **Try with sample activities**. The sample timer and stars are temporary. Choose **Demo → Exit demo** to leave.
3. After deploying the matching server and website, refresh any already-open Time Analysis tabs. Enter the same private Time Analysis admin key in the app and tap **Connect**. The phone verifies the key before saving it in this device’s Keychain. Never put a key in source code or build settings.
4. Tap a star to pin a favorite on this iPhone. Search by activity or list. Tap a row to start or switch. The previous timer ends at the same instant the next one starts. Tap **Stop** to finish.
5. Pull down to refresh. Both screens check for timer changes about every 15 seconds while active. The website pauses checks while you edit. If a change is unconfirmed, refresh and review the current activity before retrying. A timer keeps running on the server when the app closes.

Use **Settings → Disconnect** to remove the key, local favorites and widget data and end the Live Activity. Disconnecting leaves a running timer on the server. Real changes require internet. The app never queues an offline command.

## Review a day

- Open **History** and use the arrows, date picker or **Today**. Pull down to refresh after a website edit. The timeline runs from midnight to the current time for today or through the whole day for past dates. Days follow Eastern time and can last 23 or 25 hours when the clocks change.
- **Tracked** includes the running timer. Each moment counts once, even when activities overlap. The timeline shows tracked time in mint, gaps in yellow and overlaps in red. Entries crossing midnight count only for their portion of the selected day. You can edit the original times from either day.
- Under **Untracked**, tap a gap to open an entry with the full interval already filled in. Choose an activity, adjust the times if needed and tap **Save**. The three most recent gaps appear first. Tap **Show all** for earlier gaps. Canceling leaves the day unchanged.
- **Overlapping entries** groups the affected activities at the top. Tap a completed entry to fix its times. If the running timer overlaps, use **Track** to control that timer. A correction can reduce an existing overlap but cannot create or increase one.
- Tap a row to correct its start or end time, or choose another activity. Changing the activity only reassigns this entry. It leaves the activity catalog and historical notes intact. Unchanged endpoints retain their original seconds and milliseconds. When you pick a time less than a minute from a neighboring boundary, tap **Use previous end** or **Use next start** to match it exactly.
- Tap **+** to start with a shorter suggestion of up to 15 minutes in a recent gap. This button is disabled when no gap remains. Adding an overnight Sleep interval follows the website’s midnight split.
- Saves require a connection. The server checks for overlap with saved entries and the running timer. If another device changed the same entry, refresh and review its current times before making a new edit. If a save cannot be confirmed, check the day before retrying.
- To practice without affecting records, use sample activities on the connection screen. On a simulator, a Debug build launched with `--demo --history` opens directly to the sample day.

## Quick controls

- **Lock Screen** — Start a timer and allow Live Activities if iOS asks. Stop it, switch straight to the suggested activity or tap the list icon to pick another. Unlock the phone if prompted. If you prefer to keep activity names private, turn off **Show timer on Lock Screen** in Time Tracker settings. Dismissing the Live Activity leaves the timer running.
- **Dynamic Island** — The compact view shows the task on the left and elapsed time on the right. Longer names can lose their leading emoji, wrap or shorten. Press and hold to see more detail and the timer controls. Tap to open the full list. When iOS uses the minimal view for competing Live Activities, only the status icon appears.
- **Home Screen** — Touch and hold the Home Screen, choose **Edit → Add Widget**, search for **Time Tracker**, then add the small or medium size. When idle, small shows up to two shortcuts and medium shows four. During tracking, both show elapsed time and Stop. Medium also has two switches. Starred activities come first, then recent activities. The running activity is excluded.

The clocks advance locally from the confirmed start time. When push is configured, the server sends web changes directly to the Live Activity. If delivery is delayed or unavailable, open Time Tracker to refresh. After 15 minutes without a fresh snapshot the surfaces indicate the last known state. A stale tap never retries against a newer timer. If the service cannot confirm a change, check the current timer before trying again.

[Apple limits a Live Activity to eight hours](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities). The server timer continues until stopped or switched. Remote starts require iOS 17.2 or newer. Open the updated app once with the phone unlocked and check Settings for registration. Keep Live Activities enabled. APNs delivery can be delayed or dropped.

### Configure Live Activity delivery

Enable Push Notifications on the app identifier only. Development profiles use sandbox APNs even for Release builds. Distribution and App Store builds use production APNs. The widget keeps its original entitlements. The app stores a device-specific registration credential accessible after first unlock. It cannot fetch or modify timers. The admin key remains unlock-only.

On the API host install Python cryptography and HTTP/2 curl. Store the APNs P-256 signing key outside the checkout and web root, readable only by the service account. Configure APNS_KEY_PATH (absolute path), APNS_KEY_ID and APNS_TEAM_ID in the API service environment and restart the service. Without these settings tracking continues locally. The private timer-push.json next to the time store holds device tokens and the last timer display. Keep it outside the web root. Use one API process.

For a live check, open Time Tracker, confirm registration, lock the phone, and test a start, switch and stop on the website using a test account. Verify task labels, elapsed time and dismissal. Push payloads include the task and list labels, hashed task ID, start and revision. They omit notes, history and credentials. The Home Screen widget still refreshes through the app.

## How sync works

The app sends the existing Time Analysis key in the HTTPS request header. The authenticated GET at `/api/time-entries/tracker` returns task labels and identifiers, recent tasks, an optional running timer, and a revision. An unchanged response can use HTTP 304. This request omits notes and full history.

Creating a task sends one private task and no intervals to the append endpoint at `/api/time-entries`. The app checks the saved task and discards the rest of the reply, which can include other task details and, on a stale revision, history. **Add & Start** then uses the original timer revision to request a switch. Neither write is automatically retried.

The widget reads an atomic App Group file containing only the display state, up to four shortcuts, opaque activity IDs and the server revision. Button intents run in the app process and await the server response. The widget extension has no transport or credential code. Only the app can retrieve the key, which stays in the original device-only Keychain item. The custom URL opens the activity list and cannot issue a command.

POST accepts a switch with list and task IDs or a stop, plus the last observed revision. The server checks and writes under the same lock as web and voice changes. A conflict returns the current snapshot with HTTP 409. The app shows that state and leaves the decision to retry with you. Overnight sleep uses the Eastern time midnight boundary. The website continues to handle automatic task completion and recurrence when it syncs.

History uses a separate authenticated route. GET `/api/time-entries/tracker/history?day=YYYY-MM-DD` returns one Eastern day of intervals, a version per entry and the current timer’s start. POST `/api/time-entries/tracker/history` accepts one edit with that entry’s version or one addition with a stable manual ID. The site and iPhone use the same write lock. A successful change updates the revision so open browser tabs can refresh. No history is copied to the widget.

The deployment script installs both nginx routes. The service requires a configured Time Analysis key. The static development server alone cannot serve the API. Deploy the API before updating a physical iPhone.

## Verification

Run `ios/tools/check-time-tracker.sh` from the repository root with Xcode, Python 3 and Node installed. Use `--models-only` to skip the simulator build. The Swift client connects to a temporary loopback HTTP server with test credentials, a two-task catalog and a temporary history. Checks cover duplicate names, widget controls, conflicts, lost replies, stale reads, interval moves, reassignment, history retention, nested overlaps, running timers, precise gap fills and daylight saving transitions.

Run **TimeTrackerUITests** from the TimeTracker scheme with a clean iPhone simulator to check both task actions in demo mode. For an interactive check, use sample activities. Add the widget, start a timer from it, expand the Live Activity and switch tasks. Verify that one timer remains. Stop it, confirm the widget returns to idle, then exit demo and confirm that the widget clears.
