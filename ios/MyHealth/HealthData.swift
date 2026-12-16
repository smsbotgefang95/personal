import Foundation

enum Metric: String, CaseIterable, Identifiable, Codable, Sendable {
    case weight, bloodPressure, sleep, sleepScore, steps, exercise, restingHeartRate

    var id: String { rawValue }
}

/// Canonical units are kg, mmHg (systolic + diastolic), minutes, score out of 100, steps and bpm.
struct Reading: Identifiable, Codable, Equatable, Sendable {
    let id: UUID
    let metric: Metric
    let date: Date
    let value: Double
    let secondary: Double?

    init(id: UUID = UUID(), metric: Metric, date: Date, value: Double, secondary: Double? = nil) {
        self.id = id
        self.metric = metric
        self.date = date
        self.value = value
        self.secondary = secondary
    }
}

/// Read results are transient. An empty result need not mean the user has no measurements.
struct HealthSnapshot: Sendable {
    var readings: [Reading] = []
    var failed: Set<Metric> = []
    var birthday: DateComponents?
    var biologicalSex: String?
    var heightCM: Double?
}

enum SleepTotals {
    /// Count elapsed time once even if two devices cover the same period. An explicit
    /// awake stage overrides a second source's coarse, uninterrupted asleep interval.
    static func readings(asleep: [DateInterval], awake: [DateInterval], since start: Date,
                         calendar: Calendar) -> [Reading] {
        struct Change {
            var asleep = 0
            var awake = 0
        }
        var changes: [Date: Change] = [:]
        for span in asleep where span.duration > 0 {
            changes[span.start, default: Change()].asleep += 1
            changes[span.end, default: Change()].asleep -= 1
        }
        for span in awake where span.duration > 0 {
            changes[span.start, default: Change()].awake += 1
            changes[span.end, default: Change()].awake -= 1
        }

        // Keep stages separated by brief awakenings together across midnight.
        // A two-hour gap starts a new session. Naps count toward their wake day.
        var days: [Date: Reading] = [:]
        var lastWake: Date?
        var seconds: TimeInterval = 0
        func finishSession() {
            guard let wake = lastWake, wake >= start else { return }
            let day = calendar.startOfDay(for: wake)
            let minutes = (days[day]?.value ?? 0) + seconds / 60
            days[day] = Reading(metric: .sleep, date: wake, value: minutes)
        }

        var active = Change()
        var previous: Date?
        for (time, delta) in changes.sorted(by: { $0.key < $1.key }) {
            if let previous, active.asleep > 0, active.awake == 0 {
                if let lastWake, previous.timeIntervalSince(lastWake) >= 2 * 3600 {
                    finishSession()
                    seconds = 0
                }
                seconds += time.timeIntervalSince(previous)
                lastWake = time
            }
            active.asleep += delta.asleep
            active.awake += delta.awake
            previous = time
        }
        finishSession()
        return days.values.sorted { $0.date < $1.date }
    }
}

// Apple Health supplies daily totals for activity and sleep. Group repeated measurements
// (e.g. paired BP readings) before averaging, so a busy day doesn't outweigh other days.
struct ChartPeriod {
    let start: Date
    let today: Date
    let end: Date
    let daily: [Reading]
    let average: Reading?

    init(readings: [Reading], days: Int, now: Date = .now, calendar: Calendar = .current) {
        let midnight = calendar.startOfDay(for: now)
        let lower = calendar.date(byAdding: .day, value: 1 - days, to: midnight) ?? midnight
        start = lower
        today = midnight
        end = calendar.date(byAdding: .day, value: 1, to: midnight) ?? now
        let relevant = readings.filter { $0.date >= lower && $0.date <= now }
        let groups = Dictionary(grouping: relevant) { calendar.startOfDay(for: $0.date) }
        daily = groups.compactMap { Self.mean($1, date: $0) }.sorted { $0.date < $1.date }
        average = Self.mean(daily, date: midnight)
    }

    static func mean(_ readings: [Reading], date: Date) -> Reading? {
        guard let first = readings.first else { return nil }
        let count = Double(readings.count)
        let primary = readings.reduce(0) { $0 + $1.value } / count
        let paired = readings.compactMap(\.secondary)
        let secondary = paired.count == readings.count ? paired.reduce(0, +) / count : nil
        return Reading(id: first.id, metric: first.metric, date: date, value: primary, secondary: secondary)
    }
}
