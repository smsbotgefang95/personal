import Foundation
import CryptoKit
import Observation

/// Preserve the original sheet cells (including legacy clock strings and fractional water).
/// Each dated row and each (log, id) appears once. No events are inferred from daily totals.
struct DailyHistory: Codable, Equatable, Sendable {
    typealias Fields = [String: String]
    static let blank = Dictionary(uniqueKeysWithValues: DailySchema.fieldNames.map { ($0, "") })
    var days: [String: Fields] = [:]
    var events: [DailyEvent] = []
    var extraStops: [String: String] = [:]

    static func importing(_ data: Data, flags: Fields, events: [DailyEvent]) throws -> Self {
        guard let rows = try JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            throw DailyError.invalidResponse
        }
        var history = Self(events: events)
        for row in rows {
            var fields = blank
            for key in fields.keys {
                guard let raw = row[key], !(raw is NSNull) else { continue }
                if let text = raw as? String { fields[key] = text }
                else if let n = raw as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID() {
                    fields[key] = n.stringValue
                } else { throw DailyError.invalidResponse }
            }
            guard let date = row["date"] as? String, let stamp = DailyDate.date(date),
                  DailyDate.day(stamp) == date else {
                guard fields.values.allSatisfy(\.isEmpty) else { throw DailyError.invalidResponse }
                continue // Empty spreadsheet labels are not tracking records.
            }
            guard history.days[date] == nil, DailySchema.fieldNames.subtracting(["sleepTracked"]).isSubset(of: row.keys)
            else { throw DailyError.invalidResponse }
            fields["sleepTracked"] = flags[date] ?? fields["sleepTracked"]
            history.days[date] = fields
        }
        for (date, flag) in flags where history.days[date] == nil {
            history.days[date, default: blank]["sleepTracked"] = flag
        }
        try history.validate()
        return history
    }

    func validate() throws {
        guard (!days.isEmpty || !events.isEmpty), days.allSatisfy({ date, fields in
            DailyDate.date(date).map(DailyDate.day) == date && Set(fields.keys) == DailySchema.fieldNames
        }), Set(events.map { $0.kind.rawValue + ":" + $0.id }).count == events.count else {
            throw DailyError.invalidResponse
        }
    }

    func fields(_ date: String) -> Fields {
        var row = days[date] ?? Self.blank
        if let text = row["stopWaterTime"],
           let match = text.firstMatch(of: #/\s([0-2][0-9]:[0-5][0-9]):[0-5][0-9] GMT[+-][0-9]{4}/#) {
            row["stopWaterTime"] = String(match.1)
        }
        return row
    }

    func trends() throws -> DailyTrendsData {
        let rows = days.map { date, row in row.merging(["date":date]) { _, new in new } }
        let decoded = try JSONDecoder().decode([TrendRow].self, from: JSONEncoder().encode(rows))
        return try DailyTrendsData(rows: decoded, flags: [:], events: events)
    }

    // Length-prefixed UTF-8 makes the comparison independent of JSON escaping, ordering and locale.
    var fingerprint: String {
        var data = Data()
        func add(_ value: String) {
            data.append(contentsOf: "\(value.utf8.count):".utf8)
            data.append(contentsOf: value.utf8)
        }
        let keys = DailySchema.fieldNames.sorted()
        for date in days.keys.sorted() {
            add(date)
            for key in keys { add(key); add(days[date]?[key] ?? "") }
        }
        for event in events.sorted(by: { ($0.kind.rawValue, $0.id) < ($1.kind.rawValue, $1.id) }) {
            for text in [event.kind.rawValue, event.id, event.date, event.time, String(event.amount),
                         event.color ?? "", event.urgency ?? "", event.source ?? "", event.createdAt ?? "",
                         event.revision ?? ""] { add(text) }
        }
        return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    func match(_ item: DailyEvent) -> DailyEvent? {
        events.first { $0.kind == item.kind && $0.id == item.id }
    }

    mutating func replace(_ old: DailyEvent?, with new: DailyEvent?) throws {
        guard let item = old ?? new, match(item) == old else { throw DailyError.eventChanged }
        if item.kind == .water {
            for date in Set([old?.date, new?.date].compactMap({ $0 })) {
                let row = fields(date)
                let prior = events.filter { $0.kind == .water && $0.date == date }
                let raw = row["water"] ?? ""
                guard let total = Int(raw.isEmpty ? "0" : raw), (0...10_000_000).contains(total)
                else { throw DailyError.legacyWater }
                let remainder = max(0, total - prior.reduce(0) { $0 + $1.amount })
                let stop = row["stopWaterTime"] ?? ""
                if remainder == 0 || stop.isEmpty { extraStops[date] = nil }
                else if !prior.contains(where: { $0.time == stop }) { extraStops[date] = stop }
                var after = prior.filter { $0.id != item.id }
                if let new, new.date == date { after.append(new) }
                let amount = remainder + after.reduce(0) { $0 + $1.amount }
                days[date, default: Self.blank]["water"] = amount == 0 ? "" : String(amount)
                days[date, default: Self.blank]["stopWaterTime"] = amount == 0 ? "" :
                    max(extraStops[date] ?? "", after.map(\.time).max() ?? "")
            }
        }
        // Preserve any manually recorded trips without a matching log entry.
        let before = old?.nightTripDay
        let after = new?.nightTripDay
        if before != after {
            for day in [before, after].compactMap({ $0 }) {
                let logged = events.lazy.filter { $0.nightTripDay == day }.count
                let recorded = Int(fields(day)["nightUrination"] ?? "") ?? 0
                let total = max(recorded, logged) + (day == after ? 1 : -1)
                days[day, default: Self.blank]["nightUrination"] = String(total)
            }
        }
        events.removeAll { $0.kind == item.kind && $0.id == item.id }
        if let new { events.append(new) }
    }
}

