import Foundation
import HealthKit
import CryptoKit
import CoreGraphics
import CoreText

// The host test build substitutes this deterministic source for the iPhone-only reader.
@MainActor
final class HealthReader {
    var isAvailable = true
    var result = HealthSnapshot()
    var fetches = 0
    var requests = 0
    var requestError: Error?
    var delayNextFetch = false
    var pending: CheckedContinuation<HealthSnapshot, Never>?

    func requestAccess() async throws {
        requests += 1
        if let requestError { throw requestError }
        if !isAvailable { throw HKError(.errorHealthDataUnavailable) }
    }

    func fetch() async -> HealthSnapshot {
        fetches += 1
        if delayNextFetch {
            delayNextFetch = false
            return await withCheckedContinuation { pending = $0 }
        }
        return result
    }
}

@main
struct HealthModelTests {
    static func syntheticPDF(_ text: String) -> Data {
        let data = CFDataCreateMutable(nil, 0)!
        let consumer = CGDataConsumer(data: data)!
        var rect = CGRect(x: 0, y: 0, width: 612, height: 792)
        let pdf = CGContext(consumer: consumer, mediaBox: &rect, nil)!
        pdf.beginPDFPage(nil)
        pdf.textPosition = CGPoint(x: 48, y: 708)
        let font = CTFontCreateWithName("Helvetica" as CFString, 14, nil)
        let line = NSAttributedString(string: text, attributes: [.init(kCTFontAttributeName as String): font])
        CTLineDraw(CTLineCreateWithAttributedString(line), pdf)
        pdf.endPDFPage()
        pdf.closePDF()
        return data as Data
    }

    @MainActor static func connect(_ app: HealthModel) async {
        app.sheet = .access
        app.requestHealthAfterDismissal()
        await app.sheetDidDismiss()
    }

