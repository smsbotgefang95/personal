# Traveling for iPhone

The first build answers three questions on the road. What is planned today? Where is that stop? Where am I staying tonight?

The iPhone app is a SwiftUI project for iOS 17 and later. It runs independently of Safari. The schedule, bilingual descriptions, hotel addresses and saved day notes work without a server. Maps, external directions and ticket sites have their own connectivity requirements. There is no bundled street map.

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
```

| Responsibility | Implementation |
| --- | --- |
| Load the plan | [TripStore.swift](Traveling/TripStore.swift) decodes the bundled resource. Invalid dates, duplicate identifiers, unsafe ticket URL schemes and broken stay references fail the load. The app displays an error instead of silently losing stops. |
| Interpret the schedule | [Trip.swift](Traveling/Trip.swift) holds Foundation types and calendar, stay, map and directions logic. There is no SwiftUI or networking dependency in this layer. |
| Coordinate screens | [TravelingApp.swift](Traveling/TravelingApp.swift) chooses the device’s local travel day on launch, falling back to day one outside the trip. The date menu and arrows change both Itinerary and Map. |
| Read and annotate | [ItineraryView.swift](Traveling/ItineraryView.swift) shows the timeline, visit details, external ticket links, hotel stays and the day note editor. |
| Explore a day | [DayMap.swift](Traveling/DayMap.swift) groups visits at identical coordinates under one selectable marker. The stop list and directions links remain accessible independently of MapKit. |

### Data boundaries

* The editable web plan remains the starting point. The exporter runs the checked-out plan and its hotel scheduler at development time. It never reads a browser profile. Only run it with trusted source. The adapter depends on the structure of the inline JavaScript. Review it when restructuring the page.
* Version 1 contains 12 dates from April 12 through 23, 2027, five stays and 88 visits. There are 61 direct locations and 22 more visits with a hotel address point. Five entries have no coordinates. Coordinates are carried over from the site and may be approximate.
* Days use Gregorian calendar dates. Each clock string belongs to the stop’s local time. Missing, approximate and TBD times remain distinct. A flight can arrive on the following date. Never subtract two local flight clocks to calculate elapsed time.
* A stay includes its check-in night and excludes checkout. Two reservations at the same hotel have distinct identifiers. Official ticket links and entry targets do not prove a purchase.
* A visit ID identifies a specific occurrence within this snapshot. The source uses positional keys. Regenerating after inserting or deleting a stop can change its ID. Durable edits must never depend on those keys.
* Day notes are UTF-8 files in the app’s Application Support directory keyed by trip and calendar date. Writes use atomic replacement and complete file protection on iOS. A failed read disables saving. These notes stay separate from the bundle and can be lost on uninstall. They do not sync with the website.
* The app requests no GPS or background permission. A directions link passes the chosen destination to the selected provider. MapKit supplies the native map. The user manages offline areas in Apple Maps separately.

## Refresh and verify

From the repository root, run the following checks on a Mac with Node and Swift installed.

```sh
bash ios/tools/check.sh
```

The script checks for snapshot drift, lints the project and shared scheme, and runs [Foundation regression tests](Tests/TripTests.swift). With the iOS Simulator SDK it also builds the app without signing and verifies the bundled JSON. With Command Line Tools alone it reports the skipped build and attempts a Mac Catalyst type-check when the compatible SDK is present.

After a deliberate web itinerary change, regenerate the resource and review its diff and the expected test values before rebuilding.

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

## Path to shared editing

1. Replace the web page’s inline plan with one versioned data source consumed by both clients. Assign permanent IDs to trips, visits, places and reservations before adding cross-device edits.
2. Provide an explicit preview and import of browser-only additions, notes, reorderings, time overrides and route preferences. Flag ambiguous matches for review. Leave existing browser storage untouched.
3. Add authenticated per-user access and server revisions. Cache the last validated plan locally. Stage edits offline with unique operation IDs. Retry idempotently and surface conflicting edits instead of overwriting either copy.
4. Add private ticket storage and reminders only after establishing access and local-time rules. Keep ticket documents out of the public static site.