enum QueuedEdit: Codable, Equatable {
    case day(String, base: DailyHistory.Fields, changes: DailyHistory.Fields)
    case event(before: DailyEvent?, after: DailyEvent?)
}

struct DailyJournal: Codable, Equatable {
    let owner: Data
    var history: DailyHistory
    // v1 writes already updated history atomically. Decode old receipts for
    // compatibility, but never replay them or enqueue new ones.
    var queue = [QueuedEdit]()
    var paused = false
    var refreshed = Date()
}

@Observable @MainActor
final class DailyLocal: DailyAPI {
    private let file: URL
    private var journal: DailyJournal?
    private var active = true
    private(set) var checksum = ""
    var ready: Bool { journal != nil }
    var status: String { "Saved on this iPhone" }
    var stopCount: Int { journal?.history.extraStops.count ?? 0 }
    var stopChecksum: String {
        let stops = journal?.history.extraStops ?? [:]
        let text = stops.keys.sorted().map { $0 + "=" + (stops[$0] ?? "") }.joined(separator: "\n")
        return SHA256.hash(data: Data(text.utf8)).map { String(format: "%02x", $0) }.joined()
    }
    var counts: String {
        guard let history = journal?.history else { return "Preparing history…" }
        let water = history.events.filter { $0.kind == .water }.count
        return "\(history.days.count) dates · \(water) water · \(history.events.count - water) urine"
    }

    init(directory: URL) {
        file = directory.appending(path: "daily-history-v1.json")
    }

    func suspend() { active = false; journal = nil; checksum = "" }

    private func current() throws -> DailyJournal {
        guard active, let journal else { throw DailyError.unavailable }
        return journal
    }

    private func commit(_ next: DailyJournal) throws {
        guard active else { throw CancellationError() }
        try next.history.validate()
        let disk = DailyDisk(directory: file.deletingLastPathComponent())
        let data = try JSONEncoder().encode(next)
        guard try JSONDecoder().decode(DailyJournal.self, from: data) == next else {
            throw DailyError.invalidResponse
        }
        var dir = file.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        #if os(iOS)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try dir.setResourceValues(values)
        #endif
        try data.write(to: file, options: [.atomic, .completeFileProtection])
        guard try Data(contentsOf: file) == data else { throw CocoaError(.fileWriteUnknown) }
        if try disk.read() == nil { try disk.persist(DailyRecovery()) }
        journal = next
        checksum = next.history.fingerprint
        NotificationCenter.default.post(name: .init("MyHealth.recordsSaved"), object: nil)
    }

