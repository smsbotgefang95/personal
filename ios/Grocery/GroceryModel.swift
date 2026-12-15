import Foundation

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
    var lookup: String {
        trimmed.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .replacingOccurrences(of: #"\s*\([^()]*\)$"#, with: "", options: .regularExpression).lowercased()
    }
}

enum ShoppingStatus: String, CaseIterable, Identifiable {
    case needed = "to-buy", bought = "purchased", saved
    var id: Self { self }
    var label: String {
        switch self {
        case .needed: return "To buy"
        case .bought: return "Bought"
        case .saved: return "Saved"
        }
    }
}

struct GroceryCategory: Decodable, Identifiable {
    let name, label, group, emoji: String
    var id: String { name }
}

struct GroceryFact: Decodable {
    let label, value: String
}

struct GroceryDraft: Equatable {
    var english = ""
    var chinese = ""
    var brand = ""
    var madeIn = ""
    var category = "Uncategorized"
    var stores = ""
    var facts = GroceryPrice()

    var name: String { [english.trimmed, chinese.trimmed].filter { !$0.isEmpty }.joined(separator: " ") }
    var storeList: [String] {
        var seen = Set<String>()
        return stores.components(separatedBy: CharacterSet(charactersIn: ",，"))
            .map(\.trimmed).filter { !$0.isEmpty && seen.insert($0.lowercased()).inserted }
    }

    func record(over old: Fields, originalName: String) -> Fields {
        var record = old
        record["name"] = name
        record["englishName"] = english.trimmed
        record["chineseName"] = chinese.trimmed
        record["brand"] = brand.trimmed
        record["madeIn"] = madeIn.trimmed
        record["category"] = category
        record["stores"] = storeList
        record["photoLookupName"] = old["photoLookupName"] ?? originalName
        var details = old["facts"] as? Fields ?? [:]
        for (key, value) in facts.fields { details[key] = value }
        record["facts"] = details
        return record
    }
}

struct GroceryObservation: Identifiable {
    let id: String
    let facts: GroceryPrice
    let stores: [String]
    let date: String
    let recordedAt: String

    init?(_ row: Fields) {
        guard let id = row["id"] as? String, row["deletedAt"] == nil || row["deletedAt"] is NSNull else { return nil }
        self.id = id
        facts = GroceryPrice(fields: row.compactMapValues { $0 as? String }).calculated
        stores = row["stores"] as? [String] ?? []
        date = row["date"] as? String ?? ""
        recordedAt = row["recordedAt"] as? String ?? ""
    }
}

struct GroceryItem: Identifiable {
    let id: String
    let originalName: String
    let info: GroceryDraft
    let category: GroceryCategory
    let status: ShoppingStatus
    let weekly: Bool
    let later: Bool
    let photoFile: String
    let customPhoto: String
    let nutrition: [GroceryFact]
    let glycemicIndex: String
    let history: [GroceryObservation]
    let storeNumbers: [String: String]

    var title: String { info.chinese.isEmpty ? info.english : info.chinese }
    var subtitle: String { info.chinese.isEmpty ? "" : info.english }
    var organic: Bool { info.name.localizedCaseInsensitiveContains("organic") || info.name.contains("有机") }
    func matches(_ query: String) -> Bool {
        if query.trimmed.isEmpty { return true }
        let text = [info.name, info.brand, info.madeIn, info.stores, category.label, storeNumbers.values.joined(separator: " ")]
            .joined(separator: " ")
        return query.split(whereSeparator: \.isWhitespace).allSatisfy { text.localizedStandardContains(String($0)) }
    }
}

struct GroceryCatalog: Decodable {
    struct Seed: Decodable {
        let sourceList, key, name, englishName, chineseName, brand, category, photoFile: String
        let stores: [String]
        let facts: GroceryPrice
        let weeklyStaple, later: Bool
        let nutrition: [GroceryFact]
        let glycemicIndex: String
    }

    struct Photo: Decodable {
        let name, file: String
        let overrideCustomPhoto: Bool
    }

    let items: [Seed]
    let categories: [GroceryCategory]
    let photos: [Photo]

