import Foundation

typealias Fields = [String: Any]

enum GroceryFailure: LocalizedError {
    case format, invalidLibrary, save, stale, missing

    var errorDescription: String? {
        switch self {
        case .format: return "The shopping data is incomplete. Sync stopped to protect your lists."
        case .invalidLibrary: return "Grocery couldn’t load the catalog or saved lists. Reopen the app to try again."
        case .save: return "Grocery couldn’t save the changes. Check available storage and try again."
        case .stale: return "This item changed while you were editing. Reopen it to review the latest version."
        case .missing: return "This item has been removed."
        }
    }
}

// The website replaces its document on POST. Keep its original objects, including
// custom photos, legacy keys and fields the native UI doesn't edit.
struct GroceryDocument {
    private static let maps = ["itemPurchases", "itemEdits", "itemMoves", "itemRemovals", "itemRestorations"]
    private static let arrays = ["itemAdds": "key", "priceHistory": "id"]
    private(set) var raw: Fields

    init() {
        raw = ["customBrandOptions": [String]()]
        for field in Self.maps + Self.arrays.keys { raw[field] = Fields() }
    }

    init(validating raw: Fields) throws {
        guard raw["customBrandOptions"] is [String], Self.maps.allSatisfy({ raw[$0] is Fields }),
              raw["itemEdits"] is [String: Fields] else { throw GroceryFailure.format }
        for (field, identifier) in Self.arrays {
            guard let lists = raw[field] as? [String: [Fields]] else { throw GroceryFailure.format }
            for records in lists.values {
                let ids = records.compactMap { $0[identifier] as? String }
                guard !ids.contains(""), Set(ids).count == records.count else { throw GroceryFailure.format }
            }
        }
        self.raw = raw
    }

    init(data: Data) throws {
        guard let raw = try JSONSerialization.jsonObject(with: data) as? Fields else { throw GroceryFailure.format }
        try self.init(validating: raw)
    }

    func data() throws -> Data {
        try JSONSerialization.data(withJSONObject: raw, options: [.withoutEscapingSlashes])
    }

    subscript(_ field: String) -> Fields {
        get { raw[field] as? Fields ?? [:] }
        set { raw[field] = newValue }
    }

    func rows(_ field: String, _ id: String) -> [Fields] { self[field][id] as? [Fields] ?? [] }

    mutating func append(_ record: Fields, to field: String, for id: String) {
        self[field][id] = rows(field, id) + [record]
    }

    var isEmpty: Bool {
        Self.maps.allSatisfy { self[$0].isEmpty } && Self.arrays.keys.allSatisfy { self[$0].isEmpty }
    }

    // A retry after a lost acknowledgement must never duplicate a new item or a price.
    func applying(_ changes: Self) -> Self {
        var result = self
        for field in Self.maps where !changes[field].isEmpty {
            result[field].merge(changes[field]) { _, new in new }
        }
        for (field, identifier) in Self.arrays {
            for id in changes[field].keys {
                let existing = Set(rows(field, id).compactMap { $0[identifier] as? String })
                result[field][id] = rows(field, id) + changes.rows(field, id).filter {
                    !existing.contains($0[identifier] as? String ?? "")
                }
            }
        }
        return result
    }

    // Compare with the last downloaded copy, not the phone's edited version.
    // Newly recorded prices and new items have UUIDs and merge independently.
    func conflicts(since previous: Self, changes: Self) -> [String: Set<String>] {
        var result: [String: Set<String>] = [:]
        for field in Self.maps {
            for (id, change) in changes[field] {
                let current = self[field][id]
                if !Self.equal(current, previous[field][id]) && !Self.equal(current, change) {
                    result[field, default: []].insert(id)
                }
            }
        }
        return result
    }

    static func equal(_ lhs: Any?, _ rhs: Any?) -> Bool {
        if lhs == nil { return rhs == nil }
        return (lhs as? NSObject)?.isEqual(rhs) == true
    }

    // Keep any edit made while the request was in flight.
    func subtracting(_ sent: Self) -> Self {
        var rest = self
        for field in Self.maps {
            for (id, value) in sent[field] where Self.equal(value, self[field][id]) {
                rest[field].removeValue(forKey: id)
            }
        }
        for (field, identifier) in Self.arrays {
            for id in sent[field].keys {
                let sentIDs = Set(sent.rows(field, id).compactMap { $0[identifier] as? String })
                let remaining = rows(field, id).filter { !sentIDs.contains($0[identifier] as? String ?? "") }
                rest[field][id] = remaining.isEmpty ? nil : remaining
            }
        }
        return rest
    }

    func acknowledges(_ sent: Self) -> Bool {
        for field in Self.maps {
            for (id, value) in sent[field] where !Self.equal(self[field][id], value) { return false }
        }
        for (field, identifier) in Self.arrays {
            for id in sent[field].keys {
                let actual = Set(rows(field, id).compactMap { $0[identifier] as? String })
                for entry in sent.rows(field, id) where !actual.contains(entry[identifier] as? String ?? "") {
                    return false
                }
            }
        }
        return true
    }
}

struct GroceryLibrary {
    var server = GroceryDocument()
    var pending = GroceryDocument()
    var lastSync: Date?
    var current: GroceryDocument { server.applying(pending) }

    static func load(from url: URL) throws -> Self {
        do {
            let data = try Data(contentsOf: url)
            guard let root = try JSONSerialization.jsonObject(with: data) as? Fields,
                  root["version"] as? Int == 1, let server = root["server"] as? Fields,
                  let pending = root["pending"] as? Fields else { throw GroceryFailure.format }
            return try Self(server: .init(validating: server), pending: .init(validating: pending),
                            lastSync: (root["lastSync"] as? Double).map(Date.init(timeIntervalSince1970:)))
        } catch CocoaError.fileReadNoSuchFile {
            return Self()
        }
    }

    func save(to url: URL) throws {
        var root: Fields = ["version": 1, "server": server.raw, "pending": pending.raw]
        root["lastSync"] = lastSync?.timeIntervalSince1970
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            let data = try JSONSerialization.data(withJSONObject: root, options: [.withoutEscapingSlashes])
            try data.write(to: url, options: [.atomic, .completeFileProtection])
        } catch {
            throw GroceryFailure.save
        }
    }
}
