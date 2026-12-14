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
        let trip = try JSONDecoder().decode(Trip.self, from: data)
        guard trip.schemaVersion == 1 else { throw TripError.unsupported }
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
                if let url = visit.ticketURL, url.scheme != "https" || url.host == nil {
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

    init(directory: URL = .applicationSupportDirectory) {
        self.directory = directory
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
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var options: Data.WritingOptions = [.atomic]
        #if os(iOS)
        options.insert(.completeFileProtection)
        #endif
        try Data(text.utf8).write(to: url, options: options)
    }
}
