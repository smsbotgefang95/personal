import Foundation
import CryptoKit

@main @MainActor enum PeriodHistoryTests {
    static func reject<T>(_ action: () throws -> T) {
        do { _ = try action(); fatalError("Expected rejection") } catch {}
    }

    static func main() async throws {
        let base = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        defer { try? FileManager.default.removeItem(at: base) }
        try testPeriods(base)
    }

    static func testPeriods(_ base: URL) throws {
        let file = HealthFile(directory: base.appending(path: "period-test"))
        try file.write(HealthArchive())
        let legacy = [["2024-02-27", "2024-02-29"]]
        try JSONEncoder().encode(legacy).write(to: file.periodURL)
        let history = try file.readPeriods()
        precondition(history.entries == legacy && !history.ongoing)
        func day(_ d: Int) -> Date { PeriodHistory.date(String(format: "2024-03-%02d", d))! }
        let active = try history.updating(nil, start: day(9), end: day(9), active: true)
        try file.writePeriods(active, replacing: history)
        reject { try file.writePeriods(history, replacing: history) }
        reject { try active.updating(nil, start: day(10), end: day(11), active: true) }
        reject { try active.updating(1, start: day(9), end: day(8), active: false) }
        reject { try active.updating(1, start: day(9), end: day(12), active: false, today: day(11)) }
        let vault = BackupVault(root: file.directory)
        let key = SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) }
        let first = try vault.updateAutomatic(key: key)
        let copy = try HealthBackup.open(vault.automaticBytes(first[0]), key: key)
        let restored = HealthFile(directory: base.appending(path: "period-restore"))
        _ = try copy.restore(into: restored.directory)
        let readback = try restored.readPeriods()
        precondition(readback == active)
        let ended = try active.updating(1, start: day(9), end: day(12), active: false)
        precondition(!ended.ongoing && ended.entries[1].count == 4)
        reject { try ended.updating(nil, start: day(8), end: day(9), active: false) }
        let edited = try ended.updating(0, start: PeriodHistory.date("2024-02-27")!, end: day(1), active: false)
        precondition(edited.entries[0] == legacy[0] + ["2024-03-01"])
        precondition(active.removing(1) == history && ended.removing(1) == history)
        try file.writePeriods(ended, replacing: active)
        let second = try vault.updateAutomatic(key: key)
        precondition(second.count == 2)
        try file.writePeriods(history, replacing: ended)
        let third = try vault.updateAutomatic(key: key)
        precondition(third.count == 3)
        print("Period import, start, end, edit, deletion, validation and encrypted recovery passed")
    }
}
