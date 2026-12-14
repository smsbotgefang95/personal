import Foundation

enum TripError: LocalizedError {
    case missing, unsupported, invalid(String)

    var errorDescription: String? {
        switch self {
        case .missing: return "The itinerary is missing from this build."
        case .unsupported: return "This itinerary needs a different version of Traveling."
        case .invalid(let item): return "The bundled plan contains an invalid \(item)."
        }
    }
}

enum TripStore {
    static func bundled(in bundle: Bundle = .main) throws -> Trip {
        guard let url = bundle.url(forResource: "italy-2027", withExtension: "json") else {
            throw TripError.missing
        }
        return try decode(Data(contentsOf: url))
    }

    static func decode(_ data: Data) throws -> Trip {
        try validate(JSONDecoder().decode(Trip.self, from: data))
    }

    static func validate(_ trip: Trip) throws -> Trip {
        guard trip.schemaVersion == 1, trip.id == "italy-2027" else { throw TripError.unsupported }
        guard !trip.days.isEmpty, !trip.id.isEmpty, !trip.title.isEmpty else {
            throw TripError.invalid("trip")
        }
        var stayIDs = Set<String>()
        for stay in trip.stays {
            guard stayIDs.insert(stay.id).inserted, !stay.id.isEmpty,
                  stay.coordinate.isValid, TripCalendar.date(stay.checkIn) != nil,
                  TripCalendar.date(stay.checkOut) != nil, stay.checkIn < stay.checkOut else {
                throw TripError.invalid("stay \(stay.id)")
            }
        }
        var previous = ""
        var visitIDs = Set<String>()
        for day in trip.days {
            guard day.date > previous, TripCalendar.date(day.date) != nil, !day.visits.isEmpty else {
                throw TripError.invalid("day \(day.date)")
            }
            previous = day.date
            for visit in day.visits {
                guard !visit.id.isEmpty, visitIDs.insert(visit.id).inserted,
                      !visit.en.isEmpty, visit.coordinate?.isValid != false,
                      (visit.before + visit.after).allSatisfy({ $0.coordinate?.isValid != false }) else {
                    throw TripError.invalid("visit \(visit.id)")
                }
                if let id = visit.stayID, !stayIDs.contains(id) {
                    throw TripError.invalid("hotel reference at \(visit.id)")
                }
                if let url = visit.ticketURL, url.scheme != "https" || url.host == nil || url.user != nil {
                    throw TripError.invalid("ticket link at \(visit.id)")
                }
            }
        }
        return trip
    }
}

// Local edits stay outside the replaceable bundle. No note is keyed by a row
// position or place name. One file per day also isolates read and write errors.
struct DayNotes {
    let directory: URL
    var syncWhileLocked: Bool

    init(directory: URL = .applicationSupportDirectory, syncWhileLocked: Bool = false) {
        self.directory = directory
        self.syncWhileLocked = syncWhileLocked
    }

    private func file(tripID: String, date: String) throws -> URL {
        guard tripID.wholeMatch(of: #/[a-z0-9-]+/#) != nil, TripCalendar.date(date) != nil else {
            throw TripError.invalid("note identifier")
        }
        return directory.appending(path: "\(tripID)-\(date).txt")
    }

    func read(tripID: String, date: String) throws -> String {
        let url = try file(tripID: tripID, date: date)
        do {
            return try String(contentsOf: url, encoding: .utf8)
        } catch CocoaError.fileReadNoSuchFile {
            return ""
        }
    }

    func save(_ text: String, tripID: String, date: String) throws {
        let url = try file(tripID: tripID, date: date)
        try writeProtected(Data(text.utf8), to: url)
    }

    // The existing per-day text files remain authoritative, including notes
    // written before pairing. This separate file records only sync history.
    struct History: Codable, Equatable {
        var base = ""
        var attempted: String?
        var conflict: String?
    }

    fileprivate var historyURL: URL { directory.appending(path: "italy-2027-private-history.json") }

    func history() throws -> [String: History] {
        do {
            let records = try JSONDecoder().decode([String: History].self, from: Data(contentsOf: historyURL))
            guard records.allSatisfy({ date, state in
                TripCalendar.date(date) != nil &&
                [state.base, state.attempted, state.conflict].compactMap { $0 }
                    .allSatisfy { $0.utf8.count <= 16384 }
            }) else { throw TripError.invalid("private note history") }
            return records
        } catch CocoaError.fileReadNoSuchFile { return [:] }
    }