    func products(_ document: GroceryDocument) -> [GroceryItem] {
        let aliases = Dictionary(photos.map { ($0.name.lookup, $0) }, uniquingKeysWith: { _, last in last })
        var products: [GroceryItem] = []
        var seen = Set<String>()
        let edits = document["itemEdits"], moves = document["itemMoves"]
        let purchases = document["itemPurchases"], removals = document["itemRemovals"]

        func append(source: String, key: String, seed: Seed?, added: Fields) {
            let id = source + "::" + key
            guard removals[id] as? Bool != true, seen.insert(id).inserted else { return }
            let edit = edits[id] as? Fields ?? [:]
            let data = added.merging(edit) { _, new in new }
            let original = seed?.name ?? added["name"] as? String ?? ""
            let name = data["name"] as? String ?? original
            var english = data["englishName"] as? String ?? seed?.englishName ?? ""
            var chinese = data["chineseName"] as? String ?? seed?.chineseName ?? ""
            if (english.isEmpty && chinese.isEmpty) ||
                (edit["name"] != nil && edit["englishName"] == nil && edit["chineseName"] == nil) {
                english = name
                chinese = ""
            }
            let brand = data["brand"] as? String ?? seed?.brand ?? ""
            let category = data["category"] as? String ?? seed?.category ?? "Uncategorized"
            let stores = data["stores"] as? [String] ?? seed?.stores ?? []
            var facts = seed?.facts.fields ?? [:]
            for source in [added, edit] {
                for (key, value) in source["facts"] as? Fields ?? [:] {
                    if let text = value as? String, !text.trimmed.isEmpty, text != "Not listed" { facts[key] = text }
                }
            }
            let info = GroceryDraft(english: english, chinese: chinese, brand: brand, madeIn: data["madeIn"] as? String ?? "",
                                    category: category, stores: stores.joined(separator: ", "),
                                    facts: GroceryPrice(fields: facts).calculated)
            let saved = purchases[id] as? Fields
            let weekly = saved?["weeklyStaple"] as? Bool ?? seed?.weeklyStaple ??
                (name.range(of: #"^(free range organic grade a medium egg\b|(organic )?(bananas?|eggs?)\b|roast(ed)? chicken\b|rotisserie chicken\b|(鸡蛋|香蕉|烤鸡)(\s|$|[（(]))"#,
                            options: [.regularExpression, .caseInsensitive]) != nil)
            let legacy = purchases[id] as? Bool == true
            let status = ShoppingStatus(rawValue: saved?["status"] as? String ?? "") ?? (legacy ? .bought : weekly ? .needed : .saved)
            let later = (moves[id] as? String).map { $0 != "买菜" } ?? seed?.later ?? (source != "买菜")
            let lookup = data["photoLookupName"] as? String ?? original
            let candidates = [english, name, chinese, info.name, lookup, name + " by " + brand]
            let photo = candidates.lazy.compactMap { aliases[$0.lookup] }.first
            let custom = photo?.overrideCustomPhoto == true ? "" : data["photo"] as? String ?? ""
            let history = document.rows("priceHistory", id).compactMap(GroceryObservation.init)
                .sorted { ($0.date, $0.recordedAt) > ($1.date, $1.recordedAt) }
            let group = categories.first { $0.name == category }
                ?? GroceryCategory(name: category, label: category, group: category, emoji: "🥣")
            products.append(.init(id: id, originalName: original, info: info, category: group,
                                  status: status, weekly: weekly, later: later,
                                  photoFile: photo?.file ?? seed?.photoFile ?? "", customPhoto: custom,
                                  nutrition: seed?.nutrition ?? [], glycemicIndex: seed?.glycemicIndex ?? "",
                                  history: history, storeNumbers: data["storeItemNumbers"] as? [String: String] ?? [:]))
        }
        for seed in items { append(source: seed.sourceList, key: seed.key, seed: seed, added: [:]) }
        for list in document["itemAdds"].keys.sorted() {
            for addition in document.rows("itemAdds", list) {
                guard let key = addition["key"] as? String else { continue }
                append(source: list, key: key, seed: nil, added: addition)
            }
        }
        return products
    }
}

extension GroceryDocument {
    mutating func purchase(_ id: String, _ status: ShoppingStatus, weekly: Bool) {
        self["itemPurchases"][id] = ["status": status.rawValue, "weeklyStaple": weekly] as Fields
    }

    mutating func record(_ facts: GroceryPrice, stores: [String], for id: String, date: Date?, storeOnly: Bool = false) {
        guard facts.hasPrice else { return }
        var row: Fields = facts.fields
        row["stores"] = stores
        row["id"] = UUID().uuidString
        row["recordedAt"] = Date().ISO8601Format()
        if let date {
            let formatter = DateFormatter()
            formatter.locale = Locale(identifier: "en_US_POSIX")
            formatter.calendar = Calendar(identifier: .gregorian)
            formatter.dateFormat = "yyyy-MM-dd"
            row["date"] = formatter.string(from: date)
        } else {
            row["date"] = NSNull()
        }
        if storeOnly { row["kind"] = "store-price" }
        append(row, to: "priceHistory", for: id)
    }
}
