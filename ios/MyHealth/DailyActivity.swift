import Foundation

enum DailyHabit: String, CaseIterable, Identifiable {
    case workout, stretch, footbath, massage
    var id: String { rawValue }
    var label: String {
        switch self {
        case .workout: "Workout"
        case .stretch: "Stretching"
        case .footbath: "Foot bath"
        case .massage: "Massage"
        }
    }
}

// Preserve cell presence separately from numeric parsing. For example, zero is a
// completed answer and a legacy stop time can be present even if not chartable.
struct TrendCheckIn: Decodable {
    enum Field: String, CodingKey, CaseIterable {
        case workout, stretch, footbath, massage, badMood, wakeOnTime, water, stopWaterTime, nightUrination
        case sleepOnTime, sleepScore, minutesAwake, workoutNotes, moodReason, lateSleepReason
    }
    private let present: Set<Field>
    private let answers: [Field: String]
    private let reasons: [Field: String]

    init(from decoder: Decoder) throws {
        let cells = try decoder.container(keyedBy: Field.self)
        var filled = Set<Field>()
        var answers = [Field: String]()
        var reasons = [Field: String]()
        for key in Field.allCases {
            guard cells.contains(key), try !cells.decodeNil(forKey: key) else { continue }
            if let value = try? cells.decode(String.self, forKey: key) {
                guard !value.isEmpty else { continue }
                switch key {
                case .workoutNotes, .moodReason, .lateSleepReason:
                    reasons[key] = value
                default:
                    if value == "Yes" || value == "No" { answers[key] = value }
                }
            } else if [.workoutNotes, .moodReason, .lateSleepReason].contains(key) {
                if (try? cells.decode(Double.self, forKey: key)) == 0 ||
                    (try? cells.decode(Bool.self, forKey: key)) == false { continue }
            }
            filled.insert(key)
        }
        present = filled
        self.answers = answers
        // Only keep notes applicable to an actual event, in the in-memory snapshot.
        if answers[.badMood] != "Yes" { reasons[.moodReason] = nil }
        if answers[.workout] != "No" { reasons[.workoutNotes] = nil }
        if answers[.sleepOnTime] != "No" { reasons[.lateSleepReason] = nil }
        self.reasons = reasons
    }

    func answer(_ habit: DailyHabit) -> String? { Field(rawValue: habit.rawValue).flatMap { answers[$0] } }
    var moodAnswer: String? { answers[.badMood] }
    var moodNote: String? { reasons[.moodReason] }
    var lateReason: String? {
        guard answers[.sleepOnTime] == "No" else { return nil }
        return reasons[.lateSleepReason] ?? "No reason noted"
    }
    var skipReason: String? {
        guard answers[.workout] == "No" else { return nil }
        let value = reasons[.workoutNotes]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return value.isEmpty ? "No reason noted" : value
    }

    func completion(tracked: String?) -> DayCompletion {
        var required: [(Field, String)] = [
            (.workout, "Workout"), (.stretch, "Stretch"), (.footbath, "Foot Bath"), (.massage, "Massage"),
            (.badMood, "Bad Mood"), (.wakeOnTime, "Wake on Time"), (.water, "Water"),
            (.stopWaterTime, "Stop Time"), (.nightUrination, "Night Urination")
        ]
        if tracked != "No" {
            required += [(.sleepOnTime, "Sleep on Time"), (.sleepScore, "Sleep Score"), (.minutesAwake, "Min Awake")]
        }
        if answers[.workout] == "No" { required.append((.workoutNotes, "Workout Reason")) }
        if answers[.badMood] == "Yes" { required.append((.moodReason, "Mood Reason")) }
        if tracked != "No", answers[.sleepOnTime] == "No" { required.append((.lateSleepReason, "Late Sleep Reason")) }
        let missing = required.filter { !present.contains($0.0) }.map { $0.1 }
        return DayCompletion(missing: missing, required: required.count)
    }
}

struct DayCompletion {
    let missing: [String]
    let required: Int
    var complete: Bool { missing.isEmpty }
    var empty: Bool { missing.count == required }
}

struct CompletionHistory {
    let days: [String: DayCompletion]
    let today: String
    var elapsed: [String: DayCompletion] { days.filter { $0.key < today } }

    init(rows: [TrendRow], today: Date = .now) {
        self.today = DailyDate.day(today)
        days = Dictionary(uniqueKeysWithValues: rows.map { ($0.date, $0.checkIn.completion(tracked: $0.tracked)) })
    }

    func month(_ date: Date) -> [String] {
        let cal = DailyDate.calendar
        guard let start = cal.dateInterval(of: .month, for: date)?.start,
              let range = cal.range(of: .day, in: .month, for: date) else { return [] }
        return range.compactMap { cal.date(byAdding: .day, value: $0 - 1, to: start).map(DailyDate.day) }
    }

    func summary(month: Date? = nil) -> String {
        let prefix = month.map { String(DailyDate.day($0).prefix(7)) } ?? ""
        let counted = elapsed.filter { prefix.isEmpty || $0.key.hasPrefix(prefix) }
        let done = counted.values.filter(\.complete).count
        return "\(done) of \(counted.count) complete · \(counted.count - done) incomplete"
    }
}

struct HabitCount: Equatable {
    var yes = 0
    var no = 0
    var total: Int { yes + no }
    var percent: Int { total == 0 ? 0 : Int((Double(yes * 100) / Double(total)).rounded()) }
    var caption: String { total == 0 ? "No recorded answers" : "\(percent)% · \(yes) of \(total)" }

    mutating func record(_ value: String?) {
        if value == "Yes" { yes += 1 }
        if value == "No" { no += 1 }
    }
}

struct HabitWeek: Identifiable {
    let id: String
    let count: HabitCount
}

struct HabitTrend: Identifiable {
    let id: DailyHabit
    let total: HabitCount
    let weeks: [HabitWeek]

    init(habit: DailyHabit, groups: [String: [TrendRow]]) {
        id = habit
        var result = HabitCount()
        var weekly = [HabitWeek]()
        for start in groups.keys.sorted() {
            var count = HabitCount()
            for row in groups[start] ?? [] { count.record(row.checkIn.answer(habit)) }
            guard count.total > 0 else { continue }
            weekly.append(HabitWeek(id: start, count: count))
            result.yes += count.yes
            result.no += count.no
        }
        total = result
        weeks = weekly
    }
}
