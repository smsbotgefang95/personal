# My Health for iPhone

My Health stores Daily history, check-ins and individual water and urine entries on the iPhone. It reads Labcorp routine urinalysis and microscopy, including text results, grades and ranges. It also recognizes quantitative hepatitis B surface antibody results and prior values with footnotes. The app runs on iOS 17 or later. Reports are processed on this iPhone.

## Run it

1. Open [MyHealth.xcodeproj](../MyHealth.xcodeproj) in Xcode with the iOS 26 SDK or later and select the **MyHealth** scheme.
2. Choose an iPhone simulator and press Run. On a fresh profile, scroll down on Today and tap **Explore sample data**. Those examples stay in memory. Tap **Exit demo** to start with an empty dashboard.
3. For a phone, choose your iPhone as the run destination. In the MyHealth target’s **Signing & Capabilities** tab, choose your signing team and check that HealthKit is present. Keep the same bundle identifier and team on later builds to retain your local entries. Run from Xcode. The website’s deploy script does not install an iPhone app.

## Encrypted backup and recovery

**Profile → Backup & recovery → Back up after changes** is on by default. The app checks for changes after saves and whenever it becomes active. If the phone locks or the app is suspended before it finishes, the next opening retries. It keeps seven distinct verified encrypted versions on the phone. A refresh that changes only the sync timestamp does not consume a slot. Each new file must pass a readback, two isolated restore attempts and a final comparison with the saved files before publication. Check the last verified date, inspect prior versions and export a selected version from this screen.

The paired Mac can copy these encrypted versions with the per-user LaunchAgent installed by `ios/tools/install-my-health-mirror.sh <paired-device-id>`. It checks every 15 minutes during your login session. The Mac needs Xcode device tools and access to the trusted, reachable, unlocked iPhone. The job checks each ciphertext hash against the phone index and retains 30 versions in `~/Backups/My Health/Automatic`. It uses no recovery key. Missed checks retry on the next interval. If more than seven versions accumulate between successful checks, older changes can fall outside this window. To stop the Mac job, run `launchctl bootout gui/$(id -u)/com.homehomehooray.personal.myhealth-mirror` and remove its matching plist in `~/Library/LaunchAgents`. Disabled phone backups leave existing versions available.

**Create encrypted backup** saves one separate manual copy. Export it to a trusted drive outside iCloud after important edits. The file contains the saved profile, local settings, manual readings, reports and retained originals, scan index, Daily history, drafts and pending entries. Apple Health samples and credentials stay outside the file. Finish any open entry first. The encrypted file size limit is 128 MiB.

Use **Show this iPhone’s recovery key** with device authentication and keep the 64-character key in a separate password manager. Each phone generates its own key. Keep old keys for older files. Losing both the key and the original device makes recovery impossible. Erasing local entries leaves encrypted backups intact.

On a fresh installation, transfer the encrypted file to the phone, select **Choose backup file**, enter the matching recovery key and tap **Verify and preview**. Check the date and counts before confirming **Restore this backup**. Each preview restores twice in temporary storage and checks every file. Recovery installs a complete snapshot into empty storage, skips identical files and refuses different records. Keep your original phone intact during recovery.

Restored Daily history works immediately without a website connection. Old sync receipts are already reflected in the restored history and are never replayed. Reauthorize Apple Health separately. Creating another backup on the replacement phone requires saving its new recovery key separately.

## Labs

1. Tap **Labs → Import report** or **+**. Choose an unlocked PDF that permits text extraction (up to 25 pages), a JPEG, PNG or HEIC image from Files or Photos (20 MB per file), or **Enter results manually**. Use one collection date per report. Exit demo mode before importing personal files.
2. For an import, tap **Compare with original**. Check the patient, collection date and each current result against the source. Previous values and reference limits can appear in the wrong column. Tap a row to correct its name, method, value, unit, reference interval or flag. Preserve signs such as `<` and `>`. Uncheck unwanted rows and use **Add a missing test** for omissions.
3. For imports, decide whether to **Keep a copy of the original** (on by default). Confirm the date, included values and units, then tap **Save report**. The app blocks repeat files and duplicate tests in the same unit on the same date.
4. Search **Results** for a test such as HbA1c. Tap it for the chart and history. Different units and named methods such as direct and calculated LDL stay separate. Only exact numbers appear on charts. History retains qualified results and the reference intervals and flags from each report.
5. Tap a history row or open **Reports** to find the collection date, **View original** if retained, **Edit** or **Delete report**. Deletion removes the report, its results and the app’s copy of the original. The source in Files or Photos stays untouched.

