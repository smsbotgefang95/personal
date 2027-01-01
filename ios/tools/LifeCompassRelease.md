# Life Compass releases

Run the coordinator from the Personal repository on the operator’s Mac. All worktrees share one release queue. The default command checks the live system without changing the website, installed apps or journal. It fetches Git references, creates a temporary checkout and saves a private local report.

```sh
python3 -B ios/tools/life_release.py --check
```

## Development slot handoff

Run the shared launcher as a standalone command after reserving and registering the task. Once the release ticket is written and locked, deployments and checks automatically release only this chat’s registered development slot, even while waiting behind another release. The original process owns the work through verification. No detached job, second submission or automatic reinstall is needed. GitHub-only tooling maintenance keeps its development slot.

After the release message, poll only the original process with empty input. Do not renew a surrendered slot. Report the shared receipt, including any incomplete checks. Before new editing, testing, manual QA or recovery work, start a fresh task slot and register Life Compass again. If the handoff fails, keep the normal lease and renewal rules. The build and visual FIFO remains mandatory.

## Automatic batching across chats

Use the current Personal workspace launcher for all linked worktrees, including those with an older copy. From another worktree, use the absolute path to the current launcher. Each chat still supplies exactly its own reviewed SHA and authorized targets. Never cancel, resubmit or manually combine waiting tickets. Keep the original process running to receive its result.

Mark active Life Compass work at the start of the task with `"$HOME/.codex/task-queue/queue" life` after obtaining a task slot. The shared queue also recognizes explicit Life Compass references in prompts and app source paths in tool requests. Only a ticket flag is stored. Ending or expiring the slot retires the flag.

When a deploy reaches the front it counts the other running, unexpired Life Compass task tickets on this Mac. For a fresh request with at least one peer, allow a fixed 120 seconds for additional submissions. With no peer, take the snapshot immediately. Never restart the timer. Missing task metadata falls back to ready requests only. Each deployment records the decision in collection.json. Checks and GitHub-only coordinator maintenance never start a timer.

**Retries of consolidated releases** skip the 120-second timer. The latest matching deployment receipt within one hour must show a failed group of at least two in the same repository. Match a still-current task ticket (even if a corrected commit has a new SHA) or the same reviewed commit. Keep targets identical except for narrower catch-up installs. Successful releases, unrelated jobs and checks do not trigger this shortcut.

If a prior participant is still active but has not submitted its corrected patch, wait only until it rejoins or stops, up to 20 seconds total. A complete group or catch-up starts immediately. The collection receipt records retry_of and rejoin_seconds. Only live submissions participate. Never infer authorization, reapply old SHAs or recover work from the prior receipt. A late submission keeps its own place in the queue.

The coordinator takes one final snapshot of consecutive waiting deployments from the same Git repository with identical target sets. Checks, different target sets, older clients and other repositories are FIFO boundaries. Requests arriving after the snapshot wait for the next group. Active deployments are never interrupted. A catch-up job can join a compatible group without contributing a commit.

The first process applies each distinct unpublished SHA in order in an isolated checkout. Overlapping patches that cannot be independently reversed, conflicts, or failed validation stop publication for the group. The coordinator generates assets and assigns a build once, pushes once and runs a single deployment across the agreed targets. All participants receive the shared report and exit status. Each chat must still verify its own feature. Record the shared revision and any outstanding device, recording or sync checks.

The private release folder contains requests.json, report.json and result.json. A follower's leader file points to the shared folder. If the publisher is interrupted, check GitHub history, the original SHAs, and the reports before recovery. Never replay an uncertain publication. Keep branches and reviewed commits until verified. If already published, use --deploy without --publish for authorized outstanding targets only.

For explicitly authorized GitHub-only coordinator maintenance use `--publish-tools FULL_REVIEWED_SHA`. A commit may change only the coordinator, its tests and this guide, or separately the complete Mac recording set (DockCapture.swift, deploy-life-mac.py, test-life-dock.py and LifeCompassMac.md). Never mix these groups. The commit must be directly based on current main. The shared release lock, validation and push checks apply. No app or website installation is performed.

## Publish a reviewed change

Use only after the operator authorizes deployment. Prepare and test one scoped, non-merge commit in an isolated worktree based on GitHub main. Inspect the full diff. For native UI work commit the canonical source, tests and dependencies. Leave version fields and generated copies out of the commit when possible. Run the generator locally for preview. The coordinator regenerates shared copies inside the release queue for source-only native changes. If the commit includes generated files, ensure the full set passes the generator’s check. Keep private data, secrets, unrelated edits and signing files out of Git.

```sh
git show --stat HEAD
git show HEAD
python3 -B ios/tools/life_release.py --deploy --publish "$(git rev-parse HEAD)"
```

The SHA must identify exactly the reviewed commit. The caller's branch is never pushed wholesale. The coordinator applies that commit to the current main in a disposable worktree, stops on conflicts, checks both device versions before assigning a native build number, and uses a fast-forward push. It validates the shared assets and approved icon before publishing. Conflicts require reviewing a fresh commit against the new base. After publication, resume with `--deploy` alone to avoid reapplying a cherry-picked change.

## Deploy or catch up from GitHub

