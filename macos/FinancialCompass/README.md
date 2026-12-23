# Financial Compass for Mac

Open **Financial Compass** in your Applications folder. Accounts & Transactions opens in **Personal**, including Apple Card and Apple Cash. Switch to **Business** or **All accounts** above the account list. Search and transaction filters apply within that view. Choose an account for its balance and activity, then **All transactions** to return to the group. In a narrow window, use the menu beside Transactions to open the account list.

- Press **⌘F** to search by transaction name, category, institution, account name or last four digits. Use a date range and **Pending** to narrow the results. Dates follow the Eastern calendar. Open a transaction for its full details.
- Use the eye to hide amounts while the window is open. This still shows transaction names, account labels and last four digits.
- The bottom of the account list opens sync status. **⌘R** rereads the saved ledgers. The independent daily workers refresh the underlying data. Source update times can be earlier than the time the app read the files.

## How to read the amounts

Credit card debt is negative. Outgoing transactions have a minus sign. Investment activity shows cash movement, including cash spent on securities. The list includes transfers, both sides of payments and pending charges. It does not calculate spending or household totals.

**Business** includes Merrill BIA-Edge and accounts whose name or official name includes “business”, “LLC”, “corporation” or “corp” as a separate word. **All accounts** also shows an **Inactive** section for personal investments when a healthy investment feed shows a zero USD balance, no holdings and no saved transactions. They return to Personal when any of those conditions changes. The view has no effect on syncing, Monarch verification or tax treatment.

Apple Card and Apple Cash balances are calculated from the starting balances and net movement in the Wallet export. That export has no merchant descriptions. The update time for Apple is the file timestamp. Amounts must be available in US dollars to display. A source warning can indicate delayed or incomplete information. A missing source does not erase the other source’s history.

## Local data and build

Requires macOS 14 or later, Apple command line developer tools to build, and Homebrew Python at `/opt/homebrew/bin/python3` on the Mac running the [Plaid](../../server/financial_compass/PLAID.md) and [Wallet](../../server/financial_compass/WALLET.md) workers. Each worker supplies its existing local Keychain helper and encrypted ledger. No sync credentials, app server, Monarch connection or QuickBooks access are needed by this viewer.

The native window loads only bundled files in a nonpersistent WebKit view. A read request starts the bundled Python reader in isolated mode. It sends display fields through a pipe to the window. It does not write back to either ledger. Avoid running the viewer script in a terminal or logging its output because it contains private account and transaction information.

Run the standard project icon check from the original workspace against the release checkout before building. In the release checkout, run each build or test command sequentially through the user’s shared build queue. Install jsdom 26 on the Node module path for UI tests. The Python and Node tests use synthetic data.

```sh
python3 -B -m unittest discover -s server/financial_compass -t server
node --test macos/FinancialCompass/test_ui.cjs
macos/FinancialCompass/build.sh "/path/to/new/Financial Compass.app"
```

The build creates a new bundle for the current architecture and signs it locally. The icon is included. To regenerate it when intentionally updating the design, use these commands in a fresh working directory with the supplied Swift source.

```sh
xcrun swift draw-icon.swift AppIcon.iconset
iconutil -c icns AppIcon.iconset -o AppIcon.icns
```

The optional WebKit layout check uses fictional transactions at seven window widths and has no ledger access. Run it with the shared visual queue from the release root. An optional final argument names an existing output folder for synthetic screenshots.

```sh
xcrun swift macos/FinancialCompass/test_layout.swift macos/FinancialCompass/Web
```
