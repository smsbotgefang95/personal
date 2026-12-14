# Traveling for iPhone

Traveling 0.2 adds optional one-way updates from the Traveling website to the native iPhone app.

The iPhone app is a SwiftUI project for iOS 17 and later. It runs independently of Safari. The schedule, bilingual descriptions, hotel addresses and saved day notes work without a server. Maps, external directions and ticket sites have their own connectivity requirements. There is no bundled street map.

## Connect once

1. Install the new build over the existing app with the same signing team and bundle ID. Deleting the app can erase phone notes.
2. On your computer, open [Traveling](https://personal.homehomehooray.com/traveling.html) in the browser profile that has your complete itinerary. Choose **iPhone sync**, enter the private Personal site sync key and choose **Publish**. This includes website notes, custom places, times, order, route choices and stays. Use a trusted computer. Keep the key out of messages.
3. Choose **Copy code**. In the iPhone app, open **Sync**, paste the private iPhone code and tap **Connect and download**. Anyone with this code can read the published itinerary and its notes.
4. Edit in the connected browser. Changes publish automatically. The browser also checks for changes to the website’s built-in plan when you reload it. When offline, reopen the same browser online to send saved edits. Check **iPhone sync** for publication errors.
5. Open the app to check for updates, pull down on the itinerary or tap **Sync → Refresh now**. The phone keeps the last verified copy offline. Notes written on the phone stay separate. Itinerary updates do not require a new app build. Development signing still expires on its own schedule.

If another browser published a different plan, automatic publishing pauses. Compare the plans before choosing **Replace published plan**. This replaces the entire server copy. There is no automatic merge. If another tab edited the same browser’s plan, reload the tab before continuing.

**Disconnect** on the phone removes the downloaded copy and code, keeping your day notes and the bundled schedule. On the website it stops publication from that browser. Neither action revokes other devices or deletes the server copy.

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
                                                ├─ Itinerary ⇄ DayNotes
                                                ├─ Map → MapKit pins
                                                └─ Stays → hotel addresses
                                                        │
                                              Tap to open Apple or Google Maps

Publishing browser → POST /api/traveling → private server copy
                                                       │
                        iPhone Sync → authenticated GET → validate → offline copy
```

| Responsibility | Implementation |
| --- | --- |
| Load the plan | [TripStore.swift](Traveling/TripStore.swift) decodes the bundled resource. Invalid dates, duplicate identifiers, unsafe ticket URL schemes and broken stay references fail the load. The app displays an error instead of silently losing stops. |
| Publish edits | [traveling-snapshot.js](../assets/traveling-snapshot.js) assembles the open itinerary. [traveling-sync.js](../assets/traveling-sync.js) compares revisions and saves scoped credentials in the publishing browser. |
| Download updates | [TripSync.swift](Traveling/TripSync.swift) stores the phone code in Keychain. It checks the HTTPS feed on foreground entry and on demand. A validated revision replaces the previous file atomically. |
| Interpret the schedule | [Trip.swift](Traveling/Trip.swift) holds Foundation types and calendar, stay, map and directions logic. There is no SwiftUI or networking dependency in this layer. |
| Coordinate screens | [TravelingApp.swift](Traveling/TravelingApp.swift) chooses the device’s local travel day on launch, falling back to day one outside the trip. The date menu and arrows change both Itinerary and Map. |
| Read and annotate | [ItineraryView.swift](Traveling/ItineraryView.swift) shows the timeline, visit details, external ticket links, hotel stays and the day note editor. |
| Explore a day | [DayMap.swift](Traveling/DayMap.swift) groups visits at identical coordinates under one selectable marker. The stop list and directions links remain accessible independently of MapKit. |

### Data boundaries

* The editable web plan remains the starting point. The exporter runs the checked-out plan and its hotel scheduler at development time. It never reads a browser profile. Only run it with trusted source. The adapter depends on the structure of the inline JavaScript. Review it when restructuring the page.
* The bundled plan contains 12 dates from April 12 through 23, 2027, five stays and 88 visits. There are 61 direct locations and 22 more visits with a hotel address point. Five entries have no coordinates. Coordinates are carried over from the site and may be approximate.
* Days use Gregorian calendar dates. Each clock string belongs to the stop’s local time. Missing, approximate and TBD times remain distinct. A flight can arrive on the following date. Never subtract two local flight clocks to calculate elapsed time.
* A stay includes its check-in night and excludes checkout. Two reservations at the same hotel have distinct identifiers. Official ticket links and entry targets do not prove a purchase.
* A visit ID identifies a specific occurrence within this snapshot. The source uses positional keys. Regenerating after inserting or deleting a stop can change its ID. Durable edits must never depend on those keys.
* Day notes are UTF-8 files in the app’s Application Support directory keyed by trip and calendar date. Writes use atomic replacement and complete file protection on iOS. A failed read disables saving. These notes stay separate from the bundle and can be lost on uninstall. They do not sync with the website.
* The app requests no GPS or background permission. A directions link passes the chosen destination to the selected provider. MapKit supplies the native map. The user manages offline areas in Apple Maps separately.

### Private service

The existing Personal API serves `/api/traveling` through nginx. It stores the validated itinerary in `~/personal-data/traveling-italy-2027.json` outside the web root. The optional `TRAVEL_DATA_PATH` must also point outside the web root. Requests use bearer credentials and a 512 KiB upload limit. The static development server serves the interface only.

Set `TRAVEL_ADMIN_KEY` in the service’s private `~/personal-data/vocabulary-api.env` for a dedicated publisher setup key. If unset it uses the existing `VOCAB_ADMIN_KEY`. An empty travel key disables the service. The browser stores only derived travel credentials. To revoke all travel codes, set a fresh, random `TRAVEL_ADMIN_KEY`, restart the Personal API, publish again and reconnect phones with the new code. A phone can replace a rejected code while keeping its saved itinerary.

## Refresh and verify

From the repository root, run the following checks on a Mac with Node, Python 3 and Swift installed.

```sh
node scripts/test-travel-snapshot.js
python3 -B scripts/test-travel-sync.py
bash ios/tools/check.sh
```

These checks cover browser edits, a temporary loopback API, snapshot drift, the project and shared scheme, [offline storage](Tests/TripTests.swift) and [phone requests](Tests/TravelFeedTests.swift). With the iOS Simulator SDK the shell script also builds the app without signing and verifies the bundled JSON. With Command Line Tools alone it reports the skipped build and attempts a Mac Catalyst type-check when the compatible SDK is present.

To refresh the bundled fallback for a new app release, regenerate the resource and review its diff and the expected test values before rebuilding.

```sh
node ios/tools/export-trip.mjs
bash ios/tools/check.sh
```

Open [Traveling.xcodeproj](Traveling.xcodeproj) in full Xcode and select the Traveling scheme and an iPhone simulator. For a physical iPhone, choose your signing team and verify the provisional bundle ID `com.homehomehooray.personal.Traveling` before installation. Keep that ID stable to retain access to the same app container. No signing keys are checked in.

The website deployment excludes the root `ios/` directory. A website deployment cannot install or update the app. The development HTTP server still serves the repository root. Keep private tickets, reservation codes, credentials and real note files out of this tree.

### First device checks

1. Cold-launch in airplane mode. Open April 14, check the Colosseum’s 08:30 entry target and save a bilingual day note. Relaunch and verify it persists.
2. Switch to April 16 and confirm the overnight hotel changes to MaPi Suites. Verify both Rome reservations in Stays.
3. On April 20, select the Florence hotel pin and verify the repeated visits are individually accessible. Check that an unmapped Tuscany pickup on April 21 has no directions action.
4. Online, compare the destination in both map apps. Test Apple Maps again with a downloaded area and no connection. Confirm the schedule remains usable if map tiles do not load.
5. Check large text, VoiceOver, light and dark appearances on a small iPhone. Test a failed note save before relying on notes in the field.
6. Pair the phone. Change a visit time and a website day note in the publishing browser. Check both on the phone after reopening, then relaunch in airplane mode. Verify that the phone’s own note is unchanged.
