import Foundation

enum DailyDate {
    static var calendar: Calendar { Calendar(identifier: .gregorian) }

    static func day(_ value: Date = .now) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: value)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    static func time(_ value: Date) -> String {
        let parts = calendar.dateComponents([.hour, .minute], from: value)
        return String(format: "%02d:%02d", parts.hour!, parts.minute!)
    }

    static func date(_ day: String, time: String = "12:00") -> Date? {
        let parts = (day + "-" + time).split(whereSeparator: { $0 == "-" || $0 == ":" }).compactMap { Int($0) }
        guard parts.count == 5 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2],
                                                  hour: parts[3], minute: parts[4]))
    }

    static func previous(_ day: String) -> String {
        guard let date = date(day), let prior = calendar.date(byAdding: .day, value: -1, to: date) else { return day }
        return self.day(prior)
    }

    static func trackingDay(_ day: String, time: String) -> String {
        time < "06:00" ? previous(day) : day
    }
}

struct DailyDraft: Codable {
    let date: String
    private(set) var fields: [String: String]
    private(set) var changes = [String: String]()
    // Keep the exact value seen at the first edit, including an explicit blank or zero.
    private(set) var base = [String: String]()

    init(date: String, fields: [String: String]) {
        self.date = date
        self.fields = fields
    }

    subscript(_ name: String) -> String {
        changes[name] ?? fields[name] ?? ""
    }

    // Suggestions belong only to the editor until the user saves.
    private var clearedDefaults: Set<String>?

    var checkIn: DailyDraft {
        guard let stamp = DailyDate.date(date) else { return self }
        let weekday = DailyDate.calendar.component(.weekday, from: stamp)
        let weekend = weekday == 1 || weekday == 7
        var result = self
        var keys = ["sleepOnTime", "wakeOnTime", "sleepTracked", "workout"]
        if !weekend { keys += ["stretch", "footbath", "massage"] }
        for key in keys {
            guard fields[key] == "", changes[key] == nil, clearedDefaults?.contains(key) != true else { continue }
            result.edit(key, weekend && key == "workout" ? "NA" : "Yes")
        }
        return result
    }

    var conflicts: [String] {
        changes.keys.filter { base[$0] != fields[$0] }.sorted()
    }

    mutating func edit(_ key: String, _ value: String) {
        guard let remote = fields[key] else { return }
        if value.isEmpty {
            clearedDefaults = (clearedDefaults ?? []).union([key])
        } else {
            clearedDefaults?.remove(key)
        }
        if value == remote {
            changes[key] = nil
            base[key] = nil
        } else {
            if base[key] == nil { base[key] = remote }
            changes[key] = value
        }
    }

    mutating func refresh(_ latest: [String: String]) {
        fields = latest
        for (key, value) in changes where latest[key] == value {
            changes[key] = nil
            base[key] = nil
        }
    }

    mutating func resolve(_ key: String, keepMine: Bool) {
        if keepMine { base[key] = fields[key] }
        else { edit(key, fields[key] ?? "") }
    }

    var validation: String? {
        for (key, name, limit) in [("sleepScore", "Sleep score", 100), ("minutesAwake", "Minutes awake", 1440),
                                   ("nightUrination", "Nighttime trips", 999), ("water", "Water", 99999)] {
            guard let text = changes[key], !text.isEmpty else { continue }
            guard text.allSatisfy({ $0.isASCII && $0.isNumber }), let n = Int(text), n <= limit else {
                return "\(name) must be a whole number from 0 to \(limit)."
            }
        }
        if let text = changes["moodReason"] {
            if text.unicodeScalars.count > 500 { return "Use up to 500 characters for the mood note." }
            if text.trimmingCharacters(in: .whitespaces).hasPrefix("=") || text.unicodeScalars.contains(where: { $0.value < 32 }) {
                return "Use one line of text without a leading equals sign for the mood note."
            }
        }
        return nil
    }
}

enum DailyKind: String, Identifiable {
    case water = "Water", urine = "Urine"
    var id: String { rawValue }
    var minimum: Int { self == .water ? 1 : 5 }
    var presets: [Int] { self == .water ? [150, 250, 500] : [150, 250, 350] }

    func event(_ amount: Int, at date: Date, color: String = "", urgency: String = "") -> DailyEvent {
        DailyEvent(date: DailyDate.day(date), time: DailyDate.time(date),
                   amountMl: self == .water ? amount : nil, volumeMl: self == .urine ? amount : nil,
                   color: self == .urine ? color : nil, urgency: self == .urine ? urgency : nil)
    }
}

extension DailyEvent {
    var kind: DailyKind { amountMl == nil ? .urine : .water }
    var amount: Int { amountMl ?? volumeMl ?? 0 }

    var nightTripDay: String? {
        guard kind == .urine else { return nil }
        return DailyDate.trackingDay(date, time: time)
    }

    var validForLogging: Bool {
        guard DailyDate.date(date).map(DailyDate.day) == date,
              time.wholeMatch(of: #/(?:[01][0-9]|2[0-3]):[0-5][0-9]/#) != nil,
              !id.isEmpty, (amountMl == nil) != (volumeMl == nil) else { return false }
        return (kind.minimum...5000).contains(amount)
    }

    func sameDetails(as other: DailyEvent) -> Bool {
        id == other.id && date == other.date && time == other.time &&
        amountMl == other.amountMl && volumeMl == other.volumeMl &&
        (color ?? "") == (other.color ?? "") && (urgency ?? "") == (other.urgency ?? "")
    }

    func edited(date: String? = nil, time: String, amount: Int, color: String, urgency: String) -> DailyEvent {
        DailyEvent(id: id, date: date ?? self.date, time: time,
                   amountMl: kind == .water ? amount : nil, volumeMl: kind == .urine ? amount : nil,
                   color: kind == .urine ? color : nil, urgency: kind == .urine ? urgency : nil,
                   source: source)
    }
}

struct DailyTotals {
    let water: [DailyEvent]
    let urine: [DailyEvent]
    let urineDay: String
    let waterMl: Int
    let unitemized: Int
    var urineMl: Int { urine.reduce(0) { $0 + $1.amount } }

    init(day: DailyDraft, events: [DailyEvent], now: Date = .now) {
        // The site's two quick buttons use calendar water and 6 am to 6 am urine.
        // At 5 am the current visit still belongs to the preceding tracking day.
        let tracking = day.date == DailyDate.day(now)
            ? DailyDate.trackingDay(day.date, time: DailyDate.time(now)) : day.date
        urineDay = tracking
        let newest = events.sorted { ($0.date, $0.time) > ($1.date, $1.time) }
        water = newest.filter { $0.kind == .water && $0.date == day.date }
        urine = newest.filter { $0.kind == .urine && DailyDate.trackingDay($0.date, time: $0.time) == tracking }
        let itemized = water.reduce(0) { $0 + $1.amount }
        waterMl = max(Int(day.fields["water"] ?? "") ?? 0, itemized)
        unitemized = waterMl - itemized
    }
}
