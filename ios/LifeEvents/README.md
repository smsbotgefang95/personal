# Life Events

Open `ios/LifeEvents.xcodeproj` and select the LifeEvents scheme for iPhone or Mac. The SwiftUI host embeds the same local timeline and editor on both platforms. A signed build with a stable bundle identifier and signing identity keeps each installation connected through Keychain. For device builds, select the Personal development team in Xcode. Use a matching Apple Development identity for Mac releases. The website deployment excludes `ios/`.

## Using the journal

People lists possible duplicates automatically. Open **Merge people** to compare the spellings, counts and a recent memory for each. **Select pair** fills in the two names and a suggested spelling to keep. Check the affected memories and confirm before anything is merged. **Different people** hides only that suggestion across your devices. Open the Different people list and choose **Restore** to reconsider it. Changing this list requires a connection and leaves the events and latest merge undo intact.

Suggestions run locally using visible People tags and their shared contacts. They include spelling and punctuation differences, shortened names, initials, reordered names and matching Chinese or Latin parts of bilingual tags. The rules can miss matches and can pair different people. You can still choose names manually. Hidden and archived memories supply no suggestions or examples.

- Choose a month or use search to find people, topics, years, and text. Imported dates that appear to be year placeholders are grouped under Yearly notes. Edit the event to confirm an exact date.
- Use + or New entry to choose Write in Journal or Add Life Event. Every saved entry requires at least one life area. Journal entries use free-form paragraphs, an optional title and an editable local date and time. Life events retain bullet notes and optional end dates. Existing records count as life events without migration.
- Filter the current month by All, Life Events, Journal or Favorites (bookmarks). Timed entries appear newest first within a day, followed by date-only events.
- Journal writing and edits autosave as drafts. Back keeps your draft. Resume from the timeline, use Done to save, or confirm Discard draft. One new draft and separate edits can be kept at a time. Drafts do not sync. Native drafts use a private Drafts.json beside the device cache. Browser drafts use session storage in this tab and survive a reload. Save before closing the tab or disconnecting.
- In People, search for a name and choose it, or use Add to create a tag for a new person. A tag’s × removes that person from this memory only. You can paste a comma-separated list. Save to apply the changes, or cancel to leave the memory unchanged.
- To combine different names for one person, open People → Merge people. Select two or more names, choose the spelling to keep or enter a new one, then review the affected memories and confirm online. Only matching People tags change, including in hidden and archived memories. Former names remain searchable. Undo last merge restores the original tags if the affected People lists have stayed unchanged. Each new merge replaces the previous undo.
- Open a memory to edit or archive it. Journal sync lists user-archived memories for restoration. Hidden legacy topics and archived import duplicates stay outside the timeline.
- On Mac, use Command-N for a new entry, Command-F to search, and Command-R to sync. Use the circular arrows for sync status and conflict review on either device.

## Storage and recovery

Changes persist locally before sync. The apps check for updates on launch, activation, reconnection, after edits, and every minute while active. The server uses a revision check and keeps the initial revision and 24 recent prior versions. Edits to separate fields can merge automatically. An overlapping edit pauses uploads until the user picks a version. Avoid removing the app or clearing its storage with pending edits.

Both apps and the paired Life Events page use `/api/life-journal` on Personal. The public data endpoint is retired. The transfer page reads browser entries locally and offers a one-time JSON export. Keep that plaintext export outside any checkout, web root, and shared directory. Verify its SHA-256 and entry counts before using `server/life_journal.py initialize` on an empty store. Preserve every original ID. For exact duplicate imports, the redundant copy can carry `archived: true` and `duplicateOf` pointing to the retained ID.

Each installation needs its own random 32-byte secret represented as 64 lowercase hexadecimal characters. The server registration command takes the SHA-256 of that text on standard input. Register each new device under a distinct label. Pair through the native secure field or a private, owner-only `Library/Application Support/LifeEvents/Device.key` bootstrap file. Never bundle a key or put it in source control. The app removes the bootstrap after import. Keep the server and local accounts protected. The user data is readable by the server account and the local app.

`python3 server/life_journal.py status` on the server reports counts, the ID checksum, and recent reads. Compare with `Library/Application Support/LifeEvents/Status.json` in the app data directory. The receipt covers IDs and counts. It contains no note text. The local journal and any transfer backup are private.

## Pairing the website

Click Connect this browser on the Life Events page in the intended browser profile. Verify the request ID in that tab. Within ten minutes, use `python3 server/life_journal.py approve-web REQUEST_ID LABEL` as the Personal service user on the server. Pick a unique label for this browser. Only the browser holding the matching secure cookie receives access. Use Disconnect browser or `python3 server/life_journal.py revoke-web LABEL` to end the session. Sessions expire after 180 days. Pair again on expiry or after clearing cookies.

The website opens the same timeline as the apps. Table view keeps the original topic and year filters, insights and area signals. Both views use the private server copy and the same browser pairing. Each checks on focus and every 30 seconds while visible. Online saves wait for server confirmation and preserve unrelated fields. If a save fails, keep the tab open and retry. Browser-only entries from before this switch remain in the old local storage as a backup. The transfer page requires a paired browser and never writes to the server.

The original import and display options live in a separate private file. To provision it on a fresh server, pipe the verified output from the release checkout over SSH. The installer only accepts the pinned historical package and never replaces the journal.

```sh
node -e "process.stdout.write(JSON.stringify(require('./scripts/life-events-export.cjs').webResources()))" | ssh personal-prod 'cd /home/dev1/personal && python3 server/life_journal.py install-web-data'
```

## Shared timeline on the web

The site uses `life-events.html` for the journal and `life-events-table.html` for the table. The browser adapter in `assets/life-browser.js` keeps edits in memory and uses the same revision and field comparison logic as the native apps. It waits for server confirmation and reuses the draft ID across retries. The browser does not persist journal contents.

After editing the UI in `ios/LifeEvents/Web`, the website wrapper, or the browser adapter and styles, run `node scripts/build-life-timeline.cjs`. It updates the shared markup in `life-events.html`, the generated `assets/life-timeline` and `assets/life-people` scripts and styles, the shared `assets/life-merge.js` logic, and the cache keys for both web views. Only presentation code and the journal model are bundled. The website and app keep separate network policies.

## Offline checks

Run from the repository root. The UI tests use jsdom with a synthetic journal and a local in-memory bridge. The Swift test stubs network requests and uses an isolated temporary data directory.

```sh
work="$(mktemp -d)"
npm install --ignore-scripts --prefix "$work" jsdom@26.1.0
node scripts/build-life-timeline.cjs --check
NODE_PATH="$work/node_modules" node --test ios/Tests/LifeEvents*Tests.cjs scripts/test-life-events-transfer.cjs scripts/test-life-journal-ui.cjs scripts/test-life-journal-timeline.cjs
python3 scripts/test-life-journal-api.py
python3 scripts/test-life-journal-browser.py
xcrun swiftc -module-cache-path "$work/Modules" ios/LifeEvents/JournalBridge.swift ios/Tests/LifeEventsBridgeTests.swift -o "$work/check-life-events"
"$work/check-life-events"
```
