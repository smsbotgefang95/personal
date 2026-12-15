import Foundation

private final class TestKeys: TrackerCredentials {
    var value: String?
    func read() throws -> String? { value }
    func write(_ key: String) throws { value = key }
    func remove() throws { value = nil }
}

private actor TestTransport: TrackerTransporting {
    let api: TrackerTransport
    private var pause = false
    private var lost = false
    private var pending: CheckedContinuation<Void, Never>?
    var waiting: Bool { pending != nil }

    init(_ api: TrackerTransport) { self.api = api }
    func dropNextReply() { lost = true }
    func pauseNextRead() { pause = true }
    func resume() { pending?.resume(); pending = nil }

    func send(key: String, etag: String?, command: TrackerCommand?) async throws -> TrackerReply {
        let result = try await api.send(key: key, etag: etag, command: command)
        if command == nil && pause {
            pause = false
            await withCheckedContinuation { pending = $0 }
        } else if command != nil && lost {
            lost = false
            throw TrackerError.unavailable
        }
        return result
    }
}

@main
struct TimeTrackerTests {
    @MainActor static func finish(_ store: TrackerStore) async throws {
        for _ in 0..<500 {
            if !store.isSaving { return }
            try await Task.sleep(for: .milliseconds(10))
        }
        fatalError("Timer save did not finish")
    }

    @MainActor static func main() async throws {
        let port = UInt16(CommandLine.arguments[1])!
        let api = TrackerTransport(endpoint: URL(string: "http://127.0.0.1:\(port)/api/time-entries/tracker")!)
        let transport = TestTransport(api)
        let keys = TestKeys()
        let name = "TestTracker." + UUID().uuidString
        let preferences = UserDefaults(suiteName: name)!
        defer { preferences.removePersistentDomain(forName: name) }
        let phone = TrackerStore(transport: transport, credentials: keys, defaults: preferences)
        var widget: TrackerSurface?
        phone.onDisplayChange = { widget = $0 }
        phone.preview()
        let sample = phone.favorites[0]
        let demo = widget!
        precondition(demo.isDemo && demo.start == nil && demo.shortcuts.count == 4)
        precondition(demo.shortcuts.filter(\.isFavorite).count == 3)
        await phone.performControl(revision: demo.revision, taskID: demo.shortcuts[0].id)
        precondition(phone.active?.key == sample.id && phone.isDemo)
        precondition(widget?.start == phone.active?.start && widget?.active == demo.shortcuts[0])
        precondition(!widget!.shortcuts.contains(demo.shortcuts[0]))
        await phone.performControl(revision: demo.revision, taskID: nil) // Old button.
        precondition(phone.active?.key == sample.id)
        let next = widget!.shortcuts[0]
        await phone.performControl(revision: widget!.revision, taskID: next.id)
        precondition(widget?.active == next && widget!.shortcuts.first == demo.shortcuts[0])
        phone.toggleFavorite(sample)
        precondition(!widget!.shortcuts.contains { $0.id == demo.shortcuts[0].id && $0.isFavorite })
        await phone.performControl(revision: widget!.revision, taskID: nil)
        precondition(widget?.active == nil && widget?.start == nil)
        try phone.disconnect()
        precondition(phone.tasks.isEmpty && !phone.connected && keys.value == nil && widget == nil)

        await phone.connect("wrong-key")
        precondition(!phone.connected && keys.value == nil && phone.message != nil)
        await phone.connect(" test-key ")
        precondition(phone.connected && phone.canTrack && phone.message == nil && keys.value == "test-key")
        precondition(phone.favorites.isEmpty && phone.search("read").count == 2)
        let first = phone.search("business READ")[0]
        let second = phone.search("read personal")[0]
        precondition(first.id != second.id)
        phone.toggleFavorite(first)
        let idle = widget!
        precondition(idle.shortcuts.count == 1 && idle.shortcuts[0].isFavorite)
        let serialized = try JSONEncoder().encode(idle)
        let decoded = try JSONDecoder().decode(TrackerSurface.self, from: serialized)
        precondition(decoded == idle && !decoded.needsUpdate(from: idle))
        precondition(!String(decoding: serialized, as: UTF8.self).contains("test-key"))
        await phone.performControl(revision: idle.revision, taskID: "unknown")
        precondition(phone.active == nil && widget == idle)
        let other = TrackerStore(transport: api, credentials: keys, defaults: preferences)
        await other.refresh()
        precondition(other.favorites == [first])
        await phone.refresh() // Conditional GET.
        precondition(phone.canTrack && phone.tasks.count == 2)
        phone.start(first)
        phone.start(second) // During a save, ignore repeated taps.
        try await finish(phone)
        precondition(phone.active?.key == first.id && phone.message == nil)
        let initialStart = phone.active!.start
        let running = widget!
        precondition(running.active == idle.shortcuts.first && running.start == initialStart)
        precondition(running.needsUpdate(from: idle) && running.shortcuts.isEmpty)
        other.start(second) // Old revision. Never close the just-started interval.
        try await finish(other)
        precondition(other.message != nil && other.active?.start == initialStart && other.active?.key == first.id)

        // A read issued before our tap must not change the timer after a newer switch.
        await transport.pauseNextRead()
        let read = Task { await phone.refresh() }
        for _ in 0..<500 {
            if await transport.waiting { break }
            try await Task.sleep(for: .milliseconds(10))
        }
        let paused = await transport.waiting
        precondition(paused)
        phone.toggleFavorite(second)
        let target = widget!.shortcuts.first!
        precondition(target.id != running.active?.id && target.listName == "Personal")
        await phone.performControl(revision: running.revision, taskID: target.id)
        precondition(!phone.isSaving && widget?.active == target)
        await transport.resume()
        await read.value
        precondition(phone.active?.key == second.id && phone.recents == [first])
        // The widget still shows the original interval on a different device.
        // A stale Stop must reconcile with HTTP 409, never stop the new one.
        await other.performControl(revision: running.revision, taskID: nil)
        precondition(other.active?.key == second.id && other.message != nil)
        await other.refresh()
        precondition(other.message == nil)

        await transport.dropNextReply()
        phone.stop()
        try await finish(phone)
        precondition(!phone.canTrack && phone.message != nil)
        precondition(widget?.notice != nil)
        await phone.refresh()
        precondition(phone.active == nil && phone.canTrack && phone.recents == [second, first])
        precondition(widget?.notice == nil && widget?.shortcuts.count == 2)

        // The app process can be gone when a Home Screen button is tapped.
        let cold = TrackerStore(transport: transport, credentials: keys, defaults: preferences)
        precondition(cold.display == nil)
        await cold.performControl(revision: widget!.revision, taskID: idle.shortcuts[0].id)
        precondition(cold.active?.key == first.id && cold.display?.active == idle.shortcuts[0])
        let fresh = cold.display!
        await transport.dropNextReply()
        await cold.performControl(revision: fresh.revision, taskID: nil)
        precondition(cold.active == nil && cold.canTrack && cold.display?.notice == nil)
        await cold.performControl(revision: fresh.revision, taskID: target.id)
        precondition(cold.active == nil)
        try phone.disconnect()
        precondition(keys.value == nil && !phone.connected && phone.favorites.isEmpty && widget == nil)
        print("Time Tracker passed demo, credentials, shortcuts, cold start, stale controls and recovery")
    }
}
