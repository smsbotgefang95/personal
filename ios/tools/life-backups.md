# Life Compass backup and recovery

The Mac LaunchAgent runs at 02:15, 10:15 and 18:15 local time while the user is logged in. A missed run during sleep can start after wake. The Mac needs the login Keychain, SSH access to personal-prod, and iCloud Drive. The journal continues syncing through the Personal server. This job reads saved journal data and updates the server's existing journal verification receipt. That receipt covers the journal snapshot only.

The local folder is `~/Library/Application Support/LifeEventsBackups`. Its `Archives` folder keeps 30 daily snapshots, 12 month ends and year ends in UTC. The separate `Full` folder and `iCloud Drive/Life Compass Backups` keep encrypted snapshots, encrypted catalogs and shared encrypted media objects. Full copies are additive. Budget for new media and growing snapshots. Keep the complete directory together, including Objects. Removing one object may damage several restore points.

Each full restore point covers the current committed server journal, Mac LifeEvents AppleMedia files, original Apple Journal export media and completed server attachments. The source check rejects missing media references. This excludes unsynced device-only work, draft text, prior server revisions outside the snapshot, and links to third-party content. Old journal-only archives do not acquire historical attachments retroactively.

Read backup-status.json for the latest scheduled result. Only uploaded means macOS confirmed all expected files uploaded without errors or conflicts. The job checks local files and the Drive folder before checking upload status. An incomplete run leaves a log in errors.log and requests a macOS notification. After fixing a problem, run the following command.

```sh
launchctl kickstart "gui/$(id -u)/com.homehomehooray.personal.life-backup"
```

## Recovery

The encryption key is in the login Keychain. Keep an independent recovery key on a separate encrypted offline volume. Do not store the key in this folder, the repository, or iCloud Drive. Use an unused destination path on a mounted, protected volume. Replace the example paths below.

```sh
base="$HOME/Library/Application Support/LifeEventsBackups"
"$base/venv/bin/python" -I "$base/life_backup.py" export-key "/Volumes/Offline/LifeCompass.key"
```

For an independent recovery, download the complete backup folder first. Use the original filenames. Run verify-full with a .lcindex file, then restore-full into a new private directory outside iCloud. Omit --recovery-key and its argument on the original Mac when the login Keychain is available. An old .lebackup without a matching catalog supports only verify and restore.

```sh
catalog="/Volumes/Offline/Backup/YYYY-MM-DD-rNNN.lcindex"
"$base/venv/bin/python" -I "$base/life_backup.py" verify-full "$catalog" --recovery-key "/Volumes/Offline/LifeCompass.key"
"$base/venv/bin/python" -I "$base/life_backup.py" restore-full "$catalog" "/Volumes/Offline/Restore" --recovery-key "/Volumes/Offline/LifeCompass.key"
```

Restoring writes plaintext journal.json and AppleMedia into the new folder. It never writes to the live journal. Protect the restored folder and inspect its contents before any separate recovery operation. A failed restore can leave incomplete files. Use a fresh destination for the next attempt.
