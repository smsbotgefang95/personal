# Codex Desktop Instructions

## Local Testing

Whenever working on this project, start a local static development server for testing even if the operator does not explicitly ask for one.

Use this command from the repo root:

```bash
python3 -m http.server 8015
```

Then test pages through the local server instead of opening files directly:

- `http://localhost:8015/`
- `http://localhost:8015/citizenship-interview-prep.html`

If port `8015` is already in use, use the next available port and report the URL. Keep the server running after testing so the operator can continue using it locally. Do not stop the local static development server unless the operator explicitly asks you to stop it.

Current local server note: port `8015` is already in use, so the active local server for this workspace is running at `http://localhost:8016/`. Use that server for local testing unless it stops or becomes unavailable.

## Response Style

When a code change has been made but is not committed or deployed yet, end the response with this sentence as its own final paragraph:

Do you want to deploy the code change?

## Deploy

For Life Compass (Life Events), when the operator says `deploy`, deploy the website to production and install the update on both the MacBook and the operator’s iPhone by default. This request authorizes all three targets without separate confirmation. If the operator specifies a narrower scope, update only the requested targets. Follow the release safeguards below and verify and report each target separately.

For other projects on this site, `deploy` defaults to deploying the website to production.

### Production Details

- Production SSH alias: `personal-prod`
- Production server: `dev1@217.216.82.144`
- Production checkout: `/home/dev1/personal`
- Production URL: `https://personal.homehomehooray.com`
- The remote server pulls from GitHub using its deploy key.

### Git Workflow Before Deploy

Before running deploy, make sure all intended local changes are committed, merged into `main`, and pushed to GitHub. Uncommitted, unmerged, or unpushed changes will not deploy.

1. Check the current branch and worktree:

   ```bash
   git status
   git branch --show-current
   ```

2. If there are intended changes, commit them.
3. Make sure the changes are on `main`. If working on another branch, merge that branch into `main`.
4. Push `main` to GitHub:

   ```bash
   git push origin main
   ```

Do not deploy until `main` on GitHub contains the changes that should go live.

### Deploy Command

Run:

```bash
ssh personal-prod 'cd /home/dev1/personal && ./deploy.sh'
```

The deploy script is the source of truth for deployment behavior. Do not duplicate its logic in Codex Desktop. Let it pull the latest GitHub changes, sync files into the nginx web root, update nginx, reload nginx, and refresh SSL if needed.

### Verification

After the deploy command finishes, verify the site responds:

```bash
curl -I https://personal.homehomehooray.com
```

Report the deploy result and the HTTP status from the verification request.

Do not stop the local static development server after deployment unless the operator explicitly asks you to stop it.

## Environment Notes

### SSH Setup For New Machines

If `personal-prod` is not configured on the current machine, add this entry to `~/.ssh/config`:

```sshconfig
Host personal-prod
  HostName 217.216.82.144
  User dev1
  IdentityFile ~/.ssh/id_ed25519_personal
  IdentitiesOnly yes
```

Then verify access:

```bash
ssh personal-prod 'pwd && ls /home/dev1/personal'
```

This alias is project-specific. Do not reuse another project's alias, such as `hub-prod`, even if it points to the same server.

### Sudo Setup

The server has limited passwordless sudo configured for `/home/dev1/personal/deploy.sh` through `/etc/sudoers.d/personal-deploy`.

If deploy prompts for a sudo password, the server-side sudoers rule is missing or no longer matches `deploy.sh`. Fix `/etc/sudoers.d/personal-deploy` on the server before retrying unattended deploy.

## Smart Shopping Image Requirements

When adding or replacing food pictures in Smart Shopping, use a square (1:1) image with a genuinely transparent background (alpha channel), no background color, and no colored tile behind the picture. Apply this default without asking the operator to repeat it.

## Life Compass server-side sync

