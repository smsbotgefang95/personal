import Foundation

struct DatedReason: Identifiable {
    let id: String
    let reason: String
}

struct ReasonGroup: Identifiable {
    let id: String
    let dates: [String]
    let percent: Int
}

struct ReasonHistory {
    let entries: [DatedReason]
    let groups: [ReasonGroup]

    // The dashboard breaks ties in first recorded order. DailyTrendsData sorts by date.
    init(rows: [TrendRow], reason: (TrendRow) -> String?) {
        let items = rows.compactMap { row in
            reason(row).map { DatedReason(id: row.date, reason: $0) }
        }
        entries = items
        groups = Dictionary(grouping: items, by: \.reason).map { name, events in
            let share = Double(events.count) / Double(items.count) * 100
            return ReasonGroup(id: name, dates: events.map(\.id), percent: Int(share.rounded()))
        }.sorted {
            if $0.dates.count != $1.dates.count { return $0.dates.count > $1.dates.count }
            return ($0.dates.first ?? "") < ($1.dates.first ?? "")
        }
    }
}

struct MoodTrend {
    enum Interval: String { case day = "Daily", week = "Weekly", month = "Monthly" }
    let interval: Interval
    let periods: [HabitWeek]
    let answers: HabitCount
    let trackerDates: Int
    let notes: ReasonHistory
    let website: Bool

    init(rows: [TrendRow], weeks: [String: [TrendRow]], range: TrendRange) {
        website = range == .website
        trackerDates = rows.count
        notes = ReasonHistory(rows: rows) { $0.checkIn.moodNote }
        let grouped: [String: [TrendRow]]
        switch range {
        case .website, .year:
            interval = .month
            grouped = Dictionary(grouping: rows) { String($0.date.prefix(7)) + "-01" }
        case .quarter, .month:
            interval = .week
            grouped = weeks
        case .week:
            interval = .day
            grouped = Dictionary(grouping: rows, by: \.date)
        }
        var sum = HabitCount()
        var buckets = [HabitWeek]()
        for key in grouped.keys.sorted() {
            var count = HabitCount()
            for row in grouped[key] ?? [] { count.record(row.checkIn.moodAnswer) }
            // Skip unreported periods. A period with No answers still has a real zero.
            guard count.total > 0 else { continue }
            sum.yes += count.yes
            sum.no += count.no
            buckets.append(HabitWeek(id: key, count: count))
        }
        periods = buckets
        answers = sum
    }

    var summary: String {
        // Website uses every dated row in the feed, even when mood is blank.
        let total = website ? trackerDates : answers.total
        guard total > 0 else { return "No entries in this period" }
        let percent = Int((Double(answers.yes) / Double(total) * 100).rounded())
        return "\(answers.yes) of \(total) · \(percent)%"
    }
}
