import Foundation

/// Entirely fictional and never written to disk or to HealthKit.
enum SampleData {
    static func make(now: Date = .now) -> (HealthArchive, HealthSnapshot) {
        var sample = HealthArchive()
        sample.profile.name = "Alex"
        sample.profile.sleepGoalMinutes = 480
        sample.profile.stepGoal = 8000
        sample.profile.heightCM = 172
        var snapshot = HealthSnapshot()
        let calendar = Calendar.current
        for i in 0..<42 {
            let date = calendar.date(byAdding: .day, value: -i, to: now)!
            let minutes = [458, 389, 487, 432, 402, 477, 373][i % 7] + i / 2
            let steps = [8534, 6290, 7230, 11080, 9566, 7340, 8125][i % 7] + i * 11
            snapshot.readings += [
                Reading(metric: .sleep, date: date, value: Double(minutes)),
                Reading(metric: .steps, date: date, value: Double(steps)),
                Reading(metric: .exercise, date: date, value: Double(steps / 190)),
                Reading(metric: .restingHeartRate, date: date, value: Double(62 + i % 5))
            ]
            sample.manual.append(Reading(metric: .sleepScore, date: date, value: Double(minutes / 6 + 10)))
            if i.isMultiple(of: 2) {
                let kg = 73.2 + Double(i) / 22 + sin(Double(i)) * 0.35
                sample.manual.append(Reading(metric: .weight, date: date, value: kg))
            }
            if i % 3 == 1 {
                sample.manual.append(Reading(metric: .bloodPressure, date: date, value: Double(117 + i % 8),
                                             secondary: Double(74 + i % 5)))
            }
        }
        return (sample, snapshot)
    }
}
