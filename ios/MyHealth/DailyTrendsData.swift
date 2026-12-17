import Foundation

// Only decode the tracker fields used by the charts. Blank cells are not zeros.
struct TrendRow: Decodable {
    let date: String
    let checkIn: TrendCheckIn
    var score, awake: Double?
    let water, trips: Double?
    let stop: String?
    var tracked: String?

    enum CodingKeys: String, CodingKey {
        case date, sleepScore, minutesAwake, water, nightUrination, stopWaterTime, sleepTracked
    }

    init(from decoder: Decoder) throws {
        checkIn = try TrendCheckIn(from: decoder)
        let values = try decoder.container(keyedBy: CodingKeys.self)
        func number(_ key: CodingKeys) -> Double? {
            let raw = (try? values.decode(String.self, forKey: key))?.trimmingCharacters(in: .whitespacesAndNewlines)
            guard let value = (try? values.decode(Double.self, forKey: key)) ?? raw.flatMap(Double.init),
                  value.isFinite, value >= 0, value < 1_000_000 else { return nil }
            return value
        }
        date = (try? values.decode(String.self, forKey: .date)) ?? ""
        score = number(.sleepScore)
        awake = number(.minutesAwake)
        water = number(.water)
        trips = number(.nightUrination)
        tracked = try? values.decode(String.self, forKey: .sleepTracked)
        stop = try? values.decode(String.self, forKey: .stopWaterTime)
    }

    // Like timeInputValue on the site, preserve the wall clock in 1899 spreadsheet strings.
    static func stopHour(_ text: String?) -> Int? {
        guard let text, let match = text.firstMatch(of: #/(?:^|[\sT])([0-9]{1,2}):[0-5][0-9](?::[0-5][0-9])?(?:\s*([AaPp][Mm]))?(?=$|[\s.Z+\-])/#),
              let hour = Int(match.1) else { return nil }
        guard let suffix = match.2 else { return hour < 24 ? hour : nil }
        guard (1...12).contains(hour) else { return nil }
        return hour % 12 + (suffix.uppercased() == "PM" ? 12 : 0)
    }
}

enum TrendRange: String, CaseIterable {
    case website = "Overview", week = "7 days", month = "30 days", quarter = "90 days", year = "1 year"
    var length: Int? {
        switch self {
        case .website: nil
        case .week: 7
        case .month: 30
        case .quarter: 90
        case .year: 365
        }
    }
}

extension Array where Element == Double {
    var mean: Double? { isEmpty ? nil : reduce(0, +) / Double(count) }
}

struct TrendPoint: Identifiable, Equatable {
    let id: String
    let value: Double
    var second: Double?
    init(_ id: String, _ value: Double, second: Double? = nil) {
        self.id = id
        self.value = value
        self.second = second
    }
}

struct TrendVolume: Identifiable, Equatable {
    let id: String
    var water: Int?
    var urine: Int?
}

struct TrendBucket: Identifiable {
    let id: String
    let values: [Double]
}

struct DailyTrendsData {
    let rows: [TrendRow]
    let events: [DailyEvent]
    let volumes: [TrendVolume]

    init(rows: [TrendRow], flags: [String: String], events: [DailyEvent]) throws {
        var seen = Set<String>()
        var byDay = [String: TrendVolume]()
        var checked = [TrendRow]()
        for row in rows {
            // The sheet feed includes non-date labels. The dashboard drops them before grouping.
            guard row.date.wholeMatch(of: #/[0-9]{4}-[0-9]{2}-[0-9]{2}/#) != nil,
                  let date = DailyDate.date(row.date), DailyDate.day(date) == row.date else { continue }
            guard seen.insert(row.date).inserted else { throw DailyError.invalidResponse }
            var checkedRow = row
            checkedRow.tracked = flags[row.date] ?? row.tracked
            if checkedRow.tracked == "No" { checkedRow.score = nil }
            if checkedRow.score == nil { checkedRow.awake = nil }
            checked.append(checkedRow)
            if let water = row.water {
                byDay[row.date] = TrendVolume(id: row.date, water: Int(water.rounded()))
            }
        }
        // Mirror hydrationDailyData. Subtract timed drinks before shifting them to 6 AM days.
        // A manually entered remainder belongs on the original calendar day.
        for event in events where event.amountMl != nil {
            if let total = byDay[event.date]?.water {
                byDay[event.date]?.water = max(0, total - event.amount)
            }
        }
        for event in events {
            let key = DailyDate.trackingDay(event.date, time: event.time)
            var day = byDay[key] ?? TrendVolume(id: key)
            if let drink = event.amountMl { day.water = (day.water ?? 0) + drink }
            if let visit = event.volumeMl { day.urine = (day.urine ?? 0) + visit }
            byDay[key] = day
        }
        self.rows = checked.sorted { $0.date < $1.date }
        self.events = events.sorted { ($0.date, $0.time) < ($1.date, $1.time) }
        volumes = byDay.values.sorted { $0.id < $1.id }
    }

    func series(_ range: TrendRange, today: Date = .now) -> TrendSeries {
        TrendSeries(data: self, range: range, today: today)
    }
}

struct TrendSeries {
    let sleep, awake, water, nights: [TrendPoint]
    let volumes: [TrendVolume]
    let scoreByTrips, tripsByStop: [TrendBucket]
    let meanScore, meanAwake, meanWater: Double?
    let weekly: Bool
    let scoreCount: Int
    let habits: [HabitTrend]
    let mood: MoodTrend
    let lateNights, skippedWorkouts: ReasonHistory

