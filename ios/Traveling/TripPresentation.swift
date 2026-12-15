import Foundation

// Older synced trips include translations separated by middle dots.
extension String {
    var itineraryLabel: String {
        components(separatedBy: " · ").filter { $0.range(of: #"\p{Han}"#, options: .regularExpression) == nil }
            .joined(separator: " · ")
    }
}

// The website uses civil dates and the local clock at each stop. Neither
// should move when the phone crosses a time zone.
extension TripCalendar {
    private static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .gmt
        return calendar
    }

    static func range(_ first: String, _ last: String) -> String {
        guard let start = date(first), let end = date(last) else { return "\(first) – \(last)" }
        let format = DateIntervalFormatter()
        format.locale = Locale(identifier: "en_US")
        format.timeZone = .gmt
        format.dateTemplate = "MMMdyyyy"
        return format.string(from: start, to: end).replacing(#/\s*–\s*/#, with: "–")
    }

    static func shortDate(_ key: String) -> String {
        guard let date = date(key) else { return key }
        let parts = calendar.dateComponents([.month, .day], from: date)
        let weekday = date.formatted(Date.FormatStyle(locale: Locale(identifier: "en_US"), timeZone: .gmt)
            .weekday(.abbreviated))
        return "\(weekday), \(parts.month!)/\(parts.day!)"
    }

    static func nights(_ start: String, _ end: String) -> Int {
        guard let a = date(start), let b = date(end) else { return 0 }
        return calendar.dateComponents([.day], from: a, to: b).day ?? 0
    }

    private static func minutes(_ clock: String) -> Int? {
        guard let match = clock.wholeMatch(of: #/≈?([0-9]{1,2}):([0-9]{2})/#),
              let h = Int(match.1), h < 24, let m = Int(match.2), m < 60 else { return nil }
        return 60 * h + m
    }

    static func clockLabel(_ clock: String) -> String {
        guard let time = minutes(clock) else { return clock }
        let prefix = clock.hasPrefix("≈") ? "≈" : ""
        let hour = (time / 60 + 11) % 12 + 1
        return prefix + String(format: "%d:%02d", hour, time % 60) + (time < 720 ? " AM" : " PM")
    }

    static func interval(_ from: String?, _ to: String?) -> String? {
        guard let from, let to, let a = minutes(from), let b = minutes(to), b > a else { return nil }
        let hours = (b - a) / 60, mins = (b - a) % 60
        if hours == 0 { return "\(mins) min" }
        return "\(hours)h" + (mins > 0 ? " \(mins)m" : "")
    }
}

extension Trip {
    var dateRange: String {
        guard let first = days.first, let last = days.last else { return title }
        return TripCalendar.range(first.date, last.date)
    }
}

extension TripDay {
    var dateLabel: String { TripCalendar.shortDate(date) }

    func number(for visit: Visit) -> Int? {
        guard !visit.transfer, let index = visits.firstIndex(where: { $0.id == visit.id }) else { return nil }
        return visits[...index].filter { !$0.transfer }.count
    }
}

struct StayEvent {
    let title, detail: String
}

extension Stay {
    func event(on date: String) -> StayEvent? {
        guard checkIn <= date, date <= checkOut else { return nil }
        if date == checkOut {
            return StayEvent(title: "Check-out", detail: checkoutNotes?[date]?.itineraryLabel ?? "")
        }
        let night = TripCalendar.nights(checkIn, date) + 1
        let total = TripCalendar.nights(checkIn, checkOut)
        return StayEvent(title: date == checkIn ? "Check-in" : notes?[date]?.itineraryLabel ?? "Stay",
                         detail: "Night \(night) of \(total)")
    }
}

extension Visit {
    var displayTime: String {
        switch (arrive, depart) {
        case ("TBD", "TBD"), (nil, nil): return "Time TBD"
        case let (a?, d?): return "\(TripCalendar.clockLabel(a)) – \(TripCalendar.clockLabel(d))"
        case let (a?, nil): return "Arrive \(TripCalendar.clockLabel(a))"
        case let (nil, d?): return "Depart \(TripCalendar.clockLabel(d))"
        }
    }

    var stayLength: String? { TripCalendar.interval(arrive, depart) }
}

extension Visit {
    // A meal at a hotel keeps its lodging reference and gets the meal icon.
    var iconKind: String {
        if (en + " " + zh).range(of: #"(?i)\b(breakfast|brunch|lunch|dinner)\b|[早午晚][餐饭飯]"#, options: .regularExpression) != nil {
            return "restaurant"
        }
        switch kind {
        case "airport", "hotel", "restaurant", "rail", "bus", "ferry": return kind
        default: return transfer ? "transfer" : "sight"
        }
    }
}
