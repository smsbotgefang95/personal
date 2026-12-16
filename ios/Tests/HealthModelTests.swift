import Foundation
import HealthKit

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
    @MainActor static func connect(_ app: HealthModel) async {
        app.sheet = .access
        app.requestHealthAfterDismissal()
        await app.sheetDidDismiss()
    }

    @MainActor static func main() async throws {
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
