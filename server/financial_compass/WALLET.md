# Apple Card and Apple Cash in Financial Compass

This Mac worker calculates balances from transactions. It runs independently of QuickBooks and does not need Monarch, a bank token, a website deployment or a paid balance action.

## Daily operation

1. Select only Apple Card and Apple Cash in Statement Bureau. Create a Financial Compass template with Date, Clearing Date, Inflow, Transaction ID, Outflow, Purchased By and Type. Use ISO dates and decimal USD amounts. On version 1.5.4, Purchased By provides the account name while Account Name returns a generic label. Confirm each account's IDs separately against the combined file during setup or after export format changes.
2. On the iPhone, schedule **Financial Compass Wallet** to run immediately every day at 06:05 local time. Export Statement Bureau transactions from a fixed date (December 1, 2026) through the current date using the template. Turn off Show When Run. Save the result to Shortcuts in iCloud Drive as `FinancialCompassWallet.csv` with Overwrite enabled and Ask Where to Save off. Run once and approve access. Keep the start date fixed so older transactions do not roll off. The phone and Mac must use the same iCloud Drive.
3. Run the installer from the Personal checkout as the Mac login user, then enroll once with an export less than an hour old. Read the current balances from Apple Wallet or its account view in WalletFeed at the same time. Enter the amount owed on Apple Card first, followed by the available Apple Cash balance, separated by a space. Use dollars and cents without currency symbols. A credit balance on the card is entered as negative debt.

```sh
/opt/homebrew/bin/python3 -I -B server/financial_compass/wallet_install.py
worker="$HOME/Library/Application Support/Financial Compass/Apple Wallet/financial_compass/wallet.py"
/opt/homebrew/bin/python3 -I -B "$worker" enroll
```

The login agent `com.homehomehooray.financial-compass.apple-wallet` checks for delivery on login and every quarter hour. Leave the Mac signed in and the login Keychain available. The iCloud file is readable by anyone with access to that folder. It is a single replaceable export without merchant descriptions. The local ledger, starting snapshot, recent import receipts and verification history are encrypted separately with a Mac Keychain key. Never add exports, state or balances to source control.

## Reading the results

Use the same worker path above and substitute the desired command for `status`.

```sh
/opt/homebrew/bin/python3 -I -B "$worker" status
```

- `status` reports the latest file time, account counts, agent pickup, any issue and progress. Check freshness before using a balance.
- `balances` also shows signed integer cents. Apple Card debt is negative. Apple Cash is positive.
- `sync` reads the latest export now. Rerunning the same export never applies it twice.
- `verify` takes a fresh independent reading in the same order as enrollment. Run after sync within two hours of the export. Only days 1 through 30 after enrollment count, in Eastern time. Each day needs a new reading. Do not reuse yesterday's reading or the calculated values.
- `report` includes the daily calendar, all comparisons, differences in cents (calculated signed balance minus observed signed balance), and recent import counts. A recheck updates the day's result and preserves previous discrepancies.

Each account's balance is its initial signed balance plus the change in net transactions since enrollment. This includes pending rows when exported. Review any difference for pending holds, payments, refunds or activity after export. The worker never replaces its calculated balance with a later observation. Missing, stale, partial or inconsistent exports retain the last accepted data. If a check fails, inspect the phone's export settings, look for a missing cleared transaction or an unresolved pending replacement and rerun the shortcut. Do not re-enroll to hide a discrepancy. After the 30-day comparison, regular imports continue.
