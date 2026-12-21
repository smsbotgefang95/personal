# Time Tracker for Mac

This app requires macOS 14 or later. It uses the same Swift timer, transport, history, and day-review sources as the iPhone app. The installed version lives in /Applications. The menu bar timer remains available when the history and settings windows close.

## Daily use

- A running timer shows the activity and elapsed time together, for example **✏️ Planning 08:16**. The hour appears at **1:00:00**. Hover over a shortened title to see the full name. Time Tracker requests a position near the clock by default. Hold Command and drag the timer or the break bell to rearrange them separately.
- The menu bar bell reminds you to take a break after 30 minutes of Mac use. While you keep working, the reminder repeats every 15 seconds. A break of at least five minutes without keyboard or mouse input counts even before the bell rings. The next keystroke, mouse movement, click, or scroll starts a fresh 30 minutes. Locking the screen, or sleep resets the cycle. Click the bell to mute or unmute, or right-click to snooze. Tracking Break or Take a break silences the bell immediately. Ending the break starts a fresh 30 minutes. Other task switches leave the countdown alone.
- Click the Dock icon or menu bar timer, or press **Control–Option–T**. Choose **Try with sample activities** to practice. Choose **Settings → Exit demo** before connecting.
- Enter the same private Time Analysis admin key used on the iPhone. The app verifies it over HTTPS and saves it in a separate Mac Keychain item. Keep the key out of chat, source files, launch arguments, and logs.
- Type an activity or list name. Use ↑ and ↓ to move and Return to start or switch. Click the star for a Mac-only favorite. **Stop** finishes the current interval. Closing the panel, sleeping, and quitting leave the server timer running.
- Click **＋** beside search or press **⌘N** to create a task. Your search text becomes the suggested name. Choose a list and an optional Eastern due date. **Add Task** (Return in the name field) saves it under **Just added** and leaves the timer alone. **Add & Start** saves it and switches the timer. If another device changes the timer during the save, check the current timer and start the saved task yourself. Reopen Time Analysis or refresh an already open page to see new tasks there.
- **History** uses Eastern time. Choose a gap to fill it or **Add entry** for a shorter suggestion. Select a completed interval to edit it. Search for an activity and click it, or press Return on a single result. Use **⌘S** to save. Navigate days with **⌘[** and **⌘]**. Use **⌘R** to refresh.
- **Time Analysis** opens the website for reports and managing the catalog. The website has its own sign-in. The link carries no credentials.
- **Settings → Show in Dock** controls the icon while the app runs. To keep a shortcut after quitting, right-click the Dock icon and choose **Options → Keep in Dock**. A pinned shortcut can be removed separately with **Options → Remove from Dock**.
- In **Settings** you can hide the task name, disable the keyboard shortcut or enable **Launch at login**. Registration may require approval under System Settings → General → Login Items & Extensions. Disconnecting removes this Mac’s key and favorites. It leaves server data and any running timer intact.

The Mac refreshes about every 15 seconds while awake, on wake, and when opening the tracker. It checks only the tracking service and never monitors other applications. After an uncertain save, refresh and check before trying again. Real writes require a network connection.

Task creation sends one private task to the existing Time Analysis append endpoint with no time entries. The Mac checks the saved task ID and fields. Only **Add & Start** can then issue a switch, using the original tracker revision. The app never retries either write automatically. The server can return additional time data with the save receipt. The Mac discards it after validation.

## Build and check

Open TimeTrackerMac.xcodeproj with Xcode or run these from the repository root.

```sh
bash ios/tools/check-time-tracker.sh
MAC_SIGN_IDENTITY="Apple Development" bash macos/check-time-tracker.sh
```

The first command tests a temporary server, the shared Swift models, web sync and the iPhone app and widget build. The second builds into a new temporary directory, verifies the menu bar bundle, signs it and prints its path. Omit MAC_SIGN_IDENTITY for an ad hoc development build. Use the same Apple identity and bundle identifier for installed updates to retain Keychain access. Quit any prior instance before replacing the bundle. The Mac uses the existing tracker and history API. The static local website alone cannot serve those routes.

For a quick UI check, open the app with sample activities. Search for Planning and press Return, switch to Reading, then stop. Verify both intervals meet in History. Fill a gap and edit the sample entry. Close History, reopen the tracker, and exit demo. Use a test account for real cross-device writes.
