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
        phone.preview()
        let sample = phone.favorites[0]
        phone.start(sample)
        precondition(phone.active?.key == sample.id && phone.isDemo)
        phone.toggleFavorite(sample)
        phone.stop()
        try phone.disconnect()
        precondition(phone.tasks.isEmpty && !phone.connected && keys.value == nil)

        await phone.connect("wrong-key")
        precondition(!phone.connected && keys.value == nil && phone.message != nil)
        await phone.connect(" test-key ")
        precondition(phone.connected && phone.canTrack && phone.message == nil && keys.value == "test-key")
        precondition(phone.favorites.isEmpty && phone.search("read").count == 2)
        let first = phone.search("business READ")[0]
        let second = phone.search("read personal")[0]
        precondition(first.id != second.id)
        phone.toggleFavorite(first)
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
        phone.start(second)
        try await finish(phone)
        await transport.resume()
        await read.value
        precondition(phone.active?.key == second.id && phone.recents == [first])
        await other.refresh()
        precondition(other.active?.key == second.id && other.message == nil)

        await transport.dropNextReply()
        phone.stop()
        try await finish(phone)
        precondition(!phone.canTrack && phone.message != nil)
        await phone.refresh()
        precondition(phone.active == nil && phone.canTrack && phone.recents == [second, first])
        try phone.disconnect()
        precondition(keys.value == nil && !phone.connected && phone.favorites.isEmpty)
        print("Time Tracker passed demo, key handling, search, favorites, timer changes and recovery")
    }
}
