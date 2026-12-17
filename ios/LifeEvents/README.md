# Life Events

Open `ios/LifeEvents.xcodeproj` and select the LifeEvents scheme for iPhone or Mac. The SwiftUI host embeds the same local timeline and editor on both platforms. A signed build with a stable bundle identifier and signing identity keeps each installation connected through Keychain. For device builds, select the Personal development team in Xcode. Use a matching Apple Development identity for Mac releases. The website deployment excludes `ios/`.

## Using the journal

- Choose a month or use search to find people, topics, years, and text. Imported dates that appear to be year placeholders are grouped under Yearly notes. Edit the event to confirm an exact date.
- Add a memory with the plus button or New event. Select multiple life areas when needed. Optional end dates, topics, lessons, and next steps stay with the event.
- Open a memory to edit or archive it. Journal sync lists user-archived memories for restoration. Hidden legacy topics and archived import duplicates stay outside the timeline.
- On Mac, use Command-N for a new event, Command-F to search, and Command-R to sync. Use the circular arrows for sync status and conflict review on either device.

## Storage and recovery

Changes persist locally before sync. The apps check for updates on launch, activation, reconnection, after edits, and every minute while active. The server uses a revision check and keeps the initial revision and 24 recent prior versions. Edits to separate fields can merge automatically. An overlapping edit pauses uploads until the user picks a version. Avoid removing the app or clearing its storage with pending edits.

Both apps use `/api/life-journal` on Personal. The old web table and its public data route remain separate. Never post a private journal to the legacy endpoint. The transfer page reads browser entries locally and offers a one-time JSON export. Keep that plaintext export outside any checkout, web root, and shared directory. Verify its SHA-256 and entry counts before using `server/life_journal.py initialize` on an empty store. Preserve every original ID. For exact duplicate imports, the redundant copy can carry `archived: true` and `duplicateOf` pointing to the retained ID.

Each installation needs its own random 32-byte secret represented as 64 lowercase hexadecimal characters. The server registration command takes the SHA-256 of that text on standard input. Register each new device under a distinct label. Pair through the native secure field or a private, owner-only `Library/Application Support/LifeEvents/Device.key` bootstrap file. Never bundle a key or put it in source control. The app removes the bootstrap after import. Keep the server and local accounts protected. The user data is readable by the server account and the local app.

`python3 server/life_journal.py status` on the server reports counts, the ID checksum, and recent reads. Compare with `Library/Application Support/LifeEvents/Status.json` in the app data directory. The receipt covers IDs and counts. It contains no note text. The local journal and any transfer backup are private.

## Offline checks

Run from the repository root. The UI tests use jsdom with a synthetic journal and a local in-memory bridge. The Swift test stubs network requests and uses an isolated temporary data directory.

```sh
work="$(mktemp -d)"
npm install --ignore-scripts --prefix "$work" jsdom@26.1.0
NODE_PATH="$work/node_modules" node --test ios/Tests/LifeEvents*Tests.cjs scripts/test-life-events-transfer.cjs
python3 scripts/test-life-journal-api.py
xcrun swiftc -module-cache-path "$work/Modules" ios/LifeEvents/JournalBridge.swift ios/Tests/LifeEventsBridgeTests.swift -o "$work/check-life-events"
"$work/check-life-events"
```
