# Traveling for iPhone

Traveling 0.6 brings the website’s day colors, hotel cards, bilingual timeline and sight photos to the iPhone. It also includes Background App Refresh for the Italy 2027 itinerary and owner-only private notes. Existing codes keep their current permissions. Launch the updated app once to register background work.

The iPhone app is a SwiftUI project for iOS 17 and later. It runs independently of Safari. The schedule, bilingual descriptions, hotel addresses and saved day notes work without a server. Maps, external directions and ticket sites have their own connectivity requirements. There is no bundled street map.

## Read a travel day

Swipe the date strip or tap the date range to choose a day in **Itinerary** or **Map**. Both tabs share the selection. Tap a numbered pin or a category icon to locate a stop on the map. Tap the stop name or photo for its details, tickets and photo credit. The time between visits shows the available gap when a travel estimate is missing.

With editing access, tap a pencil beside a time to edit that stop directly. **Done** saves the shared change. Use **Edit day** to make several changes together and reorder visits. Use the lock button for a private note.

## Connect once

1. Install the new build over the existing app with the same signing team and bundle ID. Deleting the app can erase phone notes.
2. On the Mac, open [Traveling](https://personal.homehomehooray.com/traveling.html) in the browser profile that has your complete plan and reload. Open **iPhone sync**. A connected browser upgrades automatically. For a new connection enter the private site publishing key and choose **Publish**. Keep all codes out of messages.
3. For your own phone, choose **Owner · includes private notes → Copy owner code**. In the app open **Sync**, paste the code and choose **Update access** or **Connect and download**. Look for **Private notes → Owner access**. This enables shared editing and syncs existing private notes. Keep the owner code to yourself. For other travelers use **Edit and view** or **View only**. Changing the menu does not revoke any codes.
4. In **Itinerary → Edit day**, change the shared day note or heading. Tap a stop to edit local times or a shared sight note. **Reorder** moves stops. **Add place** creates a custom stop with bilingual names and optional coordinates. Edit or remove custom stops from either device. Choose **Save day** to save locally and send the changes.
5. Edit the website as usual. Keep the publishing tab open until it reports that your changes have synced. Use **Sync now** in the browser or **Refresh now** on the phone for an immediate check. The phone also checks on foreground entry, about every 30 seconds while active and about every 10 seconds with edits waiting. A visible browser checks about every 20 seconds and on reconnection.

### Background sync

Once paired, Traveling requests background time from iOS. Enable **Settings → General → Background App Refresh** for Traveling and leave the app in the app switcher. **Sync → Background sync** shows scheduling status. **Last background sync** appears after a successful automatic pass. Open the app to resume after force-quitting or to check for urgent changes. Low Power Mode can pause refreshes. [Apple explains how background refresh is scheduled](https://developer.apple.com/forums/thread/685525).

By default, background updates run when the phone is unlocked, even if you are using another app. To include locked periods, enable **Sync → Sync while locked** and confirm. This allows the app to read the device-only sync code and downloaded itinerary while locked after the first unlock following each restart. Owner access also includes the private note files and sync history. Local-only notes keep complete protection. Turn the switch off, disconnect, or pair a new code to restore unlocked-only protection.

[TravelBackground.swift](Traveling/TravelBackground.swift) registers the refresh task at launch. Each request is eligible after 15 minutes. iOS may wait much longer or skip a refresh. Each launch schedules the next request and runs a single pass through the foreground sync object. Unfinished edits, interrupted uploads and conflicts stay available for retry or review. The app does not run a continuous background timer.

### Shared and private data

Shared day notes and sight notes appear on all connected devices. To open a **Private note**, use the lock button at the bottom of the day on either device. Only a publishing browser or a phone with the owner code can sync private notes. Without owner access, the iPhone keeps notes local. A private note never enters the shared trip or the bundled plan. Keep the publishing browser profile private. It saves an offline copy of your notes and credentials. These notes are also stored on the server and do not have end-to-end encryption.

Save a blank note to delete it. Each date syncs separately, with a limit of 16 KiB of UTF-8 text per note. An existing phone note over that limit stays on the phone until shortened. If both sides have different edits, open **Sync → Review** on the phone or **Review private note** on that day in the browser. Compare both versions before choosing which to keep. A private note may be waiting for sync even when the shared itinerary is current.

The server combines changes that do not overlap. If both sides edited the same note, visit times or stop list, review the items in **Sync** or **iPhone sync** before choosing which edits to keep. A stop missing from the selected list may be removed. If there is no common saved version, the website asks which whole plan to keep. Reload any browser tab that has fallen behind. Complete unsaved form edits before applying another device’s changes.

**Disconnect** on the phone removes the downloaded plan and code, including unsent shared edits after confirmation. Private notes and the included itinerary remain on that phone. On the website, **Disconnect** removes the browser’s private note cache and any queued private edits after confirmation. Other devices and the server copy remain connected. Itinerary changes do not require reinstalling the app. Development signing expires separately.

## How the pieces fit

```text
Development Mac                               iPhone
─────────────────────────────                 ────────────────────────────────
traveling.html + sight details
             │
    tools/export-trip.mjs
             │
    italy-2027.json ── Xcode copies it ─────► TripStore validates the plan
                                                        │
                                              Trip → TripDay → Visit
                                                        │
                                              SwiftUI shares the selected day
                                                ├─ Itinerary ⇄ DayNotes ⇄ owner sync
                                                ├─ Map → MapKit pins
                                                └─ Stays → hotel addresses
                                                        │
                                              Tap to open Apple or Google Maps

Publishing browser ⇄ /api/traveling ⇄ iPhone Sync ⇄ protected offline copy
                            │
                   Private server copy
```

| Responsibility | Implementation |
| --- | --- |
| Load the plan | [TripStore.swift](Traveling/TripStore.swift) decodes the bundled resource. Invalid dates, duplicate identifiers, unsafe ticket URL schemes and broken stay references fail the load. The app displays an error instead of silently losing stops. |
| Publish edits | [traveling-snapshot.js](../assets/traveling-snapshot.js) assembles the open itinerary. [traveling-sync.js](../assets/traveling-sync.js) compares revisions and saves scoped credentials in the publishing browser. [traveling-import.js](../assets/traveling-import.js) stages incoming edits and checks that they reproduce the shared itinerary before it replaces the local plan. |
| Sync updates | [TripSync.swift](Traveling/TripSync.swift) stores the phone code in Keychain. The app stores the last acknowledged plan, the current draft and any unconfirmed upload together in one protected file. [ItineraryEditor.swift](Traveling/ItineraryEditor.swift) works on a separate draft until Save day. |
| Interpret the schedule | [Trip.swift](Traveling/Trip.swift) holds Foundation types and calendar, stay, map and directions logic. There is no SwiftUI or networking dependency in this layer. |
| Coordinate screens | [TravelingApp.swift](Traveling/TravelingApp.swift) chooses the device’s local travel day on launch, falling back to day one outside the trip. The date menu and date strip change both Itinerary and Map. |
| Read and annotate | [ItineraryView.swift](Traveling/ItineraryView.swift) shows the timeline, visit details, external ticket links, hotel stays and the day note editor. |
| Explore a day | [DayMap.swift](Traveling/DayMap.swift) groups visits at identical coordinates under one selectable marker. The stop list and directions links remain accessible independently of MapKit. |

[TripPresentation.swift](Traveling/TripPresentation.swift) formats local clocks, numbers stops and identifies hotel changes. [TripStyle.swift](Traveling/TripStyle.swift) shares the date strip, colors and badges. Xcode copies the original [WebP images](../assets/travel-places/) into the app. [PlacePhotos.swift](Traveling/PlacePhotos.swift) matches planned sights to bundled files and credits. User-added places never inherit a picture just by sharing a name.

### Data boundaries

* The editable web plan remains the starting point. The exporter runs the checked-out plan and its hotel scheduler at development time. It never reads a browser profile. Only run it with trusted source. The adapter depends on the structure of the inline JavaScript. Review it when restructuring the page.
* The bundled plan contains 12 dates from April 12 through 23, 2027, five stays and 88 visits. There are 61 direct locations and 22 more visits with a hotel address point. Five entries have no coordinates. Coordinates are carried over from the site and may be approximate.
* Days use Gregorian calendar dates. Each clock string belongs to the stop’s local time. Missing, approximate and TBD times remain distinct. A flight can arrive on the following date. Never subtract two local flight clocks to calculate elapsed time.
* A stay includes its check-in night and excludes checkout. Two reservations at the same hotel have distinct identifiers. Official ticket links and entry targets do not prove a purchase.
* A visit ID identifies a specific occurrence within this snapshot. The source uses positional keys. Regenerating after inserting or deleting a stop can change its ID. Durable edits must never depend on those keys.
* Private day notes remain UTF-8 files in the app’s Application Support directory keyed by trip and calendar date. Writes use atomic replacement and complete file protection by default. The locked sync option uses after-first-unlock protection for synced data. A failed read disables saving. A separate protected file tracks the last synced text, unconfirmed attempts and conflicts. Uninstalling can erase local edits.
* The only background mode is fetch. The app requests no GPS permission. A directions link passes the chosen destination to the selected provider. MapKit supplies the native map. The user manages offline areas in Apple Maps separately.

### Private service

The separate `/api/traveling/notes` endpoint accepts the publishing browser's derived credential and the owner code. Only an authenticated publisher GET returns the owner code. The phone cannot mint codes. The server stores notes next to the itinerary in `traveling-italy-2027-notes.json` by default. Back up both files privately. An update contains a date, the previous text and the new text. A mismatch returns the current notes for review. Repeating the same write is safe. See [traveling-notes.js](../assets/traveling-notes.js) and [PrivateNotesTests.swift](Tests/PrivateNotesTests.swift).

The existing Personal API serves `/api/traveling` through nginx. It stores the validated itinerary in `~/personal-data/traveling-italy-2027.json` outside the web root. The optional `TRAVEL_DATA_PATH` must also point outside the web root. Read, edit and publishing codes have different permissions. Only the publishing browser can create the initial plan or obtain other codes. Each plan is limited to 512 KiB. A two-way request can contain the current draft, the last shared plan and an earlier upload with a lost response, with a 1600 KiB request limit. The static development server serves the interface only.

Set `TRAVEL_ADMIN_KEY` in the service’s private `~/personal-data/vocabulary-api.env` for a dedicated publisher setup key. If unset it uses the existing `VOCAB_ADMIN_KEY`. An empty travel key disables the service. The browser stores only derived travel credentials. To revoke all travel codes, set a fresh, random `TRAVEL_ADMIN_KEY`, restart the Personal API, publish again and reconnect phones with the new code. A phone can replace a rejected code while keeping its saved itinerary.

## Refresh and verify

From the repository root, run the following checks on a Mac with Node, Python 3 and Swift installed.

```sh
node scripts/test-travel-snapshot.js
node scripts/test-travel-import.js
python3 -B scripts/test-travel-sync.py
bash ios/tools/check.sh
```

These checks cover browser edits, a temporary loopback API, snapshot drift, the project and shared scheme, [offline storage](Tests/TripTests.swift), [phone requests](Tests/TravelFeedTests.swift) and [background sync](Tests/BackgroundSyncTests.swift). With the iOS Simulator SDK the shell script also builds the app without signing and verifies the bundled JSON, photo files and task configuration. With Command Line Tools alone it reports the skipped build and attempts a Mac Catalyst type-check when the compatible SDK is present.

For an end-to-end check with Playwright and Chrome installed, run `node ios/Tests/BrowserSync.cjs` from the repository root. The local static server defaults to port 8016, configurable with `TRAVEL_TEST_PORT`. The test uses temporary credentials, an isolated browser and a loopback API. It compiles a Swift edit fixture.

To refresh the bundled fallback for a new app release, regenerate the resource and review its diff and the expected test values before rebuilding.

```sh
node ios/tools/export-trip.mjs
node ios/tools/export-photos.mjs
bash ios/tools/check.sh
```

Open [Traveling.xcodeproj](Traveling.xcodeproj) in full Xcode and select the Traveling scheme and an iPhone simulator. For a physical iPhone, choose your signing team and verify the provisional bundle ID `com.homehomehooray.personal.Traveling` before installation. Keep that ID stable to retain access to the same app container. No signing keys are checked in.

The website deployment excludes the root `ios/` directory. A website deployment cannot install or update the app. The development HTTP server still serves the repository root. Keep private tickets, reservation codes, credentials and real note files out of this tree.

### First device checks

1. Cold-launch in airplane mode. Open April 14, check the Colosseum photo and 08:30 entry target and save a bilingual day note. Relaunch and verify it persists.
2. Switch to April 16 and confirm the overnight hotel changes to MaPi Suites. Verify both Rome reservations in Stays.
3. On April 20, select the Florence hotel pin and verify the repeated visits are individually accessible. Check that an unmapped Tuscany pickup on April 21 has no directions action.
4. Online, compare the destination in both map apps. Test Apple Maps again with a downloaded area and no connection. Confirm the schedule remains usable if map tiles do not load.
5. Check large text, VoiceOver, light and dark appearances on a small iPhone. Test a failed note save before relying on notes in the field.
6. Pair with an editing code. Edit a time on the website, refresh on the phone, then add a custom stop on the phone in airplane mode. Relaunch offline to confirm it survived. Reconnect and verify the stop on the website. Confirm that the phone-only note has stayed local.
7. Pair a test device with the owner code. Check that its existing note appears in the publishing browser’s **Private note** editor. Change the note there, refresh the phone and compare. Confirm that a second device with an ordinary editing code cannot access that synced note.
8. On a paired test iPhone, check **Sync → Background sync** and put the app in the background. Save a website edit. Follow [Apple’s development testing instructions](https://developer.apple.com/documentation/backgroundtasks/starting-and-terminating-tasks-during-development) with identifier `com.homehomehooray.personal.Traveling.refresh`. Check the saved result and last background sync time. Test an expired upload, then a locked pass with the switch off and on. Verify that turning it off restores complete protection.