**How extraction works.** The app reads PDF text or uses on-device text recognition, then applies rules for common lab tests. Optional **On-device AI** uses Apple Intelligence when available on iOS 26 or later. It checks up to 120 candidate lines and accepts suggestions only when they match recognized text on the same line. If AI is off, unavailable or incomplete, local matches remain available. Scans and unusual layouts can produce mistakes or missing rows. Review every result before saving.

### If a report opens without results

Some Labcorp PDFs put a small site code next to the test name or after the reference range. The reader recognizes both layouts. When a PDF’s embedded text yields no verified results, My Health automatically tries to read the visible pages. Check any page warnings and compare all results with the original, especially columns showing an earlier result or a previous test date.

- Choose **Rescan original** to try text recognition again or **Enter a result** to enter values manually.
- Choose **Save original only** and confirm to keep the full file on this iPhone without entering a result or guessing a date. This keeps the document under **Labs → Reports → Needs review**. It stays out of charts and flag counts.
- Open the saved file and tap **Review and rescan**. After scanning or entering results, confirm the collection date, values and units, then tap **Save report**. Selecting the same pending PDF again also updates that report in place.
- If a test appears more than once, use the printed page and date to identify the current value. Uncheck other rows before saving. Do not combine different collection dates in one report.

### Labcorp cervical screening

Open **Labs → Reports → Needs review**, choose the retained PDF and tap **Review and rescan**. Check the collection date and compare each result with the original before saving. The reader supports the Labcorp two-column Pap and HPV layout, including a negative cytology interpretation, Aptima, genotype 16 and the combined 18,45 result. Review specimen adequacy under Pap cytology. A positive HPV result is flagged separately from cytology. These text results stay in history without numeric chart points. Check for other findings in the original, especially when a different interpretation or layout is used.

### Recheck a saved report

1. Open **Labs → Reports**, select the report and tap **Recheck report**. If you did not keep the original, use **Labs → + → Choose PDF or image** and select the exact same file. If the report is under **Needs review**, use **Review and rescan**.
2. Compare the suggested additions with the **Current Result and Flag** column. Deselect any unwanted changes. Confirm your review and tap **Save changes**. This adds missing tests and flags to the existing report while keeping previously reviewed values.
3. If a result differs or was missed, open **Edit**. Tap the row or choose **Add a missing test → Common tests**. Select the urine test, enter the current value or grade and choose the **Printed flag**. These tests can be saved without a printed unit. Grades, text results and ranges stay in history and are excluded from numeric charts.

### Chinese translations

Labs displays supported names, text results, flags and reference terms in English and Simplified Chinese by default. Tap **EN + ZH** to switch to English only, or **EN** to restore medical translations. The “Reference” label, dashboard test names and all interface controls stay in English. Search for a test in either language. In **Explain flagged results**, select **Chinese** or **English** for the guide. The translations run on the device. They leave the report, saved values, units, chart history and flags unchanged. Custom terms without a translation stay in their original language.

### Understanding your results

Open **Labs → Reports**, select a report and tap **Explain flagged results**. On a supported chart, **What this means for me** follows the selected result. The guide covers low MCHC, low 25-hydroxy vitamin D, high urine pH, and flagged urine esterase and ketone grades. It uses the selected report’s related results and can use your current age from Profile for vitamin D intake guidance. Text is generated from local rules. Opening a medical source takes you to a public information page. The app adds no lab data to those links.

### Reviewing flags

Tap the flagged count on **Today** or turn on **Labs → Results → Flagged only** to see the latest flagged reading for each test, method and unit. Open **Reports** to check specific dates. Each chart uses orange diamonds for flagged points. History also shows qualified results that cannot be plotted exactly.

- **High**, **Low**, **Abnormal** and **Lab flag** use the markings and reference range recorded on that particular report. For values within the printed limits, the badge shows the reference from that result. No universal target is applied.
- **Check original** means a lab flag and the recorded limits disagree. Compare them with the report and correct any extraction or entry errors.
- **Not assessed** means the available information cannot establish a comparison. Open **Reports → Edit**, tap the test and enter any missing reference interval or flag exactly as printed. Confirm the units match.

