# Financial Compass and QuickBooks Online

## Production

The production and sandbox workers are independent. Each has its own Mac login Keychain key, encrypted state, company binding, API host, callback, local cookie, worker entry point and LaunchAgent. The application uses the Accounting scope and issues only GET requests for CompanyInfo, ProfitAndLoss and BalanceSheet. It never edits records or processes payments. It reads these resources after connecting and daily at 6 a.m. Eastern. Keep this Mac signed in with the login Keychain available for daily updates.

1. Use the Personal deployment script to install the HTTPS relay. Register `https://personal.homehomehooray.com/api/financial-compass/quickbooks/callback` as a **Production** redirect URI for Financial Compass in Intuit. Keep any existing URIs.
2. Run the following on the Mac from the reviewed Personal release.

```sh
/opt/homebrew/bin/python3 -I -B server/financial_compass/install.py --production
worker="$HOME/Library/Application Support/Financial Compass/QuickBooks Production/financial_compass/production.py"
/opt/homebrew/bin/python3 -I -B "$worker" setup
```

3. Open [the production setup page](http://localhost:8766/quickbooks/) on this Mac while the command is running. Enter the company ID linked to the workspace and the Production credentials directly on the local form. Choose that same company at Intuit. A mismatched company ID stops the exchange. Decline browser password saving. Stop an abandoned setup with Control-C.
4. Check `/opt/homebrew/bin/python3 -I -B "$worker" status` in the same shell. A complete sync should list all three resources. Replace `status` with `sync` for a manual update or `scheduled` for a due check. The LaunchAgent is named `com.homehomehooray.financial-compass.quickbooks.production`.

The HTTPS relay receives only the OAuth callback and a separate claim request. It holds a temporary authorization code, company ID and random state in memory for up to 120 seconds. It redirects the browser to the local worker with just a random ticket. The originating Mac also needs the private proof matching the OAuth state to claim the response over HTTPS. The worker checks the browser session, returned state and company ID before exchanging the code directly with Intuit. No OAuth access or refresh token, app secret, or financial report is sent to the relay. Never log callback URLs or enable proxy request logging for these paths.

Use `disconnect` with **production.py** to pause production reads and revoke the production grant only. A confirmed disconnect removes OAuth tokens and retains encrypted app credentials, the company binding and the last complete snapshot. `reconnect` reuses those credentials and requires the same company. A pending disconnect blocks all reads and requires an explicit retry. The same operational safeguards below apply separately to each environment. Never copy state files or Keychain entries between them.

## Sandbox

This worker keeps one QuickBooks Online sample company on this Mac. After setup, it reads the company profile, Profit and Loss and Balance Sheet. Each report uses the default period and accounting basis returned by Intuit, preserved in the report header. The worker keeps only the latest complete snapshot. It does not write accounting data, initiate payments, upload records or contact the production accounting API.

## First connection

Run these commands as the logged-in Mac user from the Personal repository root. Installation requires Homebrew Python 3.9 or later and the Swift toolchain. The installer creates a private worker directory, a Keychain entry for its encryption key and a login LaunchAgent. Rerun the installer to update the Python worker after source changes.

```sh
/opt/homebrew/bin/python3 -I -B server/financial_compass/install.py
worker="$HOME/Library/Application Support/Financial Compass/QuickBooks Sandbox/financial_compass/run.py"
/opt/homebrew/bin/python3 -I -B "$worker" setup
```

Use [the setup page](http://localhost:8765/quickbooks/) in Chrome on this Mac only while the setup command is running. The registered development redirect URI must match `http://localhost:8765/quickbooks/callback` exactly. Enter the app's Development keys on the local form and choose the sandbox company in Intuit. Do not paste keys, authorization URLs or tokens into chat or command arguments. Decline any browser password-saving prompt.

Intuit grants the Accounting scope. The worker limits accounting requests to three GET routes on the sandbox. Setup checks the company profile before saving the connection. A different company cannot replace an enrolled company. After the result page opens successfully the temporary web server stops. Closing the browser during setup leaves the listener available. Press Control-C in its terminal to stop it.

## Disconnect and reconnect the sandbox

Run the following command in Terminal to disconnect the enrolled sample company. It pauses both scheduled and manual reads before asking Intuit to revoke the latest refresh token. Upon confirmation the worker removes both OAuth tokens from its encrypted record. It keeps the company binding, Development keys and last complete snapshot encrypted on this Mac. Repeating a confirmed disconnect is safe.

```sh
worker="$HOME/Library/Application Support/Financial Compass/QuickBooks Sandbox/financial_compass/run.py"
/opt/homebrew/bin/python3 -I -B "$worker" disconnect
/opt/homebrew/bin/python3 -I -B "$worker" status
```

If status says the disconnect is unconfirmed, the worker retains only the refresh token of the pair for a manual revocation retry. Both sync paths and new sign-ins stay blocked. Check connectivity and Keychain access, then run `disconnect` again. If Intuit continues to reject revocation, check the sample company's connected apps and resolve the grant with Intuit before proceeding. Never edit the encrypted record.

After a confirmed disconnect, or when status requests a new sign-in following an expired grant, start the temporary reconnect page.

```sh
worker="$HOME/Library/Application Support/Financial Compass/QuickBooks Sandbox/financial_compass/run.py"
/opt/homebrew/bin/python3 -I -B "$worker" reconnect
```

Open [the reconnect page](http://localhost:8765/quickbooks/) on this Mac. Select **Reconnect to QuickBooks** and approve the same sandbox company in Intuit. The worker reuses the encrypted Development keys. Use `setup` instead if those keys changed. Canceling sign-in or selecting a different company leaves the saved record unchanged. A successful reconnection reads the company profile and both reports immediately. Check `status` for the last complete sync and any retry message. The existing daily schedule resumes automatically if enabled.

## Check or pause

The commands below use the installed worker. Status shows only sync timing, report row counts, the number of trace IDs captured and any action needed. An idle scheduled job is normal between checks. The last exit code by itself does not demonstrate a successful connection.

```sh
worker="$HOME/Library/Application Support/Financial Compass/QuickBooks Sandbox/financial_compass/run.py"
/opt/homebrew/bin/python3 -I -B "$worker" status
launchctl print "gui/$(id -u)/com.homehomehooray.financial-compass.quickbooks.sandbox" | grep -E 'state =|runs =|last exit code'
```

Use `sync` in place of `status` for an immediate read. Use `scheduled` to check whether a refresh is due. To pause the schedule across logins and keep the encrypted snapshot, run the following when no sync is in progress.

```sh
target="gui/$(id -u)/com.homehomehooray.financial-compass.quickbooks.sandbox"
launchctl disable "$target"
launchctl bootout "$target"
```

To resume, run `launchctl enable "$target"` in the same shell and rerun the installer. Pausing leaves the Intuit authorization in place. Use `disconnect` to revoke that authorization. Keep the Keychain item and the installed helper as long as you need the encrypted state.

## Schedule and failure handling

The worker checks on login and every half hour. It performs one successful update per period beginning at 6 a.m. in America/New_York, including daylight saving changes. If the Mac sleeps or is powered off, the next available check catches up with the latest snapshot. The Mac user must be logged in with the login keychain accessible. Missed days are not reconstructed.

Concurrent processes share an exclusive file lock. A refresh saves both new tokens before another accounting call. A rejected access token can trigger one renewal per run. A revoked or expired refresh token pauses API calls until you reconnect. Temporary errors retain the prior snapshot and retry after 30 minutes, doubling up to six hours. An interrupted token rotation or a failed local save can require a new sign-in. See [Intuit's token guidance](https://help.developer.intuit.com/s/article/Validity-of-Refresh-Token) and [Apple's scheduling guide](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html).

## Storage and scope

The installed files live under `~/Library/Application Support/Financial Compass/QuickBooks Sandbox/`. The worker uses CryptoKit AES-256-GCM and a separate login Keychain item. The private directory has mode 0700. The mode 0600 file `state.aesgcm` holds the development credentials, company ID, tokens, expirations, latest snapshot and sync diagnostics. A temporary encrypted file replaces it atomically. Failed authentication of the file stops access. The installer will not regenerate a key over an existing record or silently replace a changed helper.

Treat the local Mac account as trusted. Any program running as this user that can invoke the helper and access the unlocked Keychain may be able to decrypt the file. Do not put the worker's private directory in a website, repository or shared folder. The source directory alone contains no runtime state. Web deployment does not install this Mac worker or enable live company access.

## Test

From the repository root, run the following. Tests mock Intuit. The native test uses the installed Mac helper with a temporary synthetic record and skips when the helper is absent.

```sh
/opt/homebrew/bin/python3 -B -m unittest discover -s server/financial_compass -t server
```
