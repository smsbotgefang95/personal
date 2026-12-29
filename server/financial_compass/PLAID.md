# Daily Financial Compass imports

The Mac worker uses the seven existing Plaid connections. It only reads the products already enabled on them. It never opens Link, updates the Plaid CLI cursor, changes Monarch or writes to QuickBooks. Ordinary reads use a restricted list of endpoints. Only failure recovery can request a refresh.

| Source | Data saved locally |
| --- | --- |
| Fidelity and Merrill | Current holdings and account balances, investment transactions refreshed over 45 days |
| CIT Bank, Bank of America, Chase, Citi and Capital One | Cached current balances and incremental transactions, with a separate cursor for each connection |

The Apple Wallet import runs independently. Data stays separated by provider and account. Business, personal and unidentified accounts are never summed into a household spending figure. A successful local import can still contain older bank data. Check the provider's last successful update as well as the Mac's read time.

## Mac operation

Install from the published Personal checkout as the Mac login user with an existing private Plaid CLI production configuration. Initial enrollment requires exactly one connection for each configured institution. The worker saves the seven Item identities in encrypted state and cannot silently switch to new connections. If credentials are rotated, keep the same Item identities. Review changed account lists before any migration.

```sh
/opt/homebrew/bin/python3 -I -B server/financial_compass/plaid_install.py
worker="$HOME/Library/Application Support/Financial Compass/Plaid/financial_compass/plaid_worker.py"
/opt/homebrew/bin/python3 -I -B "$worker" status
/opt/homebrew/bin/python3 -I -B "$worker" report
```

The login agent `com.homehomehooray.financial-compass.plaid` checks on login and every quarter hour. Imports start at 6:15 a.m. Eastern or the next available check that day. The Mac must be signed in, online and able to access its login Keychain. Each source commits separately. A failed read retains the last good snapshot and retries after at least an hour. When a provider failure is more recent than its last success, or that success is over 48 hours old, the worker checks the cached feed again after four hours. Automatic attempts are limited to four per source per day. The `sync` command runs an immediate read of all seven sources. A missed day stays visible in the verification report.

Plaid imports continue on their own after the optional Monarch comparison ends. The Plaid CLI config remains in its original location, read only at import time. A dedicated Keychain key protects the encrypted ledger and its daily receipts under Application Support. Never publish account data, copy credentials into source, delete the Keychain item or reset cursors to address a discrepancy.

## Automatic recovery on the Mac

The same login agent checks Plaid at 12:15 a.m., 6:15 a.m., 12:15 p.m. and 6:15 p.m. Eastern, or on the next available wake. It also checks after an import discovers a failed update. The Mac must be logged in, online and able to read the login Keychain. Codex, the Financial Compass window and the Plaid dashboard can all be closed. Keep the local Plaid CLI configuration with its production API credentials. Signing out of the dashboard in a browser is fine. Running `plaid logout` removes credentials the importer needs.

