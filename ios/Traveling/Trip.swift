import Foundation

// Calendar labels, not instants. Device time selects the day. The stop's local
// clock text is never converted to a different time zone.
enum TripCalendar {
    static func dateKey(_ date: Date, in zone: TimeZone = .current) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    static func date(_ key: String) -> Date? {
        let style = Date.ISO8601FormatStyle(timeZone: .gmt).year().month().day()
        guard let date = try? style.parse(key), dateKey(date, in: .gmt) == key else { return nil }
        return date
    }

    static func label(_ key: String) -> String {
        guard let date = date(key) else { return key }
        return date.formatted(Date.FormatStyle(timeZone: .gmt).weekday(.abbreviated).month(.abbreviated).day())
    }
}

struct Trip: Codable, Equatable, Identifiable {
    let schemaVersion: Int
    let id, title: String
    let lodgingNote: String?
    let stays: [Stay]
    var days: [TripDay]

    func dayIndex(at now: Date, in zone: TimeZone = .current) -> Int? {
        let key = TripCalendar.dateKey(now, in: zone)
        return days.firstIndex { $0.date == key }
    }

    func night(on date: String) -> Stay? {
        stays.first { $0.checkIn <= date && date < $0.checkOut }
    }
}

struct Stay: Codable, Equatable, Identifiable {
    let id, name, heading, address, checkIn, checkOut: String
    let coordinate: Coordinate
    let notes, checkoutNotes: [String: String]?
}

struct TripDay: Codable, Equatable, Identifiable {
    var id: String { date }
    let date, city, area, tip: String
    let flight, lodgingNote: String?
    var note, subheading: String?
    var visits: [Visit]

    // Several visits may share an address, including the start and end of a day.
    // Show one marker with all those visits while keeping the full timeline.
    var pins: [MapPin] {
        var pins = [MapPin]()
        for visit in visits {
            guard let coordinate = visit.coordinate else { continue }
            if let index = pins.firstIndex(where: { $0.id == coordinate }) {
                pins[index].visits.append(visit)
            } else {
                pins.append(MapPin(id: coordinate, visits: [visit]))
            }
        }
        return pins
    }
}

struct MapPin: Identifiable {
    let id: Coordinate
    var visits: [Visit]
}

struct Visit: Codable, Equatable, Identifiable {
    let id: String
    var en, zh, kind: String
    let labelEn, labelZh, entry, visitNote: String?
    var placeNote: String?
    let transfer, indoor: Bool
    let stayID: String?
    var coordinate: Coordinate?
    var arrive, depart, inboundMode, duration: String?
    var before, after: [Waypoint]
    let ticketURL: URL?
    let ticketLabel: String?

    var timeLabel: String {
        switch (arrive, depart) {
        case ("TBD", "TBD"), (nil, nil): return "Time TBD"
        case let (a?, d?): return "\(a) → \(d)"
        case let (a?, nil): return "Arrive \(a)"
        case let (nil, d?): return "Depart \(d)"
        }
    }
}

struct Waypoint: Codable, Equatable {
    let en, zh: String
    let coordinate: Coordinate?
}

struct Coordinate: Codable, Hashable {
    let latitude, longitude: Double

    var isValid: Bool {
        (-90...90).contains(latitude) && (-180...180).contains(longitude)
    }

    // Only send a destination when the traveler taps a link. The maps app
    // chooses an origin, so Traveling does not need location permission.
    var appleWalk: URL? {
        URL(string: "https://maps.apple.com/?dirflg=w&daddr=\(latitude),\(longitude)")
    }

    var googleWalk: URL? {
        URL(string: "https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=\(latitude)%2C\(longitude)")
    }
}

// Drafts use local clock strings just like the website. Only edited times are
// normalized. Untouched approximate times, unknown times and blanks stay distinct.
struct ItineraryEditError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

extension Visit {
    var isAdded: Bool { id.split(separator: ":").dropFirst().first == "added" }
    var sightName: String? { kind == "sight" && !isAdded ? labelEn ?? en : nil }

