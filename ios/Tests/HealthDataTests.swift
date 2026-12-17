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

        let summary = SleepTotals.summarize(
            asleep: [span(-60, 90), span(100, 420), span(720, 750), span(-60, 90)],
            awake: [span(-80, -60), span(30, 45), span(35, 50), span(420, 450)],
            since: midnight, calendar: calendar)
        precondition(summary.sessions.count == 2)
        let night = summary.sessions[0]
        precondition(night.onset == time(-60) && night.wake == time(420))
        precondition(night.awakeSeconds == 20 * 60 && night.asleepSeconds == 450 * 60)
        precondition(summary.sessions[1].awakeSeconds == 0 && summary.readings.first?.value == 480)
        precondition(SleepSession.onTime(time(-15), target: 15, calendar: calendar))
        precondition(!SleepSession.onTime(time(15), target: 23 * 60, calendar: calendar))
        precondition(SleepSession.onTime(time(420), target: 420, calendar: calendar))
        precondition(!SleepSession.onTime(time(421), target: 420, calendar: calendar))
        // Synthetic adjacent stages. A 29-second final stage straddles a
        // minute tick, and a short awakening rounds within one minute.
        func seconds(_ a: Int, _ b: Int) -> DateInterval {
            DateInterval(start: midnight.addingTimeInterval(Double(a)),
                         end: midnight.addingTimeInterval(Double(b)))
        }
        let staged = SleepTotals.summarize(
            asleep: [seconds(10, 104), seconds(136, 225), seconds(265, 338), seconds(338, 367)],
            awake: [seconds(104, 136), seconds(225, 265)], since: midnight, calendar: calendar)
        precondition(staged.sessions.first?.wake == time(7))
        precondition(staged.sessions.first?.awakeSeconds == 0)
        precondition(staged.readings.first?.value == 7)
        // Seven synthetic nights exercise both sides of the half-minute
        // threshold, exact boundaries and subsecond samples. Preserve awake time.
        for (startOffset, endOffset) in [(0.0, 0.0), (45, 0), (0, 15), (59, 59),
                                         (30, 30), (55, 1), (0.1, 0.1)] {
            let start = time(-60).addingTimeInterval(startOffset)
            let end = time(360).addingTimeInterval(-endOffset)
            let sample = SleepTotals.summarize(asleep: [DateInterval(start: start, end: end)],
                awake: [seconds(610, 1195)], since: midnight, calendar: calendar)
            precondition(sample.sessions.count == 1)
            let session = sample.sessions[0]
            precondition(session.onset == time(-60) && session.wake == time(360))
            precondition(session.awakeSeconds == 600 && session.asleepSeconds == 410 * 60)
            precondition(sample.readings.first?.value == 410)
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
