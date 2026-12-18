# Citizenship Prep for iPhone

Open [Citizenship.xcodeproj](../Citizenship.xcodeproj) in Xcode. Select the **Citizenship** scheme and an iPhone running iOS 17 or later. For a physical iPhone, select your team under **Signing & Capabilities** and press **Run**. Keep the team and bundle ID the same when installing updates. The website deployment excludes `ios/` and won’t install the app.

## Study and listen

The [Personal study page](https://personal.homehomehooray.com/citizenship-interview-prep.html) supplies the 100-question 2008 civics set. The app clarifies the Chinese wording of questions 38 and 57 and the translation of answer 61. Check [USCIS test versions and updates](https://www.uscis.gov/citizenship/testupdates) before relying on this deck. The 2025 test uses a different set. This app is an independent study aid.

- **Study** lists bilingual flashcards. Search by number, English or Chinese text. Filter by topic or status. Opening a card repeats its question and answer. Pause stops playback and Repeat starts again. Back and Next repeat the newly selected card. Hold the playback button for iPhone voice or the learned queue on a learned card. Tap **Show answer**, choose a status, then tap **Next**. Tap **中文** to hide or show translations. Study counts and listening queues follow the website’s filter buttons. Unmarked questions stay in **Auto** until you choose a status. The vocabulary suggestion appears on the open card. **Return to Auto** clears a manual mark.
- **Words** lists 407 terms by frequency or alphabetically. Tap a word to hear either language, change its status or open questions containing it. The app includes Chinese meanings for the 213 entries missing a translation in the source.
- **Play all learned** under the Study count plays all questions you marked Learned in question order. The play button on a learned row or card starts with that question and wraps around to include every learned question. Both actions open the Learned queue in Listen and select YouTube when online. Other Study clips are single previews.
- **Listen** starts with **YouTube** selected. Study and Listen play the original question and answer together using the website’s saved timings. Keep the player visible and the screen unlocked. In Listen, choose a group or use **Queue** to start at a specific question. Shuffle and repeat apply to the queue. Dismissing a completed queue resets it to the beginning.
- **iPhone voice** works offline and with the screen locked. Select it in Listen to use speech in both Study and Listen for this session. Set the language mode, speed and thinking time there. Without a network connection, starting a question uses iPhone speech automatically. If a recording stops or fails to load, switch to speech from the player. Answer-only buttons, practice prompts and individual words always use speech. Install English and Mandarin voices before relying on offline speech.
- **Practice** includes a spoken, self-graded mock interview and a multiple-choice quiz. Each round draws 10 questions at random. Interview practice uses 91 prompts, excluding nine that need local or current answers. The quiz uses 35 questions with unambiguous alternatives. Missed questions can be retried or explicitly marked for review. **Word Drop** asks you to match the spoken English word to a Chinese meaning. Your best score stays on this iPhone.

## Optional sync

Open the cloud in **Study** or **Words** and enable **Sync with Personal**. Anyone using the Personal website can see and change the shared question and word marks. The app downloads marks and vocabulary corrections and uploads pending marks. It checks after edits, on return to the foreground, about every 30 seconds while open and on pull-to-refresh. Select **Sync now** to retry.

Offline edits are saved to a protected file on the phone. On first sync, the website imports local word marks that differ from its built-in defaults. The phone imports its saved edits, including explicit returns to Auto. Both use stable word IDs independent of spelling and translation edits. The server checks each edited word against its previous mark. If the same word changed differently on both devices, choose which to keep in **Study settings** or on the vocabulary page. The page checks for new word marks while visible, on return and when you select **同步进度**.

Question updates still use the original API. Simultaneous question edits can overwrite each other, so let one device finish syncing before editing the same question on another. Refresh the website to see new question marks. Automatic question suggestions are calculated from word progress. Game scores and reading position stay local. Turning sync off keeps local data. Removing the app can erase local progress and unsent changes.

## Checks

From the repository root on a Mac with Xcode and Node, run `bash ios/tools/check-citizenship.sh`. The script checks the exported content, four offline Swift test programs and the simulator build, including bundled resources and the audio background mode. Pass `--models-only` to skip Xcode. The sync tests use mock responses. Run **Product → Test** in Xcode with an iPhone simulator to exercise navigation across all four tabs with temporary progress and sync off.

After changing the website’s built-in content, run `node ios/tools/export-citizenship.mjs` and review the generated JSON. The exporter uses Node’s VM to run selected trusted local site functions. Keep the website’s zero-based question IDs stable for sync. Review quiz answers whenever the source deck changes.

For a device check, play a Study recording and verify it stops at the end of the question and answer. In **Listen**, check that YouTube advances to the next selected question. Switch to **iPhone voice**, lock the phone and verify pause, resume and skip. Repeat offline with both voices installed.
