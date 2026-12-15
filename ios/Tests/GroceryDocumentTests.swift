import Foundation

@main
enum GroceryDocumentTests {
    static let list = "买菜"
    static let milk = "买菜::奶制品::Milk 牛奶"
    static let apple = "备选::水果::Apple 苹果"

    // Synthetic browser data, including a legacy purchase flag, a custom image,
    // an old price with no date and fields unknown to the native UI.
    static let fixture = #"""
    {
        "customBrandOptions": ["Test Dairy", "水果牌"],
        "itemPurchases": {"\#(milk)": true, "\#(apple)": {"status":"saved","weeklyStaple":false}},
        "itemEdits": {"\#(apple)": {
            "englishName":"Apple", "chineseName":"苹果", "photo":"data:image/png;base64,iVBORw0KGgo=",
            "facts":{"price":"$2.50","weight":"1 lb"}, "storeItemNumbers":{"costco":"12345"},
            "futureField":{"value":null}
        }},
        "itemAdds": {"买菜":[{"key":"added::123","name":"Eggs 鸡蛋","stores":["Costco"],"added":true}]},
        "priceHistory": {"\#(milk)":[{"id":"baseline::\#(milk)","price":"$4.00","date":null}]},
        "itemMoves": {"\#(apple)":"买菜"},
        "itemRemovals": {"买菜::added::456":true},
        "itemRestorations": {"备选::蔬菜::Chive 韭菜":true},
        "futureOptions": {"nested":[43, false, "text", null]}
    }
    """#

    static func phoneChanges() -> GroceryDocument {
        var changes = GroceryDocument()
        changes["itemPurchases"][milk] = ["status": "to-buy", "weeklyStaple": true]
        changes.append(["key": "added::phone", "name": "Tofu 豆腐", "stores": ["Market"]],
                       to: "itemAdds", for: list)
        changes.append(["id": "phone-price", "price": "$3.99", "date": "2026-12-14",
                        "kind": "store-price", "stores": ["Market"]], to: "priceHistory", for: milk)
        return changes
    }

    static func verifyMerge(_ base: GroceryDocument, _ sent: GroceryDocument) throws {
        let reply = try GroceryDocument(data: base.applying(sent).data())
        for field in ["customBrandOptions", "itemEdits", "itemMoves", "itemRemovals",
                      "itemRestorations", "futureOptions"] {
            precondition(GroceryDocument.equal(base.raw[field], reply.raw[field]), "Changed \(field)")
        }
        precondition(GroceryDocument.equal(base["itemPurchases"][apple], reply["itemPurchases"][apple]))
        precondition(reply.rows("itemAdds", list).compactMap { $0["key"] as? String } == ["added::123", "added::phone"])
        precondition(reply.rows("priceHistory", milk).compactMap { $0["id"] as? String } == ["baseline::" + milk, "phone-price"])
        precondition(reply.acknowledges(sent) && !base.acknowledges(sent))
        for field in ["itemPurchases", "itemAdds", "priceHistory"] {
            var partial = reply
            partial[field] = base[field]
            precondition(!partial.acknowledges(sent), "Accepted incomplete reply for \(field)")
        }
        precondition(sent.subtracting(sent).isEmpty)

        // POST succeeded, but the response was lost. The next download already
        // contains the phone's edits. A retry must not duplicate either array.
        let retry = reply.applying(sent)
        precondition(reply.conflicts(since: base, changes: sent).isEmpty)
        precondition(GroceryDocument.equal(retry.raw, reply.raw))

        var pending = sent
        pending["itemPurchases"][milk] = ["status": "purchased", "weeklyStaple": true]
        pending.append(["key": "added::next", "name": "Rice"], to: "itemAdds", for: list)
        pending.append(["id": "next-price", "price": "$3.79"], to: "priceHistory", for: milk)
        let rest = pending.subtracting(sent)
        precondition(!rest.isEmpty && !reply.acknowledges(rest))
        precondition(GroceryDocument.equal(rest["itemPurchases"][milk], pending["itemPurchases"][milk]))
        precondition(rest.rows("itemAdds", list).compactMap { $0["key"] as? String } == ["added::next"])
        precondition(rest.rows("priceHistory", milk).compactMap { $0["id"] as? String } == ["next-price"])
        precondition(GroceryDocument.equal(reply.applying(rest).raw, base.applying(pending).raw))
    }

    static func verifyConflicts(_ base: GroceryDocument, _ sent: GroceryDocument) {
        var remote = base
        remote["itemPurchases"][apple] = ["status": "to-buy", "weeklyStaple": false]
        remote.append(["id": "website-price", "price": "$4.25"], to: "priceHistory", for: milk)
        precondition(remote.conflicts(since: base, changes: sent).isEmpty)
        let combined = remote.applying(sent)
        precondition(combined.rows("priceHistory", milk).count == 3)
        precondition(GroceryDocument.equal(combined["itemPurchases"][apple], remote["itemPurchases"][apple]))

        var phone = sent
        phone["itemEdits"][apple] = ["englishName": "Honeycrisp"]
        remote["itemEdits"].removeValue(forKey: apple)
        remote["itemPurchases"][milk] = ["status": "saved", "weeklyStaple": false]
        let conflicts = remote.conflicts(since: base, changes: phone)
        precondition(conflicts == ["itemEdits": [apple], "itemPurchases": [milk]])
    }

    static func verifyStorage(_ base: GroceryDocument, _ sent: GroceryDocument) throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let url = directory.appending(path: "Grocery/library.json")
        var library = try GroceryLibrary.load(from: url)
        precondition(library.current.isEmpty && library.lastSync == nil)
        library.server = base
        library.pending = sent
        library.lastSync = Date(timeIntervalSince1970: 1_797_307_200.125)
        try library.save(to: url)
        let reloaded = try GroceryLibrary.load(from: url)
        precondition(reloaded.lastSync == library.lastSync)
        precondition(GroceryDocument.equal(reloaded.server.raw, base.raw))
        precondition(GroceryDocument.equal(reloaded.pending.raw, sent.raw))
        precondition(GroceryDocument.equal(reloaded.current.raw, library.current.raw))

        var broken = sent
        broken.append(["id": "phone-price"], to: "priceHistory", for: milk)
        let invalid: Fields = ["version": 1, "server": base.raw, "pending": broken.raw]
        for data in [Data("{".utf8), Data(#"{"version":1}"#.utf8),
                     try JSONSerialization.data(withJSONObject: invalid)] {
            try data.write(to: url)
            do {
                _ = try GroceryLibrary.load(from: url)
                fatalError("Invalid offline data was treated as a new library")
            } catch {
                let unchanged = try Data(contentsOf: url)
                precondition(unchanged == data)
            }
        }
    }

    static func main() throws {
        let base = try GroceryDocument(data: Data(fixture.utf8))
        let sent = phoneChanges()
        try verifyMerge(base, sent)
        verifyConflicts(base, sent)
        try verifyStorage(base, sent)
        for field in base.raw.keys where field != "futureOptions" {
            var incomplete = base.raw
            incomplete.removeValue(forKey: field)
            precondition((try? GroceryDocument(validating: incomplete)) == nil, "Missing \(field) accepted")
        }
        for badRow in [Fields(), ["key": ""], ["key": "added::123"]] {
            var invalid = base
            invalid.append(badRow, to: "itemAdds", for: list)
            precondition((try? GroceryDocument(validating: invalid.raw)) == nil)
        }
        print("Grocery document merges, retries, conflicts, offline recovery and validation passed.")
    }
}