    func saveHistory(_ records: [String: History]) throws {
        try writeProtected(JSONEncoder().encode(records), to: historyURL)
    }

    private func writeProtected(_ data: Data, to url: URL) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var options: Data.WritingOptions = [.atomic]
        #if os(iOS)
        options.insert(syncWhileLocked ? .completeFileProtectionUntilFirstUserAuthentication : .completeFileProtection)
        #endif
        try data.write(to: url, options: options)
    }
}

// The server returns one complete revision. Validate before replacing the
// last known-good file, including when loading that file on a cold start.
struct PublishedPlan: Codable {
    let revision: String
    let updatedAt: Date
    let trip: Trip
    // Only the local cache can set these. Keep the server base intact until
    // the complete edited copy has been accepted, even across app restarts.
    var pending: Trip?
    var canEdit: Bool?
    var canSyncNotes: Bool?
    var attempted: Trip?

    static func decode(_ data: Data, local: Bool = false) throws -> PublishedPlan {
        guard data.count <= (local ? 3 : 1) * 1024 * 1024 else { throw TripError.invalid("download size") }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let plan = try decoder.decode(Self.self, from: data)
        guard !plan.revision.isEmpty else { throw TripError.invalid("revision") }
        guard local || (plan.pending == nil && plan.canEdit == nil && plan.attempted == nil && plan.canSyncNotes == nil) else {
            throw TripError.invalid("source")
        }
        _ = try TripStore.validate(plan.trip)
        if let draft = plan.pending { _ = try TripStore.validate(draft) }
        if let attempted = plan.attempted { _ = try TripStore.validate(attempted) }
        return plan
    }
}

struct PlanCache {
    var directory: URL = .applicationSupportDirectory
    var syncWhileLocked = false
    private var file: URL { directory.appending(path: "italy-2027-published.json") }

    func load() throws -> PublishedPlan? {
        do { return try PublishedPlan.decode(Data(contentsOf: file), local: true) }
        catch CocoaError.fileReadNoSuchFile { return nil }
    }

    func replace(with data: Data) throws -> PublishedPlan {
        let plan = try PublishedPlan.decode(data)
        try save(plan)
        return plan
    }

    func save(_ plan: PublishedPlan) throws {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        let data = try encoder.encode(plan)
        _ = try PublishedPlan.decode(data, local: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var options: Data.WritingOptions = [.atomic]
        #if os(iOS)
        options.insert(syncWhileLocked ? .completeFileProtectionUntilFirstUserAuthentication : .completeFileProtection)
        #endif
        try data.write(to: file, options: options)
    }

    // Migrate metadata in place. Enumerating first distinguishes an absent
    // file from a protected file whose attributes cannot currently be read.
    func setFileProtection(syncWhileLocked: Bool, includeNotes: Bool) throws {
        #if os(iOS)
        let manager = FileManager.default
        let files: [URL]
        do {
            files = try manager.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
        } catch CocoaError.fileReadNoSuchFile {
            return // No Application Support directory yet.
        }
        let target: FileProtectionType = syncWhileLocked ? .completeUntilFirstUserAuthentication : .complete
        let history = DayNotes(directory: directory).historyURL.lastPathComponent
        var changes: [(path: String, previous: FileProtectionType)] = []
        for url in files {
            let name = url.lastPathComponent
            if name != file.lastPathComponent {
                guard includeNotes else { continue }
                if name != history {
                    guard let match = name.wholeMatch(of: #/italy-2027-([0-9]{4}-[0-9]{2}-[0-9]{2})\.txt/#),
                          TripCalendar.date(String(match.1)) != nil else { continue }
                }
            }
            let attributes = try manager.attributesOfItem(atPath: url.path)
            guard attributes[.type] as? FileAttributeType == .typeRegular,
                  let previous = attributes[.protectionKey] as? FileProtectionType else {
                throw TripError.invalid("file protection")
            }
            if previous != target { changes.append((url.path, previous)) }
        }
        var applied = 0
        do {
            for change in changes {
                try manager.setAttributes([.protectionKey: target], ofItemAtPath: change.path)
                applied += 1
            }
        } catch {
            for change in changes.prefix(applied).reversed() {
                try? manager.setAttributes([.protectionKey: change.previous], ofItemAtPath: change.path)
            }
            throw error
        }
        #endif
    }

    func clear() throws {
        do { try FileManager.default.removeItem(at: file) }
        catch CocoaError.fileNoSuchFile {}
    }
}
