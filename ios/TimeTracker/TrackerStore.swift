import Foundation
import Observation
import CryptoKit

private extension TrackerTask {
    // A fixed-size ID keeps long activity names and private server IDs out of intent parameters.
    var controlID: String { Data(SHA256.hash(data: Data(id.utf8))).base64EncodedString() }

    func shortcut(favorite: Bool) -> TrackerShortcut {
        func label(_ value: String) -> String {
            guard value.utf8.count > 128 else { return value }
            return String(decoding: value.utf8.prefix(125), as: UTF8.self) + "…"
        }
        return TrackerShortcut(id: controlID, taskName: label(taskName), listName: label(listName), isFavorite: favorite)
    }
}

// Presentation only. Keep original interval IDs and running timer commands intact.
struct ActivityChoices {
    struct Key: Hashable {
        let list, name: String
        init(_ task: TrackerTask) {
            list = task.listId
            let text = task.sortName.isEmpty ? task.taskName : task.sortName
            name = text.split(whereSeparator: \.isWhitespace).joined(separator: " ").lowercased()
        }
    }

    let rows: [TrackerTask]
    let recent: [TrackerTask]
    let favorites: [String]

    init(_ source: [TrackerTask], active: String? = nil, recent: [TrackerTask] = [], favorites: [String] = []) {
        // Keep a running alias selectable as the current row. Otherwise prefer
        // the catalog ID and break ties independently of server ordering.
        func priority(_ task: TrackerTask) -> (Int, String) {
            (task.id == active ? 0 : task.taskId.hasPrefix("native-task:") ? 2 : 1, task.id)
        }
        var best = [Key: TrackerTask]()
        var keys = [String: Key]()
        for task in source {
            let key = Key(task)
            keys[task.id] = key
            if let prior = best[key], priority(prior) <= priority(task) { continue }
            best[key] = task
        }
        rows = source.filter { best[Key($0)]?.id == $0.id }
        var seen = Set<String>()
        self.favorites = favorites.map { id in
            keys[id].flatMap { best[$0]?.id } ?? id
        }.filter { seen.insert($0).inserted }
        seen.removeAll()
        self.recent = recent.compactMap { best[Key($0)] }.filter {
            $0.id != active && seen.insert($0.id).inserted
        }
    }
}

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
    private var confirmedRevision: String?
    private var sampleEntries: [HistoryEntry] = []
    private var etag: String?
    private var key: String?
    private var generation = 0
    private let transport: any TrackerTransporting
    private let credentials: any TrackerCredentials
    private let defaults: UserDefaults
    private static let favoritesKey = "tracker.favoriteIDs.v1"
    @ObservationIgnored var onDisplayChange: ((TrackerSurface?) -> Void)?

    var display: TrackerSurface? {
        guard connected, let confirmedRevision else { return nil }
        var seen = Set<String>()
        if let active { seen.insert(active.key) }
        let choices = (favorites + recents).filter { seen.insert($0.id).inserted }.prefix(4)
        let notice: String? = revision == nil ? "Sync failed. Open the app to refresh." : nil
        return TrackerSurface(
            updatedAt: lastSync ?? .now, revision: confirmedRevision,
            active: active.map { $0.task.shortcut(favorite: isFavorite($0.task)) }, start: active?.start,
            shortcuts: choices.map { $0.shortcut(favorite: isFavorite($0)) },
            notice: notice, isDemo: isDemo)
    }

    var connected: Bool { key != nil || isDemo }
    var historyRevision: String? { confirmedRevision }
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
        onDisplayChange?(display)
    }

    func includesActivity(_ task: TrackerTask) -> Bool {
        tasks.contains { $0.id == task.id || ActivityChoices.Key($0) == ActivityChoices.Key(task) }
    }

    func search(_ query: String) -> [TrackerTask] {
        let words = query.split(whereSeparator: \.isWhitespace).map(String.init)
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
        let now = HistoryClock.calendar.dateInterval(of: .minute, for: Date())!.start
        sampleEntries = zip(demo.recentTasks, [(-45, -15), (-120, -60), (-195, -120), (-1515, -1455)]).map { task, times in
            HistoryEntry(id: UUID().uuidString, version: "demo", task: task,
                         start: now.addingTimeInterval(Double(times.0 * 60)), stop: now.addingTimeInterval(Double(times.1 * 60)))
        }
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
            #if os(iOS)
            syncPush()
            #endif
            favoriteIDs = defaults.stringArray(forKey: Self.favoritesKey) ?? []
            accept(snapshot, etag: tag)
        } catch {
            message = error.localizedDescription
        }
    }

    #if os(iOS)
    func restoreAfterUnlock() {
        guard !connected, let saved = try? credentials.read() else { return }
        key = saved
        favoriteIDs = defaults.stringArray(forKey: Self.favoritesKey) ?? []
        message = nil
    }

    func syncPush() {
        if let key, !isDemo { TimerPush.shared.connect(key) }
    }
    #endif

    func disconnect() throws {
        guard !isSaving else { return }
        if !isDemo {
            try credentials.remove()
            #if os(iOS)
            TimerPush.shared.sync(disconnect: true)
            #endif
            defaults.removeObject(forKey: Self.favoritesKey)
        }
        generation += 1
        isRefreshing = false
        key = nil
        isDemo = false
        sampleEntries = []
        tasks = []
        recents = []
        active = nil
        favoriteIDs = []
        lastSync = nil
        revision = nil
        confirmedRevision = nil
        etag = nil
        message = nil
        onDisplayChange?(nil)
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
                onDisplayChange?(display)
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

    #if os(macOS)
    func taskIssue(name: String, listID: String) -> AddTaskError? {
        let name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if name.isEmpty { return .missingName }
        if name.unicodeScalars.count > 240 { return .longName }
        guard !listID.isEmpty, !listID.contains("|||"), tasks.contains(where: { $0.listId == listID })
        else { return .missingList }
        let candidate = TrackerTask(listId: listID, taskId: "", taskName: name, listName: "")
        return includesActivity(candidate) ? .duplicate : nil
    }

    func addTask(name: String, listID: String, dueDate: Date?, start: Bool) async throws
        -> (task: TrackerTask, notice: String?) {
        guard canTrack, let revision else { throw TrackerError.unavailable }
        if let issue = taskIssue(name: name, listID: listID) { throw issue }
        guard let list = tasks.first(where: { $0.listId == listID }) else { throw AddTaskError.missingList }
        let task = TrackerTask(listId: listID, taskId: "native-task:" + UUID().uuidString.lowercased(),
                               taskName: name.trimmingCharacters(in: .whitespacesAndNewlines),
                               listName: list.listName, dueDate: dueDate.map(HistoryClock.key), done: false)
        if isDemo {
            tasks.append(task)
            tasks.sort { $0.sortName.localizedStandardCompare($1.sortName) == .orderedAscending }
            if start { change(to: task) }
            return (task, nil)
        }
        guard let key else { throw TrackerError.invalidKey }
        // Invalidate an older poll and hold the save lock through both requests.
        generation += 1
        isRefreshing = false
        isSaving = true
        defer { isSaving = false }
        let savedRevision: String
        do {
            savedRevision = try await transport.createTask(key: key, task: task, revision: revision)
        } catch AddTaskError.duplicate {
            throw AddTaskError.duplicate
        } catch TrackerError.invalidKey {
            fail(TrackerError.invalidKey)
            throw TrackerError.invalidKey
        } catch {
            // A lost reply may conceal a successful creation. Do not replay it or switch timers.
            fail(AddTaskError.unconfirmed)
            throw AddTaskError.unconfirmed
        }

        // The append preserves the timer, even if a different device just changed it.
        // Only switch against the original revision. Otherwise read the latest state.
        let command = start && savedRevision == revision ? TrackerCommand(switchTo: task, revision: revision) : nil
        do {
            guard case let .snapshot(snapshot, tag) = try await transport.send(key: key, etag: nil, command: command)
            else { throw TrackerError.invalidResponse }
            accept(snapshot, etag: tag)
            guard tasks.contains(where: { $0.id == task.id }) else {
                return (task, "The new task is missing from the latest list. Refresh to check it.")
            }
            if start && active?.key != task.id {
                return (task, "Task saved. The timer changed elsewhere. Select the task to start it.")
            }
            return (task, nil)
        } catch {
            // Creation is confirmed. Never invite a second create after a failed switch or read.
            fail(error)
            return (task, start ? "Task saved. Refresh to check which timer is running."
                                : "Task saved. Refresh to see it in the list.")
        }
    }
    #endif

    func loadHistory(for date: Date) async throws -> HistoryDay {
        if isDemo { return HistoryDay(date: date, entries: sampleEntries, activeStart: active?.start) }
        guard let key else { throw TrackerError.invalidKey }
        let result = try await transport.history(key: key, date: date, command: nil)
        guard self.key == key else { throw CancellationError() }
        return result
    }

    func saveHistory(_ draft: HistoryDraft, for date: Date) async throws -> HistoryDay {
        guard !isSaving else { throw HistoryError.invalid("Another change is saving. Try again in a moment.") }
        if isDemo { return try saveSample(draft, for: date) }
        guard let key else { throw TrackerError.invalidKey }
        let command = try HistoryCommand(draft, day: date)
        // As with timer commands, discard a GET that started before this save.
        generation += 1
        isRefreshing = false
        isSaving = true
        let outcome: Result<HistoryDay, Error>
        do {
            outcome = .success(try await transport.history(key: key, date: date, command: command))
        } catch let error as HistoryError {
            outcome = .failure(error)
        } catch TrackerError.invalidKey {
            outcome = .failure(TrackerError.invalidKey)
        } catch {
            // A dropped reply can hide a committed change. Never replay the write.
            outcome = .failure(HistoryError.unconfirmed)
        }
        // The website and widgets now need the new revision and recent tasks.
        // A failed refresh must not turn a confirmed save into a second write.
        isSaving = false
        await refresh()
        guard self.key == key else { throw CancellationError() }
        return try outcome.get()
    }

    private func saveSample(_ draft: HistoryDraft, for date: Date) throws -> HistoryDay {
        guard let task = draft.task, tasks.contains(task) else { throw HistoryError.invalid("Choose an activity.") }
        let current = sampleEntries.first { $0.id == draft.id }
        guard current == draft.original else { throw HistoryError.conflict }
        if let issue = draft.validation(entries: sampleEntries, activeStart: active?.start) {
            throw HistoryError.invalid(issue)
        }
        sampleEntries.removeAll { $0.id == draft.id }
        sampleEntries.append(HistoryEntry(id: draft.id, version: UUID().uuidString, task: task,
                                          start: draft.start, stop: draft.stop))
        sampleEntries.sort { $0.start > $1.start }
        var seen = Set<String>()
        recents = sampleEntries.map(\.task).filter { $0.id != active?.key && seen.insert($0.id).inserted }
        revision = "demo-" + UUID().uuidString
        confirmedRevision = revision
        onDisplayChange?(display)
        return HistoryDay(date: date, entries: sampleEntries, activeStart: active?.start)
    }

    // A widget can launch the app in the background with an empty in-memory
    // store. Resolve its target against a real catalog and the displayed
    // revision. Never retry an old command against a newly observed timer.
    func performControl(revision expected: String, taskID: String?) async {
        #if os(iOS)
        restoreAfterUnlock()
        #endif
        guard !isSaving else { return }
        guard connected else {
            if message == nil { onDisplayChange?(nil) }
            return
        }
        if revision == nil { await refresh() }
        guard canTrack, revision == expected else {
            if canTrack { onDisplayChange?(display) }
            return
        }
        let task: TrackerTask?
        if let taskID {
            guard display?.shortcuts.contains(where: { $0.id == taskID }) == true,
                  let selected = tasks.first(where: { $0.controlID == taskID }),
                  selected.id != active?.key else { return }
            task = selected
        } else {
            guard active != nil else { return }
            task = nil
        }
        await change(to: task)?.value
        if revision == nil, key != nil { await refresh() }
    }

    @discardableResult private func change(to task: TrackerTask?) -> Task<Void, Never>? {
        guard canTrack, let revision else { return nil }
        if isDemo {
            let now = Date()
            if let previous = active {
                sampleEntries.insert(HistoryEntry(id: UUID().uuidString, version: "demo", task: previous.task,
                                                  start: previous.start, stop: now), at: 0)
                recents.removeAll { $0.id == previous.key }
                recents.insert(previous.task, at: 0)
            }
            recents.removeAll { $0.id == task?.id }
            active = task.map { RunningTimer(task: $0, start: now) }
            self.revision = "demo-" + UUID().uuidString
            confirmedRevision = self.revision
            onDisplayChange?(display)
            return nil
        }
        guard let key else { return nil }
        // Allow a tap during a background refresh. Its older GET must never undo the POST.
        generation += 1
        isRefreshing = false
        isSaving = true
        message = nil
        let command = TrackerCommand(switchTo: task, revision: revision)
        return Task {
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
        if confirmedRevision != nil { onDisplayChange?(display) }
    }

    private func accept(_ snapshot: TrackerSnapshot, etag: String?) {
        revision = snapshot.revision
        confirmedRevision = snapshot.revision
        self.etag = etag
        active = snapshot.activeEntry
        let choices = ActivityChoices(snapshot.tasks, active: active?.key,
                                      recent: snapshot.recentTasks, favorites: favoriteIDs)
        favoriteIDs = choices.favorites
        tasks = choices.rows.sorted {
            let order = $0.sortName.localizedStandardCompare($1.sortName)
            return order == .orderedSame ? $0.id < $1.id : order == .orderedAscending
        }
        recents = choices.recent
        lastSync = isDemo ? nil : Date()
        message = snapshot.ok ? nil : (snapshot.message ?? "Timer changed elsewhere. Check the current activity.")
        onDisplayChange?(display)
    }
}

import SwiftUI

struct DueFilterBar: View {
    @Binding var selection: DueFilter
    let counts: [DueFilter: Int]

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) { buttons(DueFilter.allCases) }
            VStack(spacing: 6) {
                HStack(spacing: 6) { buttons([.overdue, .today]) }
                HStack(spacing: 6) { buttons([.tomorrow, .all]) }
            }
            ScrollView(.horizontal) {
                HStack(spacing: 6) { buttons(DueFilter.allCases) }
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 6)
    }

    private func buttons(_ options: [DueFilter]) -> some View {
        ForEach(options, id: \.self) { option in
            let selected = selection == option
            Button { selection = option } label: {
                Text("\(option.rawValue) (\(counts[option, default: 0]))")
                    .font(.subheadline.weight(.semibold)).monospacedDigit()
                    .fixedSize().padding(.horizontal, 8)
                    .frame(maxWidth: .infinity, minHeight: buttonHeight)
                    .foregroundStyle(selected ? Color.white : Color.primary)
                    .background(selected ? Color.indigo : Color.secondary.opacity(0.13),
                                in: RoundedRectangle(cornerRadius: 9))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(selected ? .isSelected : [])
        }
    }

    private var buttonHeight: CGFloat {
        #if os(iOS)
        44
        #else
        32
        #endif
    }
}