    @MainActor static func reportLifecycle() throws {
        let file = HealthFile(directory: URL.temporaryDirectory.appending(path: UUID().uuidString))
        defer { try? FileManager.default.removeItem(at: file.directory) }
        let bytes = syntheticPDF("Test lab fixture. HbA1c 5.4 %")
        let otherBytes = Data("synthetic report B".utf8)
        func fingerprint(_ data: Data) -> String {
            SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        }
        func rejected(_ action: () throws -> Void) {
            do { try action(); preconditionFailure("Expected the report operation to fail") }
            catch { precondition(!error.localizedDescription.isEmpty) }
        }
        func missing(_ id: UUID) throws {
            do { _ = try file.loadOriginal(id); preconditionFailure("Unexpected original on disk") }
            catch CocoaError.fileReadNoSuchFile {}
        }

        let row = LabRow(name: "HbA1c", value: "5.3", unit: "%", page: 1, evidence: "Transient review text")
        var report = LabReport(lab: "Test lab", rows: [row], attachment: .pdf, fingerprint: fingerprint(bytes))
        report.date = Date(timeIntervalSince1970: 1_600_000_000)
        let demo = HealthModel(file: file)
        demo.preview()
        precondition(demo.demo && !demo.labReports.isEmpty && !demo.labSeries.isEmpty)
        rejected { try demo.saveReport(report, original: bytes) }
        try missing(report.id)
        demo.reset()
        let empty = try file.load()
        precondition(empty == HealthArchive() && demo.labReports.isEmpty && demo.labSeries.isEmpty)

        // The pre-labs archive has no reports key. Retain every older field through edits.
        let profile = HealthProfile(name: "Test", usePounds: false)
        let reading = Reading(metric: .weight, date: .now, value: 75)
        let baseline = HealthArchive(profile: profile, manual: [reading], useHealth: true)
        try file.write(baseline)
        let app = HealthModel(file: file)
        try app.saveReport(report, original: bytes)
        precondition(app.labReports[0].rows[0].evidence.isEmpty)
        var edit = app.labReports[0]
        edit.rows[0].value = "5.4"
        rejected { try app.saveReport(edit, original: otherBytes) }
        try app.saveReport(edit)

        // Different date and report ID isolate the file fingerprint check.
        var duplicate = report
        duplicate.id = UUID()
        duplicate.date = Date(timeIntervalSince1970: 1_610_000_000)
        rejected { try app.saveReport(duplicate, original: bytes) }
        try missing(duplicate.id)

        // Simulate a crash between writing an original and committing its index.
        let orphan = UUID()
        try file.saveOriginal(otherBytes, for: orphan)
        var reopened = HealthModel(file: file)
        try missing(orphan)
        let original = try reopened.reportFile(report.id)
        precondition(original == bytes && reopened.labReports == [edit])
        precondition(reopened.profile == profile && reopened.readings == [reading] && reopened.useHealth)
        precondition(reopened.labSeries.first?.points.first?.row.value == "5.4")

        // A second PDF with no extracted rows or date must survive as an original
        // without producing a synthetic result or disturbing the reviewed first PDF.
        let secondPDF = syntheticPDF("Labcorp synthetic fixture for manual review")
        let pending = LabReport(lab: "Labcorp", attachment: .pdf, fingerprint: fingerprint(secondPDF))
        rejected { try reopened.saveReport(LabReport()) }
        rejected { try reopened.saveReport(pending) }
        rejected { try reopened.saveReport(pending, original: Data()) }
        try missing(pending.id)
        try reopened.saveReport(pending, original: secondPDF)
        reopened = HealthModel(file: file)
        precondition(reopened.profile == profile && reopened.readings == [reading] && reopened.useHealth)
        precondition(reopened.labReports.count == 2 && reopened.labReports.contains(edit))
        guard var recovered = reopened.labReports.first(where: { $0.id == pending.id }) else {
            preconditionFailure("Lost the pending report on relaunch")
        }
        var expected = pending
        expected.importedAt = recovered.importedAt
        precondition(recovered.importedAt != nil && recovered == expected && recovered.isOriginalOnly)
        precondition(recovered.date == nil && recovered.rows.isEmpty)
        precondition(reopened.labSeries.count == 1 && reopened.labSeries[0].points.map(\.reportID) == [edit.id])
        let priorPDF = try reopened.reportFile(edit.id)
        let retainedPDF = try reopened.reportFile(pending.id)
        precondition(priorPDF == bytes && retainedPDF == secondPDF)
        var repeated = pending
        repeated.id = UUID()
        rejected { try reopened.saveReport(repeated, original: secondPDF) }
        try missing(repeated.id)

        // Complete the existing report without attaching the file a second time.
        recovered.rows = [LabRow(name: "HbA1c", value: "5.6", unit: "%", page: 1)]
        rejected { try reopened.saveReport(recovered) } // A result requires a collection date.
        recovered.date = Date(timeIntervalSince1970: 1_620_000_000)
        try reopened.saveReport(recovered)
        rejected { try reopened.saveReport(pending) } // Never erase reviewed results by reverting to an empty draft.
        reopened = HealthModel(file: file)
        precondition(reopened.labReports.count == 2 && reopened.labReports.contains(edit))
        precondition(reopened.labReports.contains(recovered) && !reopened.labReports.contains(where: \.isOriginalOnly))
        precondition(reopened.labSeries.first?.points.map(\.reportID) == [pending.id, edit.id])
        let completedPDF = try reopened.reportFile(pending.id)
        precondition(completedPDF == secondPDF)
        try reopened.deleteReport(pending.id)
        try missing(pending.id)
        let remainingPDF = try reopened.reportFile(edit.id)
        precondition(reopened.labReports == [edit] && remainingPDF == bytes)

        var optedOut = duplicate
        optedOut.attachment = nil
        optedOut.fingerprint = fingerprint(otherBytes)
        try reopened.saveReport(optedOut)
        try missing(optedOut.id)
        rejected { _ = try reopened.reportFile(optedOut.id) }
        var saved = try file.load()
        let reviewed = saved.labReports?.first { $0.id == optedOut.id }
        precondition(reviewed?.fingerprint == optedOut.fingerprint && reviewed?.rows.first?.evidence == "")
        precondition(saved.labReports?.count == 2 && reopened.labSeries.first?.points.count == 2)

        saved.lockEnabled = true
        try file.write(saved)
        let locked = HealthModel(file: file)
        rejected { _ = try locked.reportFile(report.id) }
        rejected { try locked.saveReport(edit) }
        rejected { try locked.deleteReport(report.id) }
        locked.reset()
        let afterLock = try file.load()
        let afterLockOriginal = try file.loadOriginal(report.id)
        precondition(locked.locked && afterLock == saved && afterLockOriginal == bytes)

        saved.lockEnabled = false
        try file.write(saved)
        let unlocked = HealthModel(file: file)
        try unlocked.deleteReport(report.id)
        try missing(report.id)
        let afterDeletion = try file.load()
        precondition(afterDeletion.labReports?.map(\.id) == [optedOut.id])
        precondition(unlocked.labSeries.first?.points.count == 1)
        try unlocked.saveReport(report, original: bytes)
        unlocked.reset()
        try missing(report.id)
        let cleared = try file.load()
        precondition(cleared == HealthArchive() && unlocked.labReports.isEmpty && unlocked.labSeries.isEmpty)
    }