**Before applying for a paid plan, disable local recovery.** Both on-demand refresh products are [included on the Plaid Trial](https://plaid.com/docs/account/billing/). They can incur fees on a paid plan. The API does not report current billing terms. The Mac cannot detect a paid upgrade that keeps the same client and connections. Disabling local recovery leaves the regular scheduled imports in place. Review their subscription fees separately before upgrading.

Check the last automatic run from Terminal with this command.

```sh
/opt/homebrew/bin/python3 -I -B "$HOME/Library/Application Support/Financial Compass/Plaid/financial_compass/plaid_recovery.py" status
```

To stop automatic refresh requests, run this command and verify that the output shows `enabled` as false. If the importer holds the lock, let it finish first.

```sh
/opt/homebrew/bin/python3 -I -B "$HOME/Library/Application Support/Financial Compass/Plaid/financial_compass/plaid_recovery.py" disable-local
```

### Setup and safeguards

- Install the worker as above. Local recovery starts disabled on a new installation. To enable it, first confirm “Free trial” for the correct team on the live [Plaid overview](https://dashboard.plaid.com/overview). Within five minutes, supply the observed `plan`, final 12 characters of the public Production Client ID as `client_suffix`, and observation time `checked_at` in ISO 8601 with offset as a JSON object to `plaid_recovery.py enable-local` on standard input. No API secrets or browser sessions belong in the input. Pause any previous Codex recovery task once the local run is verified.
- The opt-in binds the full client ID, team, existing seven Item identities and products inside the encrypted ledger. A scope change suspends refreshes and requires review. The schedule needs no further dashboard observations. The separate manual `refresh` command still requires fresh verification and a list of specific failures. The `check` command can verify and import recoveries without ordering a refresh.
- Only a newer failed provider update qualifies. A stale success alone, an active login error, changed connection or expired consent does not qualify. The worker reserves each attempt before sending [Transactions Refresh](https://plaid.com/docs/api/products/transactions/#transactionsrefresh) for five banks and cards or [Investments Refresh](https://plaid.com/docs/api/products/investments/#investmentsrefresh) for Fidelity and Merrill. Each continuing outage gets one request, even after an uncertain response or restart. A new incident requires an intervening successful bank update and a four-hour cooldown.
- The worker checks accepted or uncertain requests again on the next quarter hour at least one minute later, including overnight. Recovery requires a newer successful provider update and a complete validated import. The latest result is recorded locally. Press **⌘R** in the Mac app to reread the saved ledger. The Apple checks are independent of Plaid recovery.

## Independent Monarch check

The optional Mac comparison uses [Monarch's official MCP server](https://help.monarch.com/hc/en-us/articles/50207234679956-Monarch-MCP-Connector) with a separate read-only grant. Custom clients are outside Monarch's official support list. Keep the existing comparison in place until the new client verifies a complete read.

1. Install the worker above, then run these commands and open the temporary local link on the same Mac.

```sh
worker="$HOME/Library/Application Support/Financial Compass/Plaid/financial_compass"
/opt/homebrew/bin/python3 -I -B "$worker/monarch_local.py" connect
```

2. Review Monarch's disclosure and approve **Read** only for Financial Compass. The one-time local listener closes on completion or after 15 minutes. The Mac requests a renewable OAuth grant using PKCE and saves only the renewal credential in a separate Keychain-encrypted record. It needs no open browser, Codex session or Monarch password.
3. Setup tests renewal and the complete comparison against the existing paired accounts without adding a verification day. Use `monarch_local.py status` to confirm `enabled`, `verified` and the outcome counts. Run `monarch_local.py check` to repeat this read-only test after a temporary failure. Pause the Codex Monarch task only once verified. Leave Apple verification alone.
4. The same Mac login agent runs the comparison from 7:15 a.m. Eastern on days 1–30 or after waking. All seven connections continue importing. The comparison waits for fresh imports from providers with enrolled pairs, retries failed checks up to twice at least an hour apart, and never advances a missed day. Changed account links, incomplete pages, inconsistent splits or a change of day block the comparison. The normal Plaid worker handles retrying imports. A rejected grant requires another sign-in.
5. Results stay on the Mac. `plaid_worker.py report` has account differences and daily coverage. `monarch_local.py status` shows the last attempt, issues and final summary. There are no Codex notifications from the local worker. After the final day's successful check or on the first later wake, the Mac drops its renewal credential. To stop early, run `monarch_local.py disable`. To revoke server access, remove only Financial Compass in Monarch Settings → MCP Connector.

The optional Codex fallback uses the installed `plaid_monarch.js` with read-only Monarch account and transaction tools. The adapter gets the comparison window and account scope from the worker, follows each page and passes selected fields over a terminal with echo disabled. No Monarch login tokens or raw Monarch transaction lists are retained by the worker. If the adapter changes, review its code and update the verified fingerprint in the scheduled task before using it.

The first day is the baseline. The next 30 Eastern calendar days each have a separate observation. The rolling 30-day transaction window also reads the preceding seven days to resolve purchase versus posting dates. Include all transaction types. Split children must add to the parent, which counts once. Match unique institution, last four and compatible account type, then retain the account identities. A new or ambiguous mapping requires review. Investment accounts with a matching Monarch reference get a balance comparison only.

- `status` shows read timestamps, upstream health and counts. `report` shows the calendar, per-account day totals and latest details. Balance deltas are signed Plaid cents minus signed Monarch cents. Debt is negative.
- `matched` covers the signed balance and posted transactions for two available feeds. Pending counts are separate. A match may use the authorization date. Different native period totals can reflect transactions on opposite sides of the cutoff.
- Additional matches require the same signed amount exactly once on each side across all posted, pending and overlap rows. Both dates must be inside the 30-day window. The report counts these separately.
  - `ach_matches` pairs same-day deposits or debits when the originator and payroll or payment description agree despite different trace fields.
  - `card_payment_matches` pairs a same-day credit when Plaid explicitly identifies a card autopayment and Monarch describes a credit card payment.
  - `posting_date_matches` pairs a posted card purchase with the same normalized merchant in both feeds when Plaid has no authorization date and posts one or two days later. Other date candidates still need review.
- `posting-delay` flags a single outstanding pending versus posted transaction on healthy feeds. Its merchant and posting or authorization date agree and its amount explains the entire signed balance gap. It stays open. Neither the posted counts nor the balances are adjusted. `ever_posting_delay_days` preserves the history if a later comparison clears it.
- `different` includes other unmatched posted entries or unequal balances. `check-source` means a stale, closed or degraded reference needs attention even when numbers agree. `balance-only` excludes transaction verification.
- `unpaired` accounts stay in the report and have no effect on retirement readiness. Missing imports from providers with only unpaired accounts still appear under `partial_days`. The Mac app’s account view does not change which accounts are verified.
- `review-for-retirement` requires 30 days of complete results for the original pairs, with `matched` for every transaction account and `balance-only` for each paired investment. At least one transaction account must be enrolled. Missing paired imports, changed links, unresolved differences or missed days require review. A same-day recheck can resolve the day while preserving earlier results. Do not add overlapping transaction counts across days. The recommendation never cancels Monarch.

### Diagnostics

Use [Plaid's Item status](https://plaid.com/docs/api/items/) to distinguish an upstream failure from a local read error. Check [institution status](https://plaid.com/docs/api/institutions/) and the Item Debugger before requesting a reconnect. A successful read of unchanged cached data does not establish background recovery.

## Automatic Amazon purchase history

The Amazon history LaunchAgent checks at minutes 05, 20, 35 and 50 while the Mac user is logged in. It imports only posted Amazon debits predating the bank feed for the single card already paired in the approved MonarchHistory batch. It uses the verified read-only grant under its existing lock, respects the comparison end date, and never changes the comparison schedule or retirement policy. No credentials are copied. A missing or expired grant requires new permission. The Mac app displays new records when opened or reloaded.

Only new eligible order IDs trigger work. Each pass covers at most 90 order dates starting from the newest due date. Unresolved orders are retried after seven days. An exact Amazon ID in the notes takes precedence. Otherwise all product titles or a single matching brand, numeric model and product phrase must corroborate the card, date and amount. Ambiguous assignments, unavailable category or tag IDs, inconsistent splits and overlapping bank history are withheld. Full parent and child source data stays encrypted. Earlier imports and subsequent local edits are preserved.

From a verified checkout run the following commands with Homebrew Python and a full published revision. Preview may rotate the read-only authorization through the existing grant store, but never writes history.

    /opt/homebrew/bin/python3 -IB server/financial_compass/history_worker.py preview
    /opt/homebrew/bin/python3 -IB server/financial_compass/install_history_worker.py "$(git rev-parse HEAD)"

Check aggregate receipts in ~/Library/Application Support/Financial Compass/AmazonHistoryWorker/runs.log. The latest successful receipt and eligibility dates are also in the encrypted ledger. To pause only this job, use launchctl bootout with the user domain and its com.homehomehooray.financial-compass.amazon-history.plist in ~/Library/LaunchAgents. Leave the Plaid worker and encrypted records in place.
