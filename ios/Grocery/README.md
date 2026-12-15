# Grocery for iPhone

Open [Grocery.xcodeproj](../Grocery.xcodeproj) in Xcode, select **Grocery** and run on an iPhone simulator or an iPhone with iOS 17 or later. For a phone, choose your development team in **Signing & Capabilities** first. Keep the same bundle ID and team for updates. This standalone native app uses the Personal [Grocery website](https://personal.homehomehooray.com/smart-shopping.html) and leaves Traveling independent. A website deploy excludes the entire iOS folder and does not install the app.

## Shop

* **Shopping list** opens on the current trip. Tap a circle to mark an item bought, or tap a checkmark to put it back. **Finish trip** applies to all bought items, including hidden results. Weekly staples go back to To buy and the rest move to Saved.
* **All items** includes the whole catalog. Search by English or Chinese name, category, brand, store, origin or store item number. Tap the plus beside a saved item to put it on the shopping list. The plus at the top creates a new item. **Later** retains the website’s separate collection. An item in Later can still be on this trip.
* Tap a product for price comparisons, store prices, weekly status, nutrition when available and editing. Enter a package such as `2 lb`, `500 g` or `12 eggs` to calculate a unit price. **Record a store price** adds a dated observation without changing the main item price. Comparisons group matching currencies and units. Store listings, photo uploads and changes to old price entries remain available on the website.

## Sync

The initial catalog comes from the checked-out website. To get your actual saved list, tap the cloud and enter the same private Smart Shopping key you use with **Sync devices** on the site. Connecting also sends pending phone changes. The key stays in the device-only Keychain. Disconnecting removes the key and keeps the local data. Deleting the app can erase unsent edits.

The app saves edits locally in a protected file and checks for updates when opened, while active about every 30 seconds, on pull-to-refresh and after edits. It needs a connection for sync only. The sync screen lets you retry and choose which version to keep if the same record changed on both devices.

The current API accepts a full document. Grocery downloads it before uploading, preserves unknown fields, merges new prices and items by ID, and checks the reply before clearing pending edits. A simultaneous website write between the download and upload can still be overwritten because the server has no revision check. Finish syncing one device before editing on another. No website deployment or server change is needed for this build.

## Verify and refresh

Run from the repository root on a Mac with Xcode, Node and Swift.

```sh
bash ios/tools/check-grocery.sh
```

The command checks the catalog against the website, runs four offline Swift test programs with temporary storage and a mock network client, builds for the simulator and checks the bundled photos. Pass `--models-only` to skip the simulator build. No credentials or production writes are involved.

After changing the built-in website catalog or its parser, run `node ios/tools/export-grocery.mjs`, review the generated `Resources/grocery.json`, and rebuild. The exporter runs only trusted local source in a Node VM. It preserves all original list keys, including the strawberry item that the web view currently hides. Xcode bundles the existing `assets/food` folder by reference. Keep that folder with the checkout. User edits made through sync do not require a rebuild.
