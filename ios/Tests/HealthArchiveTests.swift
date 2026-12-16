import Foundation

@main
struct HealthArchiveTests {
    static func main() throws {
        let now = Date(timeIntervalSince1970: 1_736_000_000)
        let calendar = Calendar(identifier: .gregorian)
        let today = calendar.startOfDay(for: now)
        let prior = calendar.date(byAdding: .day, value: -1, to: now)!
        var data = HealthArchive()
        let folder = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let storage = HealthFile(directory: folder)
        let initial = try storage.load()
        precondition(initial == data)
        data.profile.name = "Example"
        data.lockEnabled = true
        let nap = Reading(metric: .sleep, date: today, value: 420)
        try data.save(nap, now: now)
        let bp = Reading(metric: .bloodPressure, date: prior, value: 118, secondary: 77)
        try data.save(bp, now: now)
        try data.save(Reading(id: bp.id, metric: .bloodPressure, date: prior, value: 117, secondary: 74), now: now)
        precondition(data.manual.count == 2 && data.manual.last?.secondary == 74)
        let bad: [Reading] = [
            Reading(metric: .bloodPressure, date: now, value: 80, secondary: 110),
            Reading(metric: .bloodPressure, date: now, value: 120),
            Reading(metric: .bloodPressure, date: now, value: 120, secondary: 77.5),
            Reading(metric: .weight, date: now, value: .nan),
            Reading(metric: .weight, date: now, value: -1),
            Reading(metric: .sleep, date: now, value: 456),
            Reading(metric: .sleep, date: prior, value: 1441),
            Reading(metric: .sleepScore, date: now, value: 101),
            Reading(metric: .steps, date: now, value: 123),
            Reading(metric: .weight, date: now.addingTimeInterval(1), value: 78)
        ]
        for reading in bad {
            do { try data.save(reading, now: now); fatalError("Invalid entry accepted") }
            catch is HealthArchive.EntryError {}
        }
        let imported = HealthSnapshot(readings: [
            Reading(metric: .sleep, date: now, value: 385),
            Reading(metric: .sleep, date: prior, value: 460),
            Reading(metric: .steps, date: now, value: 200)
        ])
        let merged = data.combined(with: imported)
        precondition(merged.filter { $0.metric == .sleep }.map(\.value) == [420, 460])
        precondition(merged.count == 4)
        try storage.write(data)
        var restored = try storage.load()
        precondition(restored == data && restored.manual.count == 2)
        restored.manual.removeAll { $0.id == nap.id }
        precondition(restored.combined(with: imported).contains { $0.value == 385 })
        try storage.write(restored)
        let secondRead = try storage.load()
        precondition(secondRead == restored)
        try Data("broken".utf8).write(to: folder.appending(path: "private.json"))
        do { _ = try storage.load(); fatalError("A corrupt archive must not be silently reset") }
        catch is DecodingError {}
        print("Manual readings, merge policy and private storage tests passed")
    }
}