    init(data: DailyTrendsData, range: TrendRange, today: Date) {
        let cal = DailyDate.calendar
        let start = range.length.flatMap { cal.date(byAdding: .day, value: 1 - $0, to: today) }.map(DailyDate.day)
        let end = DailyDate.day(today)
        func included(_ key: String) -> Bool {
            guard let start else { return true }
            return key >= start && key <= end
        }
        let rows = data.rows.filter { included($0.date) }
        let grouped = range == .website || range == .year
        weekly = grouped
        let weeks = Dictionary(grouping: rows) { row -> String in
            guard let date = DailyDate.date(row.date) else { return row.date }
            let offset = (cal.component(.weekday, from: date) + 5) % 7
            return DailyDate.day(cal.date(byAdding: .day, value: -offset, to: date) ?? date)
        }
        habits = DailyHabit.allCases.map { HabitTrend(habit: $0, groups: weeks) }
        mood = MoodTrend(rows: rows, weeks: weeks, range: range)
        lateNights = ReasonHistory(rows: rows) { $0.tracked == "No" ? nil : $0.checkIn.lateReason }
        skippedWorkouts = ReasonHistory(rows: rows) { $0.checkIn.skipReason }
        let groups = grouped ? weeks : Dictionary(grouping: rows, by: \.date)
        func points(_ key: KeyPath<TrendRow, Double?>) -> [TrendPoint] {
            groups.keys.sorted().compactMap { day in
                guard let mean = groups[day]?.compactMap({ $0[keyPath: key] }).mean else { return nil }
                return TrendPoint(day, grouped ? mean.rounded() : mean)
            }
        }
        sleep = points(\.score)
        awake = points(\.awake)
        let scores = rows.compactMap(\.score)
        meanScore = scores.mean
        scoreCount = scores.count
        meanAwake = grouped ? awake.map(\.value).filter { $0 > 0 }.mean?.rounded() : rows.compactMap(\.awake).mean
        // The calendar water chart excludes legacy amounts below 100, and zeros from the mean.
        water = rows.compactMap { row in
            guard let amount = row.water, amount == 0 || amount >= 100 else { return nil }
            return TrendPoint(row.date, amount)
        }
        meanWater = water.map(\.value).filter { $0 > 0 }.mean?.rounded()
        volumes = range == .website ? Array(data.volumes.suffix(14)) : data.volumes.filter { included($0.id) }

        var byTrips = Array(repeating: [Double](), count: 4)
        var byStop = Array(repeating: [Double](), count: 6)
        var recent = [(String, Double)]()
        var counts = [TrendPoint]()
        for row in data.rows {
            guard let n = row.trips, let date = DailyDate.date(row.date) else { continue }
            let first = DailyDate.day(cal.date(byAdding: .day, value: -6, to: date) ?? date)
            recent.removeAll { $0.0 < first }
            recent.append((row.date, n))
            guard included(row.date) else { continue }
            counts.append(TrendPoint(row.date, n, second: recent.map { $0.1 }.mean))
            if let score = row.score { byTrips[min(Int(n), 3)].append(score) }
            if let hour = TrendRow.stopHour(row.stop) {
                byStop[min(5, max(0, hour / 2 - 5))].append(n)
            }
        }
        nights = counts
        scoreByTrips = zip(["0 trips", "1 trip", "2 trips", "3+ trips"], byTrips).map(TrendBucket.init)
        tripsByStop = zip(["Before noon", "Noon–2 PM", "2–4 PM", "4–6 PM", "6–8 PM", "8 PM or later"], byStop).map(TrendBucket.init)
    }
}