These indicators apply to existing records automatically. They are for review with your clinician. A reference range alone cannot establish whether you are healthy. [MedlinePlus explains how to read lab results](https://medlineplus.gov/lab-tests/how-to-understand-your-lab-results/).

## Daily

1. Open **Daily** to see local history or start tracking immediately. My Health 2.0 reads the previous journal in place. It retires the old site credential after validating the journal. Your first Daily visit finalizes any prepared migration of historical stop times. A fresh installation can start empty or restore a backup.
2. Tap **Saved history** in the toolbar to check date and entry counts and history checksums. A dated row can be blank. Legacy totals do not imply additional drinks.
3. On **Today**, tap an amount to log water or urine immediately. Tap **+** for a custom volume and time or optional urine details. Tap **Edit** under **Water** or **Urine**, then tap the entry you want to change. Choose **Date** for the calendar, or tap **Yesterday** or **Today**. You can also adjust the amount and time. For urine you can also change color and urgency. A move keeps the same entry and updates both days. The editor shows the tracking day for visits before 6 am. Tap **Save**, or choose **Delete entry** and confirm. Changes save locally. If someone changed the same entry while the editor was open, refresh and review the new version before editing again. Water totals use calendar dates. The urine summary changes days at 6 am. The hydration comparison chart groups both by 6 am. Older browser-only drinks can appear as a daily total without times. Do not add those drinks a second time.
4. Select **Yesterday**, **Today** or a date on the calendar. Enter habits, mood, sleep and nighttime trips. Valid edits save automatically. Tap a selected answer again to leave it blank. Zero and N/A remain distinct. **Period** sets the four activity answers to N/A. Count nighttime trips manually. Resolve invalid entries or conflicts before changing dates. Quick entries save separately.
5. Say “Log water” for the amount in mL, or “Log urine” for mL, urgency and color. The shortcuts pass the answers to **Log Water in My Health** or **Log Urine with Details** and speak the returned result. Both save directly to Daily. Unlock the phone first. If App Lock is enabled, unlock My Health too. The built-in “Log water in My Health” and “Log urine in My Health” phrases remain available for volume alone. If recreating a shortcut, use **Ask for Input** for each answer, the corresponding My Health action, then **Speak Text** with the action result.
6. An interrupted check-in or entry keeps its identity. Retry the pending item once. Daily is included in encrypted backups and excluded from iCloud backup.

### Trends

In **Daily → Sleep**, Apple Health shows the longest sleep session ending on the selected date. The daily total can also include naps. Nighttime awake counts only explicit awake stages between sleep intervals in that session. Gaps and time after waking do not count. **Minutes awake** remains your manual entry for time between waking and getting up. Turn on **Compare with my schedule** to set local bedtime and wake targets. These comparisons update automatically without changing your check-in answers or uploading sleep stages.

Open **Daily → Trends** to see saved entries. Tap or drag across a chart for details, or expand **All values**. Choose **Overview** for the default periods, or filter to the last 7, 30, 90 or 365 days.

- **Sleep** shows Monday-based weekly averages for Overview and 1 year, and daily values for shorter ranges. A week at a filtered boundary uses the dates within the range. Minutes awake requires a tracked sleep score, and the weekly summary averages nonzero rounded weekly minutes.
- **Hydration** shows water and urine from 6 AM to 6 AM. Overview shows the last 14 logged dates. Turn on **Both recorded** for the last 14 paired dates, or choose a longer range to see additional dates. Use the arrows and **Entry timeline** to inspect timed entries and any remaining untimed water. Daily water uses calendar dates and the legacy amount filter.
- **Night** uses the recorded check-in count. The rolling line uses the current and preceding six calendar dates, skipping missing values. Last drink and sleep score comparisons pair values by check-in date.
- **Habits** shows workouts, stretching, foot baths and massage. Each percentage uses Yes and No answers, excluding blanks and N/A. Tap any habit to compare completed and skipped days week by week. Select **All weeks** to see counts for each week.
- **Mood** shows bad mood days by month for Overview and 1 year, by week for 30 or 90 days, and by day for 7 days. Tap a period to see the number of Yes answers among recorded mood responses. The Overview summary uses every dated tracker row, including blanks. Other ranges use only Yes and No answers. Expand **Mood notes** for dated notes on bad mood days. A day marked Yes still counts without a note.
- Expand **Sleep → Late bedtimes** or **Habits → Skipped workouts** to see reasons ranked by count and percentage. Tap a reason to see its dates. Late nights exclude sleep marked untracked. Skipped workouts exclude rest days. Missing reasons appear as **No reason noted**.
- **Calendar** shows a month at a time and totals for all elapsed tracker dates, independently of the chart range. Checkmarks mean complete, half circles mean partial, and open circles mean empty. The calendar excludes today, future dates and dates outside the tracker from its counts. Tap today or any earlier date to open its check-in directly, including days with no entries. Edit the fields to save automatically on this iPhone. Tap **Trends** to return to that month with the edited day selected and refreshed completion totals. If a save fails, the editor stays open. To preview missing fields instead, touch and hold a date and choose **Show details**. Finish any unsaved or unconfirmed entries before switching dates.

Tap a dated mood note, or expand a reason and tap a date under **Late bedtimes** or **Skipped workouts**. Daily opens the latest saved check-in for that date with Mood, Sleep or Activity first. Review the date and edit any check-in fields. Valid edits save automatically after a short pause. Opening a date does not write changes. If another entry is unfinished or awaiting confirmation, finish it before switching. Reopen Trends to see the saved results.

Exercise and sleep duration are for reference. A score viewed in Daily appears in Today and Journal during the session. A private score on the same date takes precedence.

## Today, Journal and Profile

- **Today** shows the latest reading for each measurement, with its date. The seven sleep bars end on the most recent recorded wake date. An empty bar means no reading. Tap a tile for 7-day, 30-day, 90-day and 365-day charts. Drag across a chart to inspect a date. The chart averages each recorded day once. Unrecorded days do not count as zero. Below the chart, all available individual readings remain accessible.
- **Connect Apple Health** is optional. Choose which categories to share. My Health reads up to 365 days of weight, paired blood pressure, sleep, steps, exercise minutes and resting heart rate. Allow both blood pressure components for paired measurements. Apple Health supplies combined daily activity totals. Sleep merges overlapping sources and subtracts awake intervals. A gap of two hours starts a separate sleep session. Each session counts toward its wake day, including naps. Sleep scores are entered separately by hand.
- **Profile → Edit health profile** lets you choose your preferred name, birthday, biological sex, gender, height and units. Review each optional Apple Health suggestion before copying it into your draft. Set your own goals for weight, steps and sleep. Add optional notes under Medical history and Background and habits. Tap Save.
- **Today → +** records a weight, a blood pressure pair, sleep duration or a sleep score. Manual readings stay in this app. One sleep duration and one score are allowed per day. A manual duration replaces that day’s imported duration in the display. Deleting it reveals the imported duration again. Weight and blood pressure retain distinct measurements. Avoid logging the same measurement both here and in Apple Health.
- **Journal** lists readings by date. Filter to Manual entries to edit or delete a reading. To correct an imported reading, edit it at the source, then pull down on Today to refresh.

## Connecting on the phone

Tap **Connect Apple Health → Continue to Apple Health**. Wait for the setup screen to close. If iOS shows the permission switches, choose what to share. If you’ve already made those choices, My Health checks for readings directly.

- If the dashboard says **No readings from Apple Health**, review access in the Health app under your profile picture → Apps → My Health. Check that Health has a reading for the category in the past year. Return to Today and pull down to refresh.
- If the permission request was canceled, you can retry from Today. If you see a **Storage** error, the app couldn’t save the connection setting. Changing permissions won’t resolve a local save error. Keep the app installed to protect manual entries.
- To report a problem, share the message and any error code. No measurements or profile details are needed.

## Privacy and recovery

- Apple Health data is queried again on foreground entry and on refresh. Sharing a subset or no categories is supported. An empty result cannot distinguish missing data from restricted access. Manage permissions in Apple Health under your profile and the apps list. Disconnect in My Health to clear the in-memory readings and stop queries. Disconnecting leaves your saved profile and manual entries in place.
- Labs saves the collection date, optional lab name and included rows. Imported reports retain a file fingerprint for duplicate detection and source page numbers when available. The app discards extracted text snippets after review. A retained original includes the **entire file**, including patient details and any results excluded from the chart. Lab records stay separate from Apple Health.
- The profile, settings, manual entries, lab records and optional originals use complete iOS file protection and are excluded from automatic iCloud backups. Set a device passcode. Optional **Profile → App lock** requires device authentication after backgrounding. Save edits before leaving the app when this option is on.
- Save an encrypted backup and its separate recovery key before erasing the app. Keep your original reports elsewhere. Erasing local data or deleting the app removes these entries. Neither operation deletes Apple Health measurements.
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
