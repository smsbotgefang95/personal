# Daily Financial Compass imports

The Mac worker uses the seven existing Plaid connections. It only reads the products already enabled on them. It never opens Link, requests a paid refresh, updates the Plaid CLI cursor, changes Monarch or writes to QuickBooks.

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

The login agent does not run Monarch. It can continue on its own after the comparison period. The Plaid CLI config remains in its original location, read only at import time. A dedicated Keychain key protects the encrypted ledger and its daily receipts under Application Support. Never publish account data, copy credentials into source, delete the Keychain item or reset cursors to address a discrepancy.

## Independent Monarch check

The Codex follow-up uses the installed `plaid_monarch.js` with read-only Monarch account and transaction tools. The adapter gets the comparison window and account scope from the worker, follows each page and passes selected fields over a terminal with echo disabled. No Monarch login tokens or raw Monarch transaction lists are retained by the worker. If the adapter changes, review its code and update the verified fingerprint in the scheduled task before using it.

The first day is the baseline. The next 30 Eastern calendar days each have a separate observation. The rolling 30-day transaction window also reads the preceding seven days to resolve purchase versus posting dates. Include all transaction types. Split children must add to the parent, which counts once. Match unique institution, last four and compatible account type, then retain the account identities. A new or ambiguous mapping requires review. Investment accounts with a matching Monarch reference get a balance comparison only.

- `status` shows read timestamps, upstream health and counts. `report` shows the calendar, per-account day totals and latest details. Balance deltas are signed Plaid cents minus signed Monarch cents. Debt is negative.
- `matched` covers the signed balance and posted transactions for two available feeds. Pending counts are separate. A match may use the authorization date. Different native period totals can reflect transactions on opposite sides of the cutoff.
- `different` includes unmatched posted entries or unequal balances. Date candidates still require review. `check-source` means a stale, closed or degraded reference needs attention even when numbers agree. `balance-only` excludes transaction verification.
- `unpaired`, `review-link`, missing imports and missing comparisons never count as verified. Compare account-day results over the trial. Do not add overlapping transaction counts across days. Records from multiple attempts are retained. A recheck can resolve the day's result while preserving earlier differences.

### Diagnostics

Use [Plaid's Item status](https://plaid.com/docs/api/items/) to distinguish an upstream failure from a local read error. Check [institution status](https://plaid.com/docs/api/institutions/) and the Item Debugger before requesting a reconnect. A successful read of unchanged cached data does not establish background recovery.
