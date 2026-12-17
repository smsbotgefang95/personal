import Foundation
import HealthKit
import LocalAuthentication
import Observation

enum HealthSheet: Identifiable {
    case profile
    case access
    case entry(Metric, Reading?)

    var id: String {
        switch self {
        case .profile: "profile"
        case .access: "access"
        case .entry(let metric, let reading): metric.id + (reading?.id.uuidString ?? "new")
        }
    }
}

@MainActor @Observable
final class HealthModel {
    private let reader: HealthReader
    private let file: HealthFile
    var backupDirectory: URL { file.directory }
    let daily: DailyStore
    private var archive = HealthArchive()
    private var generation = 0
    private var pendingHealthRequest = false
    private var manualIDs = Set<UUID>()
    private(set) var snapshot = HealthSnapshot()
    private var localReadings: [Reading] = []
    var readings: [Reading] {
        guard !demo, !locked, !daily.scores.isEmpty else { return localReadings }
        let localScores = Set(localReadings.filter { $0.metric == .sleepScore }.map { DailyDate.day($0.date) })
        let shared = daily.scores.filter { !localScores.contains($0.key) }.map(\.value)
        return (localReadings + shared).sorted { $0.date > $1.date }
    }
    private(set) var lastRefresh: Date?
    private(set) var busy = false
    private(set) var demo = false
    private(set) var loadFailed = false
    private(set) var locked = false
    private(set) var authenticating = false
    var sheet: HealthSheet?
    var errorMessage: String?

    var profile: HealthProfile { archive.profile }
    var labReports: [LabReport] { archive.labReports ?? [] }
    private(set) var labSeries: [LabSeries] = []
    private(set) var labContexts: [UUID: LabContext] = [:]
    var useHealth: Bool { archive.useHealth }
    var lockEnabled: Bool { archive.lockEnabled }
    var available: Bool { reader.isAvailable }
    var canPreview: Bool { !demo && !busy && !daily.connected && !daily.busy && !loadFailed && archive == HealthArchive() }

    init(file: HealthFile = HealthFile(), reader: HealthReader? = nil) {
        self.reader = reader ?? HealthReader()
        var storage = file
        #if DEBUG && targetEnvironment(simulator)
        if let id = ProcessInfo.processInfo.environment["MYHEALTH_TEST_ID"], let uuid = UUID(uuidString: id) {
            storage.directory = URL.temporaryDirectory.appending(path: uuid.uuidString)
        }
        #endif
        self.file = storage
        self.daily = DailyStore(storage: DailyDisk(directory: storage.directory))
        load()
        #if DEBUG && targetEnvironment(simulator)
        if CommandLine.arguments.contains("--demo") && canPreview { preview() }
        #endif
    }

    private(set) var periods: PeriodHistory?

    func reloadPeriods() { periods = try? file.readPeriods() }

    func savePeriods(_ next: PeriodHistory, replacing original: PeriodHistory) throws {
        guard !demo, !loadFailed, !locked, periods == original else { throw PeriodHistory.Issue.stale }
        try file.writePeriods(next, replacing: original)
        periods = next
    }

    func load() {
        reloadPeriods()
        do {
            archive = try file.load()
            loadFailed = false
            locked = archive.lockEnabled
            rebuild()
            pruneReportFiles()
        } catch {
            loadFailed = true
        }
    }

    private func rebuild() {
        manualIDs = Set(archive.manual.map(\.id))
        localReadings = archive.combined(with: snapshot)
        labSeries = LabSeries.grouped(labReports)
        labContexts = LabContext.index(labReports, columns: archive.reviewedLabColumns ?? [])
    }

    func readings(for metric: Metric) -> [Reading] {
        readings.filter { $0.metric == metric }
    }

    func isManual(_ reading: Reading) -> Bool {
        manualIDs.contains(reading.id)
    }

