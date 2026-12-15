import Foundation
import Observation

@MainActor @Observable
final class TrackerStore {
    private(set) var active: RunningTimer?
    private(set) var tasks: [TrackerTask] = []
    private(set) var recents: [TrackerTask] = []
    private(set) var isDemo = false
    private(set) var isSaving = false
    private(set) var isRefreshing = false
    private(set) var message: String?
    private(set) var lastSync: Date?
    private var favoriteIDs: [String] = []
    private var revision: String?
    private var etag: String?
    private var key: String?
    private var generation = 0
    private let transport: any TrackerTransporting
    private let credentials: any TrackerCredentials
    private let defaults: UserDefaults
    private static let favoritesKey = "tracker.favoriteIDs.v1"

    var connected: Bool { key != nil || isDemo }
    var canTrack: Bool { connected && revision != nil && !isSaving }
    var favorites: [TrackerTask] {
        favoriteIDs.compactMap { id in tasks.first { $0.id == id } }
    }

    init(transport: any TrackerTransporting = TrackerTransport(),
         credentials: any TrackerCredentials = TrackerKeychain(), defaults: UserDefaults = .standard) {
        self.transport = transport
        self.credentials = credentials
        self.defaults = defaults
        do {
            key = try credentials.read()
            favoriteIDs = defaults.stringArray(forKey: Self.favoritesKey) ?? []
        } catch {
            message = error.localizedDescription
        }
    }

    func isFavorite(_ task: TrackerTask) -> Bool {
        favoriteIDs.contains(task.id)
    }

    func toggleFavorite(_ task: TrackerTask) {
        if isFavorite(task) { favoriteIDs.removeAll { $0 == task.id } }
        else { favoriteIDs.append(task.id) }
        if !isDemo { defaults.set(favoriteIDs, forKey: Self.favoritesKey) }
    }

    func search(_ query: String) -> [TrackerTask] {
        let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
        guard !words.isEmpty else { return tasks }
        return tasks.filter { task in
            words.allSatisfy { word in
                task.taskName.localizedStandardContains(word) || task.listName.localizedStandardContains(word)
            }
        }
    }

    func preview() {
        guard !connected, !isRefreshing else { return }
        isDemo = true
        let demo = TrackerSnapshot.demo
        favoriteIDs = demo.tasks.prefix(3).map(\.id)
        accept(demo, etag: nil)
    }

    func connect(_ text: String) async {
        guard !connected, !isRefreshing else { return }
        let candidate = text.trimmingCharacters(in: .whitespacesAndNewlines)
        isRefreshing = true
        defer { isRefreshing = false }
        do {
            guard case let .snapshot(snapshot, tag) = try await transport.send(key: candidate, etag: nil, command: nil)
            else { throw TrackerError.invalidResponse }
            try credentials.write(candidate)
            key = candidate
            favoriteIDs = defaults.stringArray(forKey: Self.favoritesKey) ?? []
            accept(snapshot, etag: tag)
        } catch {
            message = error.localizedDescription
        }
    }

    func disconnect() throws {
        guard !isSaving else { return }
        if !isDemo {
            try credentials.remove()
            defaults.removeObject(forKey: Self.favoritesKey)
        }
        generation += 1
        isRefreshing = false
        key = nil
        isDemo = false
        tasks = []
        recents = []
        active = nil
        favoriteIDs = []
        lastSync = nil
        revision = nil
        etag = nil
        message = nil
    }

    func refresh() async {
        guard let key, !isRefreshing, !isSaving else { return }
        let version = generation
        isRefreshing = true
        defer { if version == generation { isRefreshing = false } }
        do {
            let result = try await transport.send(key: key, etag: etag, command: nil)
            guard version == generation else { return }
            switch result {
            case .unchanged:
                lastSync = Date()
                message = nil
            case let .snapshot(snapshot, tag):
                accept(snapshot, etag: tag)
            }
        } catch is CancellationError {
            return
        } catch {
            guard version == generation else { return }
            fail(error)
        }
    }

    func start(_ task: TrackerTask) {
        guard active?.key != task.id, tasks.contains(task) else { return }
        change(to: task)
    }

    func stop() {
        guard active != nil else { return }
        change(to: nil)
    }

    private func change(to task: TrackerTask?) {
        guard canTrack, let revision else { return }
        if isDemo {
            if let previous = active?.task {
                recents.removeAll { $0.id == previous.id }
                recents.insert(previous, at: 0)
            }
            recents.removeAll { $0.id == task?.id }
            active = task.map { RunningTimer(task: $0, start: Date()) }
            return
        }
        guard let key else { return }
        // Allow a tap during a background refresh. Its older GET must never undo the POST.
        generation += 1
        isRefreshing = false
        isSaving = true
        message = nil
        let command = TrackerCommand(switchTo: task, revision: revision)
        Task {
            defer { isSaving = false }
            do {
                guard case let .snapshot(snapshot, tag) = try await transport.send(key: key, etag: nil, command: command)
                else { throw TrackerError.invalidResponse }
                accept(snapshot, etag: tag)
            } catch {
                // A timeout can happen after commit. Re-read before accepting another tap.
                fail(error)
                if (error as? TrackerError) != .invalidKey {
                    message = "Change unconfirmed. Refresh to check which timer is running."
                }
            }
        }
    }

    private func fail(_ error: Error) {
        revision = nil
        etag = nil
        message = error.localizedDescription
    }

    private func accept(_ snapshot: TrackerSnapshot, etag: String?) {
        revision = snapshot.revision
        self.etag = etag
        active = snapshot.activeEntry
        tasks = snapshot.tasks.sorted {
            let order = $0.sortName.localizedStandardCompare($1.sortName)
            return order == .orderedSame ? $0.id < $1.id : order == .orderedAscending
        }
        recents = snapshot.recentTasks
        lastSync = isDemo ? nil : Date()
        message = snapshot.ok ? nil : (snapshot.message ?? "Timer changed elsewhere. Check the current activity.")
    }
}