    // Optional one-time metadata from the old tracker. Bind it to the
    // complete history, and never reconstruct a drink from a stop time.
    private struct LegacyStops: Decodable {
        let fingerprint: String
        let stops: [String: String]
    }

    func prepare() async throws {
        guard journal == nil else { return }
        let dir = file.deletingLastPathComponent()
        let disk = DailyDisk(directory: dir)
        let transfer = dir.deletingLastPathComponent().appending(path: "daily-legacy-stops-v1.json")
        let hasTransfer = FileManager.default.fileExists(atPath: transfer.path)
        var next: DailyJournal
        do {
            next = try JSONDecoder().decode(DailyJournal.self, from: Data(contentsOf: file))
            guard next.owner.count == 32 else { throw DailyError.invalidResponse }
            try next.history.validate()
        } catch CocoaError.fileReadNoSuchFile {
            guard !hasTransfer else { throw DailyError.invalidResponse }
            // A new installation remains empty until its first real save.
            next = DailyJournal(owner: Data(SHA256.hash(data: Data(UUID().uuidString.utf8))), history: DailyHistory())
        }
        if hasTransfer {
            let packet = try JSONDecoder().decode(LegacyStops.self, from: Data(contentsOf: transfer))
            guard packet.fingerprint == next.history.fingerprint,
                  packet.stops.allSatisfy({ date, time in
                      DailyDate.date(date).map(DailyDate.day) == date &&
                      time.wholeMatch(of: #/(?:[01][0-9]|2[0-3]):[0-5][0-9]/#) != nil
                  }) else { throw DailyError.invalidResponse }
            next.history.extraStops.merge(packet.stops) { existing, _ in existing }
        }
        if hasTransfer || !next.queue.isEmpty || next.paused {
            next.queue.removeAll()
            next.paused = false
            try commit(next)
            if hasTransfer { try FileManager.default.removeItem(at: transfer) }
        }
        try disk.retireCredential()
        journal = next
        checksum = next.history.fingerprint
    }

    func trends() async throws -> DailyTrendsData { try current().history.trends() }
    func day(_ date: String) async throws -> DailyHistory.Fields { try current().history.fields(date) }
    func water() async throws -> [DailyEvent] { try current().history.events.filter { $0.kind == .water } }
    func urine() async throws -> [DailyEvent] { try current().history.events.filter { $0.kind == .urine } }

    func save(_ date: String, base: DailyHistory.Fields, changes: DailyHistory.Fields) async throws -> DailyHistory.Fields {
        var next = try current()
        let row = next.history.fields(date)
        guard DailyDate.date(date).map(DailyDate.day) == date, Set(changes.keys).isSubset(of: DailySchema.fieldNames) else { throw DailyError.rejected }
        guard !changes.isEmpty, changes.keys.allSatisfy({ base[$0] != nil && row[$0] == base[$0] }) else {
            throw DailyError.conflict(row)
        }
        if let water = changes["water"] {
            let amount = next.history.events.filter { $0.kind == .water && $0.date == date }.reduce(0) { $0 + $1.amount }
            guard (Int(water) ?? 0) >= amount else { throw DailyError.waterBelowEntries }
        }
        next.history.days[date, default: DailyHistory.blank].merge(changes) { _, new in new }

        try commit(next)
        return next.history.fields(date)
    }

    func add(_ event: DailyEvent) async throws -> DailyEvent {
        if let prior = try current().history.match(event) {
            guard prior.sameDetails(as: event) else { throw DailyError.eventChanged }
            return prior
        }
        try stage(nil, event)
        return event
    }
    func update(_ original: DailyEvent, to replacement: DailyEvent) async throws -> DailyEvent {
        guard replacement.id == original.id, replacement.kind == original.kind else { throw DailyError.rejected }
        try stage(original, replacement)
        return replacement
    }
    func delete(_ original: DailyEvent) async throws { try stage(original, nil) }

    private func stage(_ old: DailyEvent?, _ new: DailyEvent?) throws {
        var next = try current()
        if let event = new {
            guard event.validForLogging else { throw DailyError.rejected }
        }
        try next.history.replace(old, with: new)
        if let new, new.kind == .urine, next.history.days.isEmpty {
            next.history.days[DailyDate.trackingDay(new.date, time: new.time)] = DailyHistory.blank
        }
        try commit(next)
    }

}