    @MainActor static func main() async throws {
        try reportLifecycle()
        let file = HealthFile(directory: URL.temporaryDirectory.appending(path: UUID().uuidString))
        defer { try? FileManager.default.removeItem(at: file.directory) }
        let source = HealthReader()
        let app = HealthModel(file: file, reader: source)
        await app.refresh()
        precondition(app.canPreview && source.fetches == 0)
        app.preview()
        precondition(app.demo && !app.readings.isEmpty)
        try app.save(Reading(metric: .weight, date: .now, value: 78))
        await connect(app)
        let unchanged = try file.load()
        precondition(unchanged == HealthArchive() && source.fetches == 0 && source.requests == 0)
        app.reset()
        precondition(!app.demo && app.readings.isEmpty && app.profile == HealthProfile())

        // Neither closing without Continue nor an unrelated dismissal may authorize.
        app.sheet = .access
        app.sheet = nil
        await app.sheetDidDismiss()
        precondition(source.requests == 0)
        app.sheet = .access
        app.requestHealthAfterDismissal()
        precondition(app.busy && app.sheet == nil && !app.canPreview && source.requests == 0)
        app.preview()
        app.requestHealthAfterDismissal()
        source.requestError = HKError(.errorUserCanceled)
        await app.sheetDidDismiss()
        await app.sheetDidDismiss()
        precondition(source.requests == 1 && !app.useHealth && !app.busy && !app.demo)
        precondition(app.errorMessage?.contains("canceled") == true)
        source.requestError = NSError(domain: "test.health", code: 42,
                                      userInfo: [NSLocalizedDescriptionKey: "private note"])
        await connect(app)
        precondition(app.errorMessage?.contains("test.health 42") == true)
        precondition(app.errorMessage?.contains("private note") == false)
        source.requestError = nil
        app.sheet = .access
        app.requestHealthAfterDismissal()
        app.reset()
        await app.sheetDidDismiss()
        precondition(source.requests == 2 && !app.useHealth && !app.busy)

        // Fail only the local write after authorization, without touching user storage.
        let blocked = file.directory.appending(path: "blocked")
        let cannotWrite = HealthModel(file: HealthFile(directory: blocked), reader: source)
        try Data().write(to: blocked)
        await connect(cannotWrite)
        precondition(!cannotWrite.useHealth && !cannotWrite.busy && source.fetches == 0)
        precondition(cannotWrite.errorMessage?.contains("Storage") == true)

        let profile = HealthProfile(name: "Robin", usePounds: false)
        precondition(app.updateProfile(profile))
        let local = Reading(metric: .bloodPressure, date: .now, value: 119, secondary: 76)
        try app.save(local)
        source.isAvailable = false
        await connect(app)
        precondition(!app.busy && !app.useHealth && app.errorMessage?.contains("unavailable") == true)
        source.isAvailable = true
        let weight = Reading(metric: .weight, date: .now, value: 70)
        source.result = HealthSnapshot(readings: [weight], biologicalSex: "Female", heightCM: 166)
        await connect(app)
        precondition(app.profile == profile && app.snapshot.heightCM == 166 && app.errorMessage == nil)
        precondition(app.useHealth && app.isManual(local) && !app.isManual(weight))
        precondition(app.readings.count == 2 && app.readings(for: .weight) == [weight])
        let relaunch = HealthModel(file: file, reader: source)
        precondition(relaunch.profile == profile && relaunch.useHealth && relaunch.readings == [local])
        await relaunch.refresh()
        precondition(relaunch.readings.count == 2)
        source.result = HealthSnapshot(failed: [.sleep])
        await relaunch.refresh()
        precondition(relaunch.readings == [local] && relaunch.snapshot.failed == [.sleep])

        source.delayNextFetch = true
        let task = Task { await relaunch.refresh() }
        while source.pending == nil { await Task.yield() }
        relaunch.disconnect()
        source.pending?.resume(returning: HealthSnapshot(readings: [weight]))
        await task.value
        precondition(!relaunch.useHealth && !relaunch.busy && relaunch.readings == [local])
        try relaunch.delete(local)
        let reloaded = try file.load()
        precondition(reloaded.manual.isEmpty && !reloaded.useHealth)
        relaunch.reset()
        let erased = try file.load()
        precondition(erased == HealthArchive())

        try file.write(HealthArchive(profile: profile, manual: [local], useHealth: true, lockEnabled: true))
        let locked = HealthModel(file: file, reader: source)
        let count = source.fetches
        await locked.refresh()
        precondition(locked.locked && source.fetches == count && !locked.updateProfile(HealthProfile()))
        print("Health model tests passed for preview, profile, local data, permission errors, refresh, disconnect, lock and erase")
    }
}
