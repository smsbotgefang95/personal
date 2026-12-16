import Foundation

@main
struct HealthDataTests {
    static func main() throws {
        try testReadingRoundTrip()
        testSleepTotals()
        testDailyAverages()
        try testDaylightSaving()
        print("Health data tests passed")
    }

    static func testReadingRoundTrip() throws {
        let measurement = Reading(metric: .bloodPressure, date: Date(timeIntervalSince1970: 1234),
                                  value: 124, secondary: 81)
        let encoded = try JSONEncoder().encode([measurement])
        let restored = try JSONDecoder().decode([Reading].self, from: encoded)
        precondition(restored == [measurement])
        let snapshot = HealthSnapshot(readings: restored)
        precondition(snapshot.failed.isEmpty && snapshot.heightCM == nil && snapshot.birthday == nil)
        precondition(Metric.allCases.contains(.sleepScore))
    }

    static func testDailyAverages() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let now = Date(timeIntervalSince1970: 43_200)
        func pair(_ hoursAgo: Int, _ top: Double, _ bottom: Double) -> Reading {
            Reading(metric: .bloodPressure, date: now.addingTimeInterval(-Double(hoursAgo) * 3600),
                    value: top, secondary: bottom)
        }
        let readings = [pair(0, 112, 76), pair(1, 120, 80), pair(144, 124, 82),
                        pair(168, 150, 90), pair(-1, 140, 88)]
        let period = ChartPeriod(readings: readings, days: 7, now: now, calendar: calendar)
        precondition(period.daily.count == 2)
        precondition(period.daily.last?.value == 116 && period.daily.last?.secondary == 78)
        precondition(period.average?.value == 120 && period.average?.secondary == 80)
        precondition(ChartPeriod(readings: [], days: 7, now: now, calendar: calendar).average == nil)
    }

    static func testSleepTotals() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let midnight = Date(timeIntervalSince1970: 0)
        func time(_ minutes: Int) -> Date { midnight.addingTimeInterval(Double(minutes * 60)) }
        func span(_ start: Int, _ end: Int) -> DateInterval { DateInterval(start: time(start), end: time(end)) }
        func totals(_ asleep: [DateInterval], awake: [DateInterval] = []) -> [Reading] {
            SleepTotals.readings(asleep: asleep, awake: awake, since: midnight, calendar: calendar)
        }

        precondition(totals([]).isEmpty)
        precondition(totals([span(0, 0)]).isEmpty)
        precondition(totals([span(10, 15)], awake: [span(5, 20)]).isEmpty)
        // Include pre-midnight stages if the actual wake was in range. An earlier
        // nap and a brief awake gap across midnight contribute no minutes.
        let firstNight = totals([span(-90, -10), span(10, 370), span(-500, -450)])
        precondition(firstNight.count == 1 && firstNight[0].value == 440 && firstNight[0].date == time(370))

        // Adjacent stages, a continuous second device and duplicate awake reports.
        let overlap = totals([span(-60, 420), span(0, 420), span(-60, 0), span(180, 420)],
                             awake: [span(30, 45), span(35, 50)])
        precondition(overlap.count == 1 && overlap[0].metric == .sleep && overlap[0].value == 460)
        precondition(overlap[0].date == time(420))

        // Two nights plus a nap, sent out of order. The second night starts
        // before midnight and must not join the day of the nap.
        let days = totals([span(1350, 1800), span(-30, 420), span(800, 830)])
        precondition(days.map(\.value) == [480, 450])
        precondition(days.map(\.date) == [time(830), time(1800)])
    }

    static func testDaylightSaving() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/New_York")!
        // 11 pm to 7 am spans seven hours in spring and nine in fall.
        for (start, end, minutes) in [("2024-03-10T04:00:00Z", "2024-03-10T11:00:00Z", 420.0),
                                      ("2024-11-03T03:00:00Z", "2024-11-03T12:00:00Z", 540.0)] {
            let night = try DateInterval(start: Date(start, strategy: .iso8601), end: Date(end, strategy: .iso8601))
            let days = SleepTotals.readings(asleep: [night], awake: [],
                                            since: calendar.startOfDay(for: night.end), calendar: calendar)
            precondition(days.count == 1 && days[0].date == night.end && days[0].value == minutes)
        }
    }
}