```sh
python3 -B ios/tools/life_release.py --deploy
python3 -B ios/tools/life_release.py --deploy --targets mac iphone
python3 -B ios/tools/life_release.py --deploy --targets web
```

Choose **one** command matching the authorization. Keep Life Compass open and the Mac Dock visible, with the pointer away from it. Use the paired operator iPhone, signed Xcode setup, existing Python/Pillow tools, Node, Git, personal-prod SSH and the shared Codex queue. See [Mac safeguards](LifeCompassMac.md). The operator iPhone UDID is configured privately in `~/Library/Application Support/LifeCompassReleases/iphone-udid` (mode 0600). Never commit it or select an arbitrary connected device. The coordinator never launches iPhone Mirroring or writes journal data.

A release ticket spans publication, the production deploy script, signed builds, installation, verification and any catch-up passes. Only builds and Dock checks consume the shared build/visual queue. Launch the coordinator outside that queue. A second release waits even from another checkout. Do not cancel the first or delete tickets. Kernel locks free abandoned tickets after process exit. Manual commands from other machines or older chats cannot be prevented by a local queue.

The coordinator fetches main during deployment, rebuilds from a clean checkout if upstream advances, skips devices already at the exact version, and refuses a downgrade. After five unstable passes it exits incomplete. A publication already on main remains there if a later step fails. It never rolls back other releases.

## Paired iPhone connection recovery

The coordinator queries only the configured iPhone and the Life Compass bundle ID. Version and icon reads retry transient connection failures once after one second. Each attempt allows 7 seconds in devicectl with a 9-second process limit (19 seconds total per read). Locked, unpaired, signing and unknown failures stop immediately. The final device check remains independent.

An install command runs once per update. After a transport error, read the actual installed version before deciding whether the install succeeded. A delayed version change gets up to two additional observations while the previous version is still present. The report records a lost acknowledgement and whether the expected build was confirmed. Never replay an uncertain installation. A mismatched build, missing icon or stale journal confirmation remains incomplete. Recheck the shared receipt and current device state before a scoped recovery.

## Shared iPhone follow-up

When a report includes `follow_up`, the batch is incomplete. Report the path and release the chat task slot normally. Do not loop, resubmit, or hold the slot waiting for reconnection. A failed phone read skips the extra journal wait while still checking journal state. A publication or installation that never happened still needs separate recovery.

The private queue groups reports by repository, exact GitHub revision and paired phone under the release lock. For 60 seconds read-only checks share the pending result without extending the delay. Authorized deployments always perform their own safety checks. The next eligible check or deployment including iPhone automatically processes matching pending reports using its live version, icon and final version evidence. No background polling or automatic installation occurs. If idle, run the shared launcher with `--check --targets iphone` after reconnection. A newer revision cannot certify an older one. Inspect the linked evidence and original receipts separately. Phone verification alone never clears journal, recording or other failures.

## Website recovery across chats

The production tracking revision may lag GitHub only by changes confined to the coordinator files and Mac recording set listed above. Verification checks ancestry, compares a SHA-256 manifest of the static nginx tree with the clean checkout, and still checks live HTTP and Life Compass assets. The manifest follows deploy.sh exclusions, ignores generated site-revisions.json and server CPython bytecode caches and checks presence only for the two runtime-managed vocabulary and English data files. The report lists actual revisions and any tooling difference. Never infer that website equivalence verifies native apps.

Website-only recovery without a new commit checks the live result under the same FIFO lock. Compatible waiting chats share a receipt. Later requests verify the existing deployment again and skip deployment if current. A failed network probe or divergent history stops recovery. Do not resubmit another chat’s request.

## Verification and recovery

Each run prints its private report location under `~/Library/Application Support/LifeCompassReleases/`. Each pass records the commit, target results, and any errors. Build logs, iPhone icon and Mac installer logs are kept privately. The installer log identifies its separate private Dock evidence folder. Never commit those files.

- Check the final pass, earlier failures and any identical-build retry. For a website release verify the feature on the live page in addition to the HTTP, production revision and served asset checks. Use the shared visual queue for visual QA and follow tab cleanup rules.
- Check each device’s bundle ID, version and build. Inspect the actual iPhone icon, Mac Dock image and recording result. A status check verifies Mac resources but does not replay or certify an earlier installation recording. A failed exchange verification triggers one identical-build retry if still safe. An unresolved recording remains pending. Preserve the evidence and follow the Mac safeguards, never bypass the installer.
- Journal success requires both paired devices to report the current server revision with clean state. The coordinator reads only confirmation metadata into its report. An offline or dirty device remains pending. Recheck after it reconnects. Do not write journal data to force a confirmation.
- On failure, resolve the named blocker, fetch the latest status and retry only authorized targets. A limited run does not certify omitted targets. Confirm all three with a final read-only check. Never treat an earlier receipt as current.

## Isolated tests

```sh
"$HOME/.codex/build-queue/queue" run "Life Compass release tests" python3 -B ios/tools/test-life-release.py
```

The tests use temporary directories, a disposable local Git remote, subprocesses for FIFO checks and simulated deployment tools. They do not publish to GitHub, deploy the website or install apps.