    private func commit(_ next: HealthArchive) throws {
        guard !loadFailed, !locked else { throw CocoaError(.fileWriteNoPermission) }
        var next = next
        if let records = next.reviewedLabColumns {
            let valid = records.filter { $0.matches(next.labReports ?? []) }
            next.reviewedLabColumns = valid.isEmpty ? nil : valid
        }
        if !demo { try file.write(next) }
        archive = next
        rebuild()
    }

    func updateProfile(_ profile: HealthProfile) -> Bool {
        var next = archive
        next.profile = profile
        do { try commit(next); return true }
        catch { return false }
    }

    func save(_ reading: Reading) throws {
        var next = archive
        try next.save(reading)
        try commit(next)
    }

    func delete(_ reading: Reading) throws {
        guard isManual(reading) else { throw HealthArchive.EntryError.unavailable }
        var next = archive
        next.manual.removeAll { $0.id == reading.id }
        try commit(next)
    }

    private func pruneReportFiles() {
        guard !demo, !loadFailed else { return }
        do { try file.pruneOriginals(keeping: labReports) }
        catch { errorMessage = "Some unused lab files couldn’t be removed. Unlock your iPhone and reopen My Health to retry." }
    }

    func saveReport(_ draft: LabReport, original: Data? = nil) throws {
        guard !locked, !loadFailed else { throw LabIssue("Unlock My Health to save this report.") }
        var report = try draft.checked(against: labReports)
        // Original text belongs only in the temporary review or an explicitly kept file.
        for index in report.rows.indices { report.rows[index].evidence = "" }
        var reports = labReports
        if let index = reports.firstIndex(where: { $0.id == report.id }) {
            guard original == nil, report.attachment == reports[index].attachment,
                  report.fingerprint == reports[index].fingerprint else {
                throw LabIssue("The original report changed. Reopen it and try again.")
            }
            report.importedAt = reports[index].importedAt
            reports[index] = report
        } else {
            guard (original != nil) == (report.attachment != nil) else { throw LabIssue("Select the report again.") }
            if report.isOriginalOnly { report.importedAt = .now }
            if let original {
                guard !demo, !original.isEmpty, original.count <= 20 * 1024 * 1024 else {
                    throw LabIssue("Choose a file up to 20 MB outside sample mode.")
                }
                try file.saveOriginal(original, for: report.id)
            }
            reports.append(report)
        }
        var next = archive
        next.labReports = reports.sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }
        do { try commit(next) }
        catch {
            if original != nil { pruneReportFiles() }
            throw error
        }
    }

    func applyRescan(_ batch: LabRescanBatch, selected: Set<UUID>) throws {
        guard !demo, !locked, !loadFailed else { throw LabIssue("Unlock My Health to update reports.") }
        var next = archive
        next.labReports = try batch.applying(selected, to: labReports)
        try commit(next)
    }

    func reportFile(_ id: UUID) throws -> Data {
        guard !locked, !demo, !loadFailed, labReports.contains(where: { $0.id == id && $0.attachment != nil })
        else { throw LabIssue("The original report isn’t available.") }
        return try file.loadOriginal(id)
    }

    func deleteReport(_ id: UUID) throws {
        var next = archive
        let retained = labReports.filter { $0.id != id }
        next.labReports = retained.isEmpty ? nil : retained
        try commit(next)
        pruneReportFiles()
    }

    func preview() {
        guard canPreview else { return }
        demo = true
        (archive, snapshot) = SampleData.make()
        rebuild()
    }

    private func clearSnapshot() {
        generation += 1
        pendingHealthRequest = false
        busy = false
        snapshot = HealthSnapshot()
        lastRefresh = nil
        rebuild()
    }

    func reset() {
        if demo {
            daily.suspend()
            demo = false
            clearSnapshot()
            load()
            return
        }
        do {
            guard !locked, !loadFailed else { return }
            try daily.erase()
            let periodURL = file.periodURL
            if FileManager.default.fileExists(atPath: periodURL.path) { try FileManager.default.removeItem(at: periodURL) }
            periods = PeriodHistory()
            try commit(HealthArchive())
            let scans = file.directory.appending(path: "scan-index-v1.plist")
            if FileManager.default.fileExists(atPath: scans.path) {
                try FileManager.default.removeItem(at: scans)
            }
            clearSnapshot()
            pruneReportFiles()
        } catch { errorMessage = "Couldn’t clear local data. Please try again." }
    }

    func disconnect() {
        var next = archive
        next.useHealth = false
        do {
            try commit(next)
            clearSnapshot()
        } catch { errorMessage = "Couldn’t save that change. Please try again." }
    }

    func requestHealthAfterDismissal() {
        guard case .access = sheet, !busy, !demo, !locked, !loadFailed else { return }
        errorMessage = nil
        busy = true
        pendingHealthRequest = true
        sheet = nil
    }

    func sheetDidDismiss() async {
        guard pendingHealthRequest else { return }
        pendingHealthRequest = false
        let current = generation
        do {
            try await reader.requestAccess()
        } catch {
            guard generation == current else { return }
            busy = false
            errorMessage = Self.accessMessage(for: error)
            return
        }
        guard generation == current else { return }
        busy = false
        if !useHealth {
            var next = archive
            next.useHealth = true
            do { try commit(next) }
            catch {
                let reason = (error as NSError).code == CocoaError.fileWriteOutOfSpace.rawValue
                    ? "Free up space on your iPhone and try again."
                    : "Unlock your iPhone and try again."
                errorMessage = "Apple Health responded, but My Health couldn’t save the connection on this iPhone. \(reason) (Storage \((error as NSError).code))"
                return
            }
        }
        await refresh()
    }

    private static func accessMessage(for error: Error) -> String {
        // Keep health information, file paths and raw error payloads out of diagnostics.
        switch error {
        case HKError.errorUserCanceled, is CancellationError:
            return "Apple Health setup was canceled. Tap Connect Apple Health when you’re ready to try again."
        case HKError.errorDatabaseInaccessible:
            return "Apple Health is locked. Unlock your iPhone and try again."
        case HKError.errorHealthDataRestricted:
            return "Health access is restricted on this iPhone. Check Screen Time or device management restrictions."
        case HKError.errorHealthDataUnavailable:
            return "Apple Health is unavailable on this device. You can still log readings by hand."
        case HKError.errorAuthorizationDenied:
            return "Apple Health didn’t allow this request. In Health, tap your profile picture, then Apps and My Health to review access."
        default:
            let ns = error as NSError
            return "Apple Health couldn’t complete the permission request. Keep My Health open and try again. (\(ns.domain) \(ns.code))"
        }
    }

    func refresh() async {
        guard useHealth, !locked, !loadFailed, !busy, !demo else { return }
        busy = true
        let current = generation
        let result = await reader.fetch()
        // A late result must never repopulate data after locking, disconnecting or resetting.
        guard current == generation else { return }
        snapshot = result
        lastRefresh = .now
        busy = false
        rebuild()
    }

    func background() {
        guard lockEnabled else { return }
        locked = true
        daily.suspend()
        sheet = nil
        clearSnapshot()
    }

    private func authenticate(reason: String) async -> Bool {
        guard !authenticating else { return false }
        authenticating = true
        defer { authenticating = false }
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else {
            errorMessage = "Set up a device passcode in iPhone Settings to use app lock."
            return false
        }
        return (try? await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)) == true
    }

    func unlock() async {
        let current = generation
        if await authenticate(reason: "Unlock My Health"), generation == current {
            locked = false
            await refresh()
        }
    }

    func changeLock(to enabled: Bool) async {
        guard !demo, await authenticate(reason: enabled ? "Turn on app lock" : "Turn off app lock") else { return }
        var next = archive
        next.lockEnabled = enabled
        do { try commit(next) }
        catch { errorMessage = "Couldn’t save the app lock setting. Try again." }
    }
}
