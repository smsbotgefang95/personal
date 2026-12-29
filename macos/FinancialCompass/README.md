# Financial Compass for Mac

Open **Financial Compass** in your Applications folder. Accounts & Transactions opens in **Personal**, including Apple Card and Apple Cash. Switch to **Business** or **All accounts** above the account list. Search and transaction filters apply within that view. Choose an account for its balance and activity, then **All transactions** to return to the group. In a narrow window, use the menu beside Transactions to open the account list.

- Press **⌘F** to search by transaction name, category, tag, note, institution, account name or last four digits. Search for “tax-related” to find flagged transactions. Dates follow the Eastern calendar.
- Use the eye to hide amounts while the window is open. This still shows transaction names, account labels and last four digits.
- The bottom of the account list opens sync status. **⌘R** rereads the saved ledgers. The independent daily workers refresh the underlying data. Source update times can be earlier than the time the app read the files.

## Review transactions

Choose **Needs review** to see posted transactions still awaiting your review in this view. Start with **Last 7 days** for a short list. **Pending** switches to transactions that can be edited once they post. Show amounts to edit.

Open a posted transaction to assign a category, add tags and write a note. Use **Tax-related** as a reminder to check an item. Check **Reviewed** when you are done, then choose **Save**. Saving with Reviewed unchecked leaves it in the queue. To reopen a completed item, turn off Needs review, open the item, clear Reviewed and save. **Source details** keeps the original bank information visible.

Use **Split** to divide one transaction among categories. Enter positive amounts for the parts, including for a purchase. They must add up exactly to the transaction. The app keeps its direction and displays the original transaction once. Each part can have a separate note. Tags, the main note and flags apply to the whole transaction. If the saved amount changes, the transaction returns to Needs review and you can adjust the previous parts.

The starting catalog is a one-time local copy of category and tag definitions. Category choices keep their groups, including separate labels for identical names. Disabled categories stay out of the menu. Approved historical Amazon purchases appear on the original card with their Monarch categories, tags, notes and review status. Source details includes the original parent category and split allocations, notes, tags and review status. Later local edits take precedence and leave the encrypted MonarchHistory source intact. History contributes no new balance. Overlap with a later bank backfill is withheld for reconciliation. Local edits never change Monarch, QuickBooks, the original ledgers or the 30-day comparison.

## How to read the amounts

Credit card debt is negative. Outgoing transactions have a minus sign. Investment activity shows cash movement, including cash spent on securities. The list includes transfers, both sides of payments and pending charges. It does not calculate spending or household totals.

**Business** includes Merrill BIA-Edge and accounts whose name or official name includes “business”, “LLC”, “corporation” or “corp” as a separate word. **All accounts** also shows an **Inactive** section for personal investments when a healthy investment feed shows a zero USD balance, no holdings and no saved transactions. They return to Personal when any of those conditions changes. The view has no effect on syncing, Monarch verification or tax treatment.

Apple Card and Apple Cash balances are calculated from the starting balances and net movement in the Wallet export. That export has no merchant descriptions. The update time for Apple is the file timestamp. Amounts must be available in US dollars to display. A source warning can indicate delayed or incomplete information. A missing source does not erase the other source’s history.

## Local data and build

Requires macOS 14 or later, Apple command line developer tools to build, and Homebrew Python at `/opt/homebrew/bin/python3` on the Mac running the [Plaid](../../server/financial_compass/PLAID.md) and [Wallet](../../server/financial_compass/WALLET.md) workers. Each worker supplies its existing local Keychain helper and encrypted ledger. No sync credentials, app server, Monarch connection or QuickBooks access are needed by this viewer.

The native window loads only bundled files in a nonpersistent WebKit view. It communicates over pipes with the bundled Python reader in isolated mode. The separate encrypted `Plaid/Reviews` record uses the existing local Plaid Keychain helper. Reviews are keyed by source account and transaction ID. A new provider ID starts a new review. A save checks the current posting and revision under a lock before recording an edit. Earlier versions stay in the encrypted record. Avoid running the viewer script in a terminal or logging its output because it contains private account and transaction information.

For a new installation, pass a private catalog in memory to `financial_compass.reviews.seed_catalog(catalog)` once the Plaid helper is installed. The catalog contains `categories` with string `id`, `name`, `group` and boolean `disabled`, plus `tags` with string `id` and `name`. Use the source IDs as strings, including when names repeat. The initializer refuses to overwrite an existing record. Keep all actual categories, tags, notes and transactions outside the source tree. If the record is missing or unreadable, the app still shows source transactions and pauses editing.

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

For a save and reopen check, use a freshly built test app in a private directory `$out`. The harness runs the actual WebKit message handler, packaged viewer and review code against a fictional ledger and test vault. Prepare and compile through the build queue, then run the last command through the visual queue.

```sh
/opt/homebrew/bin/python3 -IB macos/FinancialCompass/prepare_save_test.py "$out/Financial Compass.app"
xcrun --sdk macosx swiftc -swift-version 5 -parse-as-library -framework WebKit -framework AppKit "$out/bridge.swift" -o "$out/save-test"
"$HOME/.codex/build-queue/queue" visual-run "Financial Compass save and reopen" "$out/save-test"
```

## Amazon Sync for Chrome on Mac

1. Put Financial Compass in its permanent location. In Chrome open `chrome://extensions`, enable Developer mode and choose **Load unpacked**. Press ⌘⇧G and enter `~/Applications/Financial Compass.app/Contents/Resources/AmazonSync` (adjust for a different install location). Copy the extension ID shown on its card.
2. In Terminal, replace EXTENSION_ID with that ID and run `/opt/homebrew/bin/python3 -IB "$HOME/Applications/Financial Compass.app/Contents/Resources/register-amazon.py" EXTENSION_ID`. This registers a local Chrome receiver for that extension only. Repeat if the app moves or the extension ID changes.
3. With Amazon US set to English, click the extension or visit Your Orders. Check the extension badge for progress. You can also open an individual order page. Press ⌘R in Financial Compass and check Sync status. Search by product or order number, then open a transaction and select **View Amazon order**. The link opens in your default browser, which may require signing in.

Extension 1.2 checks Amazon US in the background using your existing Chrome session. Chrome must be running and signed in to Amazon. The initial scan follows the years and Next links on Your Orders, one page every five minutes. Every six hours it checks recent pages until reaching a known page. It saves a fingerprint per imported or unsupported order and progress in Chrome local storage, with product details in the encrypted Mac record. The badge counts distinct saved orders during backfill. Hover for status. AUTH means open Your Orders and complete sign-in or verification. PAGE or YEAR means the layout needs checking. SAVE means the receiver rejected the batch. Revisit Your Orders to resume. WAIT retries automatically. Unsupported orders are counted separately. Sync does not include orders Amazon hides from that history. Open or reload Financial Compass to see the latest data. Only product titles, order IDs, order dates, totals and card last four go to the local receiver. Orders are retained in a separate encrypted Plaid/Amazon record. Disabling the extension stops new imports and retains saved orders. Nothing is sent to Monarch. No purchase is classified or marked reviewed automatically.

Matching requires a posted Amazon credit card debit with the same last four digits and exact order total in cents, and authorization (or posting) from one day before to seven days after the order date. For overlapping same-amount orders, every charge must be posted on one account with an authorization date. The entire group stays unlinked unless there is exactly one way to pair every order with a distinct charge. A match is an inference. Verify against the linked order. Different page layouts, gift payments, multiple shipments, partial charges, delayed captures, refunds and cards without matching last four digits may have no link. Names represent distinct product titles, not quantities.
