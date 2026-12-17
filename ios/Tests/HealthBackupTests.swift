import Foundation
import CryptoKit

@main @MainActor enum HealthBackupTests {
    static func reject<T>(_ action: () throws -> T) {
        do { _ = try action(); fatalError("Expected rejection") } catch {}
    }

    static func main() async throws {
        let base = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        defer { try? FileManager.default.removeItem(at: base) }
        let live = base.appending(path: "live", directoryHint: .isDirectory)
        let target = base.appending(path: "new", directoryHint: .isDirectory)
        let file = HealthFile(directory: live)
        try testPeriods(base.appending(path: "isolated", directoryHint: .isDirectory))
        let original = Data("test report".utf8)
        let report = LabReport(attachment: .pdf, fingerprint: original.backupDigest)
        var archive = HealthArchive()
        archive.profile.name = "Example private record"
        archive.lockEnabled = true
        archive.manual = [Reading(metric: .weight, date: .now, value: 78)]
        archive.labReports = [report]
        try file.write(archive)
        reject { try HealthBackup.capture(live) }
        try file.saveOriginal(original, for: report.id)
        let date = "2026-11-01"
        let drink = DailyEvent(id: "a", date: date, time: "17:00", amountMl: 250)
        let visit = DailyEvent(id: "a", date: date, time: "04:05", volumeMl: 150)
        var history = DailyHistory(days: [date: DailyHistory.blank])
        try history.replace(nil, with: drink)
        try history.replace(nil, with: visit)
        let journal = DailyJournal(owner: Data(SHA256.hash(data: Data("original".utf8))), history: history,
                                   queue: [.event(before: nil, after: drink)])
        try JSONEncoder().encode(journal).write(to: live.appending(path: "daily-history-v1.json"))
        var draft = DailyDraft(date: date, fields: history.fields(date))
        draft.edit("moodReason", "unfinished")
        try DailyDisk(directory: live).persist(DailyRecovery(draft: draft, pending: visit))
        let vault = BackupVault(root: live)
        let key = SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) }
        let code = RecoveryKey.encode(key)
        let decoded = try RecoveryKey.decode(code.uppercased())
        precondition(decoded == key)
        reject { try RecoveryKey.decode(code + "1") }
        let encrypted = try vault.make(key: key)
        precondition(encrypted.range(of: Data(archive.profile.name.utf8)) == nil)
        let opened = try HealthBackup.open(encrypted, key: decoded)
        let counts = try opened.rehearse(parent: base)
        precondition(counts.readings == 1 && counts.originals == 1 && counts.pending == 3)
        precondition(counts.drinks == 1 && counts.visits == 1 && counts.dailyFingerprint == history.fingerprint)
        let fresh = try opened.seal(key: key)
        precondition(encrypted != fresh)
        var damaged = encrypted
        damaged[damaged.count - 1] ^= 1
        reject { try HealthBackup.open(damaged, key: key) }
        reject { try HealthBackup.open(encrypted.dropLast(), key: key) }
        reject { try HealthBackup.open(encrypted, key: Data(repeating: 0, count: 32)) }
        try HealthFile(directory: target).write(HealthArchive())
        let first = try opened.restore(into: target)
        let repeatRestore = try opened.restore(into: target)
        precondition(first && !repeatRestore)
        let recovered = try DailyDisk(directory: target).read()
        precondition(recovered?.pending == visit && recovered?.draft?.changes == draft.changes)
        let local = DailyLocal(directory: target)
        try await local.prepare()
        let reopened = try await local.trends()
        precondition(local.checksum == counts.dailyFingerprint && reopened.events.count == 2)
        let restoredJournal = try JSONDecoder().decode(DailyJournal.self, from: Data(contentsOf: target.appending(path: "daily-history-v1.json")))
        precondition(restoredJournal.queue.isEmpty && restoredJournal.history == history)
        var changed = archive
        changed.profile.name = "Preserve this"
        try HealthFile(directory: target).write(changed)
        reject { try opened.restore(into: target) }
        let kept = try HealthFile(directory: target).load()
        precondition(kept == changed)
        var files = opened.files
        files["../escape"] = original
        reject { try HealthBackup(created: .now, files: files).restore(into: target) }
        let initial = try vault.updateAutomatic(key: key)
        precondition(initial.count == 1)
        let firstAuto = try HealthBackup.open(vault.automaticBytes(initial[0]), key: key)
        let originalCounts = try firstAuto.rehearse(parent: base)
        precondition(firstAuto.files == opened.files && originalCounts == counts)
        var synced = journal
        synced.refreshed = journal.refreshed.addingTimeInterval(10)
        try JSONEncoder().encode(synced).write(to: live.appending(path: "daily-history-v1.json"))
        let comparison = try firstAuto.comparison(to: HealthBackup.capture(live))
        precondition(comparison == "All saved records match")
        let afterSync = try vault.updateAutomatic(key: key)
        precondition(afterSync == initial)
        reject { try vault.updateAutomatic(key: Data(repeating: 0, count: 32)) }
        var versions = initial
        for i in 1...8 {
            var edited = archive
            edited.profile.name = "Updated \(i)"
            try file.write(edited)
            versions = try vault.updateAutomatic(key: key)
            precondition(versions.count == min(i + 1, 7))
        }
        reject { try vault.automaticBytes(initial[0]) }
        for (index, version) in versions.enumerated() {
            let copy = try HealthBackup.open(vault.automaticBytes(version), key: key)
            let record = try JSONDecoder().decode(HealthArchive.self, from: copy.files["private.json"]!)
            let summary = try copy.rehearse(parent: base)
            precondition(record.profile.name == "Updated \(8 - index)" && summary == counts)
        }
        let failed = versions[0]
        try damaged.write(to: vault.automatic.appending(path: failed.id + ".mhbackup"))
        reject { try vault.automaticBytes(failed) }
        let replaced = try vault.updateAutomatic(key: key)
        precondition(replaced.count == 7 && !replaced.contains(failed))
        let newest = try HealthBackup.open(vault.automaticBytes(replaced[0]), key: key)
        let latestCounts = try newest.rehearse(parent: base)
        precondition(latestCounts == counts)
        print("Automatic backup passed for unchanged sync, changed records, seven versions, repeat restore and damage recovery")

        archive.manual += archive.manual

        try file.write(archive)
        reject { try vault.make(key: key) }
        reject { try vault.updateAutomatic(key: key) }
        let stillSaved = try vault.copies()
        precondition(stillSaved == replaced)
        let keptBackup = try Data(contentsOf: vault.latest)
        precondition(keptBackup == encrypted)
        print("Encrypted backup, exact recovery, detached Daily, non-overwrite, tamper and replay tests passed")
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