- For every authorized server-side change to shared Life Compass data, including tags, imports and repairs, use the running journal service’s normal save and notification flow. Each successful save must call `life_journal.published(...)` in the running service to wake active clients and queue silent sync notifications for all registered devices, including the Mac and iPhone.
- Never write `journal.json` directly, call `life_journal.save(...)` alone or rely on a short-lived script’s notification queue. If the normal flow is unavailable, report the blocker before writing.
- Verify the saved revision and check each device’s sync confirmation separately. Report any pending or unverified device. A queued or accepted notification alone does not confirm sync.

## Life Events updates

Preserve the approved Pink Bow icon on both Mac and iPhone. Use the pink satin bow artwork in `ios/LifeEvents/Assets.xcassets/PinkBow.appiconset` from approved commit `9d64070923d1bf8c7fd43d682ea9e86c362831dd`.

- Before building from any checkout, confirm that `ASSETCATALOG_COMPILER_APPICON_NAME` is `PinkBow` for both platforms in every build configuration. Verify `ios/LifeEvents/PinkBow.sha256` against the approved commit, then run `(cd "$release_root/ios/LifeEvents" && /usr/bin/shasum -a 256 -c PinkBow.sha256)`. Keep existing Xcode checks enabled. The legacy `check-life-events-icon.sh` checks a separate asset set. Never use its `--apply` option to restore Pink Bow or regenerate checksums from a candidate build. Stop if verification fails.
- Keep the newest app changes. Check both installed versions before assigning a higher build number and again before installing to avoid overwriting a concurrent update. Verify the candidate icon set again before installation.
- After installation, inspect the actual Mac Dock tile and the iPhone icon returned by `xcrun devicectl device info appIcon` for com.homehomehooray.personal.LifeEvents. Confirm both show the approved Pink Bow artwork. Version numbers alone cannot verify artwork.

## Mac and iPhone update suggestions

Never automatically suggest the next build number. Suggest an app update only after verifying that a newer build of that app is published on GitHub main and that the user's Mac or iPhone is running an older build. Recommend updating only the devices confirmed to be behind. If neither device is confirmed to be behind, omit the suggestion, including in follow-up prompts.

## All iPhone app updates

Whenever updating any of the user's iPhone apps, including new apps, publish the complete matching source, Xcode project, bundled resources, shared dependencies, tests and supporting tools to the owning repository’s GitHub main branch in the same task. Build from the exact source being published. Check installed and upstream versions before starting and before installation. Preserve newer changes and release-specific safeguards, including Life Events icon checks. Exclude personal records, secrets, signing material and unrelated work.

After installation, verify the bundle ID, version and build on the physical iPhone. Fetch GitHub main and compare the full app inputs with the build checkout. Report the installed version, build and verified commit. If either side is blocked or differs, report the discrepancy and do not claim synchronization. This standing instruction does not authorize website deployments or unrelated device changes.

## All Mac app updates

Whenever updating any of the user's Mac apps, including new apps, publish the complete matching source, Xcode project or build configuration, bundled resources, shared dependencies, tests and supporting tools to the owning repository’s GitHub main branch in the same task. Build from the exact source being published. Check installed and upstream versions before starting and before installation. Preserve newer changes and release-specific safeguards, including Life Events icon checks. Exclude personal records, secrets, signing material and unrelated work.

After installation, verify the installed Mac app's bundle ID, version and build on the MacBook. Fetch GitHub main and compare the full app inputs with the build checkout. Report the installed version, build and verified commit. If either side is blocked or differs, report the discrepancy and do not claim synchronization. This standing instruction does not authorize website deployments or unrelated device changes.

## Web app release verification

For every authorized web app update, publish the complete matching source and build inputs to GitHub main. Verify the deployed revision, served assets and relevant live behavior against GitHub after deployment. Report the verified commit and any differences or blocked checks. Keep secrets, runtime data and unrelated changes out of Git. Preserve existing approval and deployment safeguards.
