import Foundation
import HealthKit

@MainActor
final class HealthReader {
    private let store = HKHealthStore()
    var isAvailable: Bool { HKHealthStore.isHealthDataAvailable() }

    func requestAccess() async throws {
        guard isAvailable else { throw HKError(.errorHealthDataUnavailable) }
        // HealthKit authorizes the component quantities, not the BP correlation itself.
        let types: Set<HKObjectType> = [
            HKCharacteristicType(.dateOfBirth), HKCharacteristicType(.biologicalSex),
            HKQuantityType(.height), HKQuantityType(.bodyMass),
            HKQuantityType(.bloodPressureSystolic), HKQuantityType(.bloodPressureDiastolic),
            HKCategoryType(.sleepAnalysis), HKQuantityType(.stepCount),
            HKQuantityType(.appleExerciseTime), HKQuantityType(.restingHeartRate)
        ]
        // A completed choice can also mean limited or no access. Only queries
        // tell us which readings are available. A failed preflight isn't a denial.
        let status = try? await store.statusForAuthorizationRequest(toShare: [], read: types)
        if status != .unnecessary {
            try await store.requestAuthorization(toShare: [], read: types)
        }
    }

    func fetch() async -> HealthSnapshot {
        let metrics = Metric.allCases.filter { $0 != .sleepScore }
        guard isAvailable else { return HealthSnapshot(failed: Set(metrics)) }
        return await HealthQueries(store: store).snapshot(for: metrics)
    }
}

/// All queries in a refresh use one local calendar and time window. Keep sample
/// processing (particularly a year of sleep stages) off the main actor.
private struct HealthQueries: Sendable {
    let store: HKHealthStore
    let calendar = Calendar.current
    let end = Date()
    var start: Date {
        calendar.date(byAdding: .day, value: -364, to: calendar.startOfDay(for: end))!
    }

    func snapshot(for metrics: [Metric]) async -> HealthSnapshot {
        var snapshot = HealthSnapshot()
        snapshot.birthday = try? store.dateOfBirthComponents()
        switch try? store.biologicalSex().biologicalSex {
        case .female: snapshot.biologicalSex = "Female"
        case .male: snapshot.biologicalSex = "Male"
        case .other: snapshot.biologicalSex = "Other"
        default: break
        }
        async let height = try? latestHeight()
        await withTaskGroup(of: (Metric, [Reading]?, [SleepSession]).self) { group in
            for metric in metrics {
                group.addTask {
                    do {
                        if metric == .sleep {
                            let result = try await sleep()
                            return (metric, result.readings, result.sessions)
                        }
                        return (metric, try await readings(for: metric), [])
                    }
                    catch HKError.errorNoData { return (metric, [], []) }
                    catch { return (metric, nil, []) }
                }
            }
            for await (metric, readings, sessions) in group {
                if metric == .sleep { snapshot.sleepSessions = sessions }
                if let readings {
                    snapshot.readings.append(contentsOf: readings)
                } else {
                    snapshot.failed.insert(metric)
                }
            }
        }
        snapshot.heightCM = await height
        snapshot.readings.sort { $0.date < $1.date }
        return snapshot
    }

    private func latestHeight() async throws -> Double? {
        let beforeNow = HKQuery.predicateForSamples(withStart: nil, end: end, options: .strictEndDate)
        let query = HKSampleQueryDescriptor(
            predicates: [.quantitySample(type: HKQuantityType(.height), predicate: beforeNow)],
            sortDescriptors: [SortDescriptor(\.startDate, order: .reverse)], limit: 1
        )
        let samples = try await query.result(for: store)
        return samples.first?.quantity.doubleValue(for: .meterUnit(with: .centi))
    }

    private func readings(for metric: Metric) async throws -> [Reading] {
        let range = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
        switch metric {
        case .weight, .restingHeartRate:
            let type = HKQuantityType(metric == .weight ? .bodyMass : .restingHeartRate)
            let unit: HKUnit = metric == .weight ? .gramUnit(with: .kilo) : .count().unitDivided(by: .minute())
            let query = HKSampleQueryDescriptor(
                predicates: [.quantitySample(type: type, predicate: range)], sortDescriptors: []
            )
            let samples = try await query.result(for: store)
            return samples.map {
                Reading(id: $0.uuid, metric: metric, date: $0.startDate, value: $0.quantity.doubleValue(for: unit))
            }
        case .bloodPressure:
            let query = HKSampleQueryDescriptor(
                predicates: [.correlation(type: HKCorrelationType(.bloodPressure), predicate: range)],
                sortDescriptors: []
            )
            let samples = try await query.result(for: store)
            let systolic = HKQuantityType(.bloodPressureSystolic)
            let diastolic = HKQuantityType(.bloodPressureDiastolic)
            return samples.compactMap { pair in
                // Never match unrelated observations by proximity or position.
                let top = pair.objects(for: systolic)
                let bottom = pair.objects(for: diastolic)
                guard top.count == 1, bottom.count == 1,
                      let sys = top.first as? HKQuantitySample,
                      let dia = bottom.first as? HKQuantitySample else { return nil }
                return Reading(id: pair.uuid, metric: metric, date: pair.startDate,
                               value: sys.quantity.doubleValue(for: .millimeterOfMercury()),
                               secondary: dia.quantity.doubleValue(for: .millimeterOfMercury()))
            }
        case .steps, .exercise:
            // HealthKit combines sources such as iPhone and Watch before returning totals.
            let type = HKQuantityType(metric == .steps ? .stepCount : .appleExerciseTime)
            let unit: HKUnit = metric == .steps ? .count() : .minute()
            let query = HKStatisticsCollectionQueryDescriptor(
                predicate: .quantitySample(type: type, predicate: range), options: .cumulativeSum,
                anchorDate: start, intervalComponents: DateComponents(day: 1)
            )
            let collection = try await query.result(for: store)
            return collection.statistics().compactMap { day in
                guard day.startDate >= start, day.startDate <= end,
                      let quantity = day.sumQuantity() else { return nil }
                return Reading(metric: metric, date: day.startDate, value: quantity.doubleValue(for: unit))
            }
        case .sleep, .sleepScore:
            return []
        }
    }

    private func sleep() async throws -> (readings: [Reading], sessions: [SleepSession]) {
        // Include the night leading into the first visible day.
        let previous = calendar.date(byAdding: .day, value: -1, to: start)
        let range = HKQuery.predicateForSamples(withStart: previous, end: end, options: .strictEndDate)
        let query = HKSampleQueryDescriptor(
            predicates: [.categorySample(type: HKCategoryType(.sleepAnalysis), predicate: range)],
            sortDescriptors: []
        )
        let samples = try await query.result(for: store)
        var asleep: [DateInterval] = []
        var awake: [DateInterval] = []
        let sleepValues = HKCategoryValueSleepAnalysis.allAsleepValues
        for sample in samples {
            guard let stage = HKCategoryValueSleepAnalysis(rawValue: sample.value),
                  sample.endDate > sample.startDate else { continue }
            let span = DateInterval(start: sample.startDate, end: sample.endDate)
            if sleepValues.contains(stage) { asleep.append(span) }
            if stage == .awake { awake.append(span) }
        }
        return SleepTotals.summarize(asleep: asleep, awake: awake, since: start, calendar: calendar)
    }
}
