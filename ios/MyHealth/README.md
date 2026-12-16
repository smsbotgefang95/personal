# My Health for iPhone

My Health 1.0 is a standalone iOS 17+ app for one person. It works without an account or a server. Nothing is sent to the Personal site, analytics or an AI service.

## Run it

1. Open [MyHealth.xcodeproj](../MyHealth.xcodeproj) in Xcode and select the **MyHealth** scheme.
2. Choose an iPhone simulator and press Run. On a fresh profile, scroll down on Today and tap **Explore sample data**. Those examples stay in memory. Tap **Exit demo** to start with an empty dashboard.
3. For a phone, choose your iPhone as the run destination. In the MyHealth target’s **Signing & Capabilities** tab, choose your signing team and check that HealthKit is present. Keep the same bundle identifier and team on later builds to retain your local entries. Run from Xcode. The website’s deploy script does not install an iPhone app.

## Use your information

- **Today** shows the latest reading for each measurement, with its date. The seven sleep bars end on the most recent recorded wake date. An empty bar means no reading. Tap a tile for 7-day, 30-day, 90-day and 365-day charts. Drag across a chart to inspect a date. The chart averages each recorded day once. Unrecorded days do not count as zero. Below the chart, all available individual readings remain accessible.
- **Connect Apple Health** is optional. Choose which categories to share. My Health reads up to 365 days of weight, paired blood pressure, sleep, steps, exercise minutes and resting heart rate. Allow both blood pressure components for paired measurements. Apple Health supplies combined daily activity totals. Sleep merges overlapping sources and subtracts awake intervals. A gap of two hours starts a separate sleep session. Each session counts toward its wake day, including naps. Sleep scores are entered separately by hand.
- **Profile → Edit health profile** lets you choose your preferred name, birthday, biological sex, gender, height and units. Review each optional Apple Health suggestion before copying it into your draft. Set your own goals for weight, steps and sleep. Add optional notes under Medical history and Background and habits. Tap Save.
- **+** records a weight, a blood pressure pair, sleep duration or a sleep score. Manual readings stay in this app. One sleep duration and one score are allowed per day. A manual duration replaces that day’s imported duration in the display. Deleting it reveals the imported duration again. Weight and blood pressure retain distinct measurements. Avoid logging the same measurement both here and in Apple Health.
- **Journal** lists readings by date. Filter to Manual entries to edit or delete a reading. To correct an imported reading, edit it at the source, then pull down on Today to refresh.

## Connecting on the phone

Tap **Connect Apple Health → Continue to Apple Health**. Wait for the setup screen to close. If iOS shows the permission switches, choose what to share. If you’ve already made those choices, My Health checks for readings directly.

- If the dashboard says **No readings from Apple Health**, review access in the Health app under your profile picture → Apps → My Health. Check that Health has a reading for the category in the past year. Return to Today and pull down to refresh.
- If the permission request was canceled, you can retry from Today. If you see a **Storage** error, the app couldn’t save the connection setting. Changing permissions won’t resolve a local save error. Keep the app installed to protect manual entries.
- To report a problem, share the message and any error code. No measurements or profile details are needed.

## Privacy and recovery

- Apple Health data is queried again on foreground entry and on refresh. Sharing a subset or no categories is supported. An empty result cannot distinguish missing data from restricted access. Manage permissions in Apple Health under your profile and the apps list. Disconnect in My Health to clear the in-memory readings and stop queries. Disconnecting leaves your saved profile and manual entries in place.
- The app writes the local profile, connection preference, app lock setting and manual entries to a private file with complete iOS file protection and excludes the folder from backups. Set a device passcode. Optional **Profile → App lock** requires device authentication after backgrounding. Save edits before leaving the app when this option is on.
- There is no sync or recovery copy of manual data. Keep your original records. Erasing local data or deleting the app removes these entries. Neither operation deletes Apple Health measurements.
- The charts describe observations. The app does not diagnose, monitor for emergencies, send clinical alerts or recommend treatment.

## Checks

Run from the Personal repository root.

```sh
ios/tools/check-my-health.sh --models-only
ios/tools/check-my-health.sh
xcrun simctl list devices available
ios/tools/check-my-health.sh --ui <simulator-UDID>
```

The first command runs the Foundation tests. The default command adds an unsigned simulator build. The UI option uses the selected simulator with fresh test-only storage. In a Debug simulator build, the launch argument `--demo` opens fictional data on a fresh install.

Before relying on real readings, run on a signed iPhone. Verify that the Health permission sheet requests reads only, that a subset of shared categories works, and that a known blood pressure pair and a sleep night agree with the source. Check refresh after changing access. Try turning on app lock, switching away, returning and authenticating. Confirm that a manual entry persists after relaunch and stays out of Apple Health.
