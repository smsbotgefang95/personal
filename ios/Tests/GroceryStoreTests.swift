import Foundation

// Exercise the app's exchange boundary with no URL loading or Keychain access.
@MainActor
private final class TestGroceryServer: GroceryTransporting {
    enum Mode { case normal, offline, incomplete, loseReply }
    var mode = Mode.normal
    var website = GroceryDocument()
    var uploads = 0
    var duringUpload: (() -> Void)?

    func download(key: String) async throws -> Data {
        precondition(key == "test-only")
        if mode == .offline { throw GroceryTransportError.unavailable }
        return try website.data()
    }

    func upload(_ payload: Data, key: String) async throws -> Data {
        precondition(key == "test-only")
        uploads += 1
        let posted = try GroceryDocument(data: payload)
        if mode == .incomplete { return try website.data() }
        website = posted
        duringUpload?()
        duringUpload = nil
        if mode == .loseReply { throw GroceryTransportError.unavailable }
        return try website.data()
    }
}

@main @MainActor
enum GroceryStoreTests {
    static let cucumber = "买菜::蔬菜::Organic Cucumber 有机黄瓜"
    static let photo = "data:image/png;base64,iVBORw0KGgo="

    static func main() async throws {
        let path = CommandLine.arguments.dropFirst().first ?? "ios/Grocery/Resources/grocery.json"
        let data = try Data(contentsOf: URL(fileURLWithPath: path))
        let catalog = try JSONDecoder().decode(GroceryCatalog.self, from: data)
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let url = directory.appending(path: "library.json")
        let server = TestGroceryServer()
        func launch() throws -> GroceryStore {
            try GroceryStore(catalog: catalog, url: url, transport: server)
        }

        var store = try launch()
        precondition(!store.connected && !store.hasChanges && store.lastSync == nil)
        precondition(store.items.count == catalog.items.count && store.items.count > 200)
        precondition(Set(store.items.map(\.id)).count == store.items.count)
        precondition(store.items.contains { $0.weekly && $0.status == .needed })
        let seed = store.item(cucumber)!
        precondition(seed.matches("Cucumber 有机黄瓜 Costco") && seed.organic)
        precondition(!seed.photoFile.isEmpty && !seed.nutrition.isEmpty && !seed.glycemicIndex.isEmpty)

        server.website["itemEdits"][cucumber] = [
            "photo": photo, "storeItemNumbers": ["costco": "12345"],
            "facts": ["price": "$5.99", "webNote": "preserve"],
            "futureField": ["value": NSNull()]
        ] as Fields
        try await store.exchange(key: "test-only")
        precondition(server.uploads == 0 && store.lastSync != nil)
        let original = store.item(cucumber)!
        precondition(original.customPhoto == photo && original.matches("12345"))
        precondition(original.info.facts.price == "$5.99")

        let date = Date(timeIntervalSince1970: 1_797_307_200)
        let draft = GroceryDraft(english: "Test pear", chinese: "测试梨", category: "水果",
                                 stores: "Market，Costco, market", facts: GroceryPrice(price: "4", weight: "2 lb"))
        precondition(store.save(draft, original: nil, later: false, weekly: false, date: date))
        let pear = store.items.first { $0.title == "测试梨" }!
        precondition(pear.id.hasPrefix("买菜::added::") && pear.status == .needed && !pear.weekly)
        precondition(pear.info.storeList == ["Market", "Costco"] && pear.info.facts.unitPrice == "$2.00 / lb")
        precondition(pear.history.count == 1)
        var changed = original.info
        changed.brand = "Test Farm"
        changed.facts.price = "6.49"
        precondition(store.save(changed, original: original, later: false, weekly: false, date: date))
        precondition(!store.save(original.info, original: original, later: false, weekly: false, date: date))
        precondition(store.saveError == GroceryFailure.stale.localizedDescription)
        precondition(store.addStorePrice(GroceryPrice(price: "3.50", weight: "2 lb"), store: "Other",
                                         for: pear.id, date: date))
        store.toggleWeekly(store.item(cucumber)!)
        precondition(store.item(cucumber)?.status == .needed)
        store.setStatus(.bought, for: store.item(cucumber)!)
        store.setStatus(.bought, for: pear)
        store.finishTrip()
        precondition(store.item(cucumber)?.status == .needed && store.item(cucumber)?.weekly == true)
        precondition(store.item(pear.id)?.status == .saved)

        server.mode = .offline
        do {
            try await store.exchange(key: "test-only")
            fatalError("Offline exchange unexpectedly succeeded")
        } catch GroceryTransportError.unavailable {}
        store = try launch()
        precondition(store.hasChanges && store.item(pear.id)?.history.count == 2)
        precondition(store.item(cucumber)?.info.brand == changed.brand && store.item(cucumber)?.weekly == true)
        let beforeRetry = store.lastSync
        server.mode = .incomplete
        do {
            try await store.exchange(key: "test-only")
            fatalError("An incomplete reply cleared the pending edits")
        } catch GroceryFailure.format {}
        precondition(store.hasChanges && store.lastSync == beforeRetry)

        // A website change after the last refresh must make it into the full POST.
        let staple = store.items.first { $0.weekly && $0.id != cucumber }!
        server.website.purchase(staple.id, .bought, weekly: true)
        server.mode = .loseReply
        do {
            try await store.exchange(key: "test-only")
            fatalError("A lost response unexpectedly succeeded")
        } catch GroceryTransportError.unavailable {}
        precondition(store.hasChanges && store.lastSync == beforeRetry)
        store = try launch()
        server.mode = .normal
        server.duringUpload = { [store] in store.setStatus(.needed, for: store.item(pear.id)!) }
        try await store.exchange(key: "test-only")
        precondition(store.hasChanges && !store.needsReview && store.item(pear.id)?.status == .needed)
        precondition(store.item(staple.id)?.status == .bought)
        precondition(server.website.rows("itemAdds", "买菜").count == 1)
        precondition(server.website.rows("priceHistory", pear.id).count == 2)
        let saved = server.website["itemEdits"][cucumber] as! Fields
        precondition(saved["photo"] as? String == photo && saved["futureField"] != nil)
        precondition((saved["facts"] as? Fields)?["webNote"] as? String == "preserve")
        precondition(store.item(cucumber)?.storeNumbers["costco"] == "12345")
        precondition(store.item(cucumber)?.history.count == 2)
        store = try launch()
        precondition(store.hasChanges && store.item(pear.id)?.status == .needed)
        try await store.exchange(key: "test-only")
        precondition(!store.hasChanges && !store.needsReview)
        precondition((server.website["itemPurchases"][pear.id] as? Fields)?["status"] as? String == "to-buy")

        // The same item changed on both devices. Neither choice may discard an
        // unrelated local change. The store remains disconnected in this test.
        for keepPhone in [false, true] {
            store.setStatus(.bought, for: store.item(pear.id)!)
            store.move(store.item(cucumber)!)
            let later = store.item(cucumber)!.later
            server.website.purchase(pear.id, .saved, weekly: keepPhone)
            let before = server.uploads
            try await store.exchange(key: "test-only")
            precondition(store.needsReview && store.conflictNames == ["测试梨"] && server.uploads == before)
            precondition(!store.connected)
            await store.resolve(keepPhone: keepPhone)
            precondition(!store.needsReview && store.hasChanges)
            try await store.exchange(key: "test-only")
            store = try launch()
            precondition(!store.hasChanges && store.item(cucumber)?.later == later)
            precondition(store.item(pear.id)?.status == (keepPhone ? .bought : .saved))
        }
        print("Grocery catalog, shopping trip, offline edits, sync retries and both conflict choices passed.")
    }
}