    static func clock(_ input: String?, original: String?) throws -> String? {
        if input == original { return original }
        let raw = (input ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if raw.isEmpty { return nil }
        let text = raw.lowercased().drop(while: { $0 == "≈" })
        guard let match = text.wholeMatch(of: #/([0-9]{1,2})(?::?([0-9]{2}))? *(am|pm)?/#),
              var hour = Int(match.1), let minute = Int(match.2 ?? "00"), minute < 60,
              match.3 == nil ? hour < 24 : (1...12).contains(hour) else {
            throw ItineraryEditError("Use a local time such as 09:30 or 3:15 PM, or clear the field.")
        }
        if let suffix = match.3 { hour = hour % 12 + (suffix == "pm" ? 12 : 0) }
        return String(format: "%02d:%02d", hour, minute)
    }
}

extension Coordinate {
    static func parse(latitude: String, longitude: String) throws -> Coordinate? {
        let lat = latitude.trimmingCharacters(in: .whitespacesAndNewlines)
        let lon = longitude.trimmingCharacters(in: .whitespacesAndNewlines)
        if lat.isEmpty && lon.isEmpty { return nil }
        guard let x = Double(lat), let y = Double(lon), Coordinate(latitude: x, longitude: y).isValid else {
            throw ItineraryEditError("Enter both latitude (−90 to 90) and longitude (−180 to 180), or leave both blank.")
        }
        return Coordinate(latitude: x, longitude: y)
    }
}

extension TripDay {
    func newPlace() -> Visit {
        let prefix = visits.first?.id.split(separator: ":").first.map(String.init) ?? date
        return Visit(id: "\(prefix):added:place-\(UUID().uuidString.lowercased())",
                     en: "", zh: "", kind: "sight", labelEn: nil, labelZh: nil,
                     entry: nil, visitNote: nil, transfer: false, indoor: false, stayID: nil,
                     before: [], after: [], ticketURL: nil, ticketLabel: nil)
    }

    mutating func updateVisit(_ draft: Visit) throws {
        let index = visits.firstIndex { $0.id == draft.id }
        let old = index.map { visits[$0] }
        var visit = old ?? draft
        if draft.isAdded {
            visit.en = draft.en.trimmingCharacters(in: .whitespacesAndNewlines)
            visit.zh = draft.zh.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !visit.en.isEmpty, !visit.zh.isEmpty else {
                throw ItineraryEditError("Enter both place names. You can use the same name in both fields.")
            }
            visit.kind = draft.kind
            visit.coordinate = draft.coordinate
        } else if old == nil {
            throw ItineraryEditError("This stop is no longer on the itinerary.")
        }
        visit.arrive = try Visit.clock(draft.arrive, original: old?.arrive)
        visit.depart = try Visit.clock(draft.depart, original: old?.depart)
        if let start = visit.arrive, let end = visit.depart, start != "TBD", end != "TBD",
           start.drop(while: { $0 == "≈" }) >= end.drop(while: { $0 == "≈" }) {
            throw ItineraryEditError("Departure must be later than arrival at this stop.")
        }
        if visit.sightName != nil { visit.placeNote = draft.placeNote }
        if let index { visits[index] = visit } else { visits.append(visit) }
    }
}

extension Trip {
    // Reconcile once on Save so dragging a stop back into place keeps the route.
    // Directions belong to a pair of stops, not to either stop in isolation.
    func applying(_ draft: TripDay) throws -> Trip {
        guard let index = days.firstIndex(where: { $0.id == draft.id }), !draft.visits.isEmpty else {
            throw ItineraryEditError("This travel day is unavailable.")
        }
        let original = days[index].visits
        let planned = original.filter { !$0.isAdded }.map(\.id)
        let retained = draft.visits.filter { !$0.isAdded }.map(\.id)
        guard Set(planned) == Set(retained), Set(draft.visits.map(\.id)).count == draft.visits.count else {
            throw ItineraryEditError("All planned stops must stay on this day.")
        }
        var result = self
        result.days[index] = draft
        for (i, visit) in draft.visits.enumerated() {
            let oldIndex = original.firstIndex { $0.id == visit.id }
            func sameStop(_ offset: Int) -> Bool {
                guard let oldIndex, original.indices.contains(oldIndex + offset),
                      draft.visits.indices.contains(i + offset) else { return false }
                let old = original[oldIndex + offset], new = draft.visits[i + offset]
                return old.id == new.id && old.coordinate == new.coordinate
            }
            if !sameStop(0) || !sameStop(-1) {
                result.days[index].visits[i].inboundMode = nil
                result.days[index].visits[i].duration = nil
                result.days[index].visits[i].before = []
            }
            if !sameStop(0) || !sameStop(1) { result.days[index].visits[i].after = [] }
            // The website keeps one note per sight, even on repeat visits.
            if let name = visit.sightName, let oldIndex, original[oldIndex].placeNote != visit.placeNote {
                for d in result.days.indices {
                    for v in result.days[d].visits.indices where result.days[d].visits[v].sightName == name {
                        result.days[d].visits[v].placeNote = visit.placeNote
                    }
                }
            }
        }
        return result
    }
}
