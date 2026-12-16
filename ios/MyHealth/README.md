# My Health for iPhone

My Health 1.1.7 reads Labcorp routine urinalysis and microscopy, including text results, grades and ranges. It also recognizes quantitative hepatitis B surface antibody results and prior values with footnotes. The app runs on iOS 17 or later without an account or server. It processes reports on the iPhone and sends no data to the Personal site, analytics or cloud AI services.

## Run it

1. Open [MyHealth.xcodeproj](../MyHealth.xcodeproj) in Xcode with the iOS 26 SDK or later and select the **MyHealth** scheme.
2. Choose an iPhone simulator and press Run. On a fresh profile, scroll down on Today and tap **Explore sample data**. Those examples stay in memory. Tap **Exit demo** to start with an empty dashboard.
3. For a phone, choose your iPhone as the run destination. In the MyHealth target’s **Signing & Capabilities** tab, choose your signing team and check that HealthKit is present. Keep the same bundle identifier and team on later builds to retain your local entries. Run from Xcode. The website’s deploy script does not install an iPhone app.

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

Labs displays supported names, text results, flags and reference terms in English and Simplified Chinese by default. Use **中 / EN** at the top of Labs to switch to English only. Search for a test in either language. In **Explain flagged results**, select **简体中文** or **English** for the guide. The translations run on the device. They leave the report, saved values, units, chart history and flags unchanged. Custom terms without a translation stay in their original language.

### Understanding your results

Open **Labs → Reports**, select a report and tap **Explain flagged results**. On a supported chart, **What this means for me** follows the selected result. The guide covers low MCHC, low 25-hydroxy vitamin D, high urine pH, and flagged urine esterase and ketone grades. It uses the selected report’s related results and can use your current age from Profile for vitamin D intake guidance. Text is generated from local rules. Opening a medical source takes you to a public information page. The app adds no lab data to those links.

### Reviewing flags

Tap the flagged count on **Today** or turn on **Labs → Results → Flagged only** to see the latest flagged reading for each test, method and unit. Open **Reports** to check specific dates. Each chart uses orange diamonds for flagged points. History also shows qualified results that cannot be plotted exactly.

- **High**, **Low**, **Abnormal** and **Lab flag** use the markings and reference range recorded on that particular report. **In range** means the value meets those printed limits. No universal target is applied.
- **Check original** means a lab flag and the recorded limits disagree. Compare them with the report and correct any extraction or entry errors.
- **Not assessed** means the available information cannot establish a comparison. Open **Reports → Edit**, tap the test and enter any missing reference interval or flag exactly as printed. Confirm the units match.

These indicators apply to existing records automatically. They are for review with your clinician. A reference range alone cannot establish whether you are healthy. [MedlinePlus explains how to read lab results](https://medlineplus.gov/lab-tests/how-to-understand-your-lab-results/).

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
- The profile, settings, manual entries, lab records and optional originals use complete iOS file protection and are excluded from backups. Set a device passcode. Optional **Profile → App lock** requires device authentication after backgrounding. Save edits before leaving the app when this option is on.
- There is no sync or recovery copy of local data. Keep your original records elsewhere. Erasing local data or deleting the app removes these entries. Neither operation deletes Apple Health measurements.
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
