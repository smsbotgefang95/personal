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

struct Trip: Decodable, Identifiable {
    let schemaVersion: Int
    let id, title: String
    let lodgingNote: String?
    let stays: [Stay]
    let days: [TripDay]

    func dayIndex(at now: Date, in zone: TimeZone = .current) -> Int? {
        let key = TripCalendar.dateKey(now, in: zone)
        return days.firstIndex { $0.date == key }
    }

    func night(on date: String) -> Stay? {
        stays.first { $0.checkIn <= date && date < $0.checkOut }
    }
}

struct Stay: Decodable, Identifiable {
    let id, name, heading, address, checkIn, checkOut: String
    let coordinate: Coordinate
    let notes, checkoutNotes: [String: String]?
}

struct TripDay: Decodable, Identifiable {
    var id: String { date }
    let date, city, area, tip: String
    let flight, lodgingNote, note, subheading: String?
    let visits: [Visit]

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

struct Visit: Decodable, Identifiable {
    let id, en, zh, kind: String
    let labelEn, labelZh, entry, visitNote, placeNote: String?
    let transfer, indoor: Bool
    let stayID: String?
    let coordinate: Coordinate?
    let arrive, depart, inboundMode, duration: String?
    let before, after: [Waypoint]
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

struct Waypoint: Decodable {
    let en, zh: String
    let coordinate: Coordinate?
}

struct Coordinate: Decodable, Hashable {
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
