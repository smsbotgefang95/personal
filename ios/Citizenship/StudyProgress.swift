import Foundation
import Observation

// Auto means there is no explicit mark. A vocabulary estimate must never
// move an Auto question into a manually selected study or listening group.
enum StudyFilter: Hashable, CaseIterable {
    case all, automatic, marked(StudyStatus)

    static let allCases: [StudyFilter] = [.all, .automatic] + StudyStatus.allCases.map(StudyFilter.marked)
}

struct StudyGroups<Item> {
    private let items: [Item]
    private let groups: [StudyFilter: [Item]]

    init(_ items: [Item], mark: (Item) -> StudyStatus?) {
        self.items = items
        groups = Dictionary(grouping: items) { mark($0).map(StudyFilter.marked) ?? .automatic }
    }

    subscript(filter: StudyFilter) -> [Item] {
        filter == .all ? items : groups[filter, default: []]
    }
}

private struct WordSync: Codable {
    var remote: [String: WordMark] = [:]
    var pending: [String: WordChange] = [:]
    var lastSync: Date?

    func hasConflict(_ id: String) -> Bool {
        guard let edit = pending[id] else { return false }
        return edit.base != remote[id] && edit.value != remote[id]
    }

    mutating func merge(_ snapshot: [String: WordMark], sent: [String: WordChange] = [:]) {
        remote = snapshot
        for (id, edit) in pending {
            if snapshot[id] == edit.value {
                pending[id] = nil
            } else if let uploaded = sent[id], snapshot[id] == uploaded.value {
                // The user changed this word again before the upload completed.
                pending[id]?.base = uploaded.value
            }
        }
    }
}

private struct ProgressFile: Codable {
    struct Edit: Codable {
        var base: StudyStatus?
        var value: StudyStatus?
    }

    var syncEnabled = false
    var lastSync: Date?
    var remote: [Int: StudyStatus] = [:]
    var pending: [Int: Edit] = [:]
    var words: [String: StudyStatus] = [:]
    var automaticWords: Set<String> = []
    var vocabulary = VocabularyEdits(labels: [:], meanings: [:])
    private var wordSync: WordSync?

    var wordState: WordSync {
        get {
            if let wordSync { return wordSync }
            // Pre-sync files stored only explicit edits. Never publish deck presets.
            var state = WordSync()
            state.pending = words.mapValues { WordChange(base: nil, value: WordMark($0)) }
            for id in automaticWords { state.pending[id] = WordChange(base: nil, value: WordMark(nil)) }
            return state
        }
        set {
            wordSync = newValue
            // Keep the v1 local view, including unsent edits, readable across upgrades.
            let local = newValue.remote.merging(newValue.pending.mapValues(\.value)) { _, edit in edit }
            words = local.compactMapValues(\.status)
            automaticWords = Set(local.keys.filter { local[$0]?.status == nil })
        }
    }

    func hasConflict(_ id: Int) -> Bool {
        guard let edit = pending[id] else { return false }
        return edit.base != remote[id] && edit.value != remote[id]
    }
}

@MainActor @Observable
final class StudyProgress {
    private let url: URL
    private let transport: ProgressTransporting
    private var file = ProgressFile()
    private var defaultWords: [String: StudyStatus] = [:]
    private var unreadable = false
    private var debounce: Task<Void, Never>?
    private var active: Task<Void, Never>?
    private var syncAgain = false
    private var storageError: String?
    private var questionError: String?
    private var wordError: String?
    private var vocabularyError: String?

    var errorMessage: String? {
        let messages = [storageError, questionError, wordError, vocabularyError].compactMap { $0 }
        return messages.isEmpty ? nil : messages.joined(separator: "\n")
    }

    var syncEnabled: Bool { file.syncEnabled }
    var isSyncing: Bool { active != nil }
    var lastSync: Date? { file.lastSync }
    var pendingCount: Int { file.pending.count }
    var conflicts: [Int] { file.pending.keys.filter(file.hasConflict).sorted() }
    var lastWordSync: Date? { file.wordState.lastSync }
    var pendingWordCount: Int { file.wordState.pending.count }
    var wordConflicts: [String] {
        let state = file.wordState
        return state.pending.keys.filter(state.hasConflict).sorted()
    }

    init(url: URL = URL.applicationSupportDirectory.appending(path: "citizenship-progress-v1.json"),
         transport: ProgressTransporting = ProgressTransport()) {
        self.url = url
        self.transport = transport
        do {
            file = try JSONDecoder().decode(ProgressFile.self, from: Data(contentsOf: url))
        } catch CocoaError.fileReadNoSuchFile {
            // First launch. Do not connect until the user chooses to share progress.
        } catch {
            unreadable = true
            storageError = "Cannot open saved progress. Unlock your iPhone and reopen the app. Changes are disabled to protect your data."
        }
    }

    func configure(defaultWords: [String: String]) {
        self.defaultWords = defaultWords.compactMapValues { raw in
            switch raw {
            case "mastered": return .learned
            case "partial": return .learning
            case "notstarted": return .tolearn
            default: return StudyStatus(rawValue: raw)
            }
        }
    }

    func wordOverride(for id: String) -> StudyStatus? {
        file.automaticWords.contains(id) ? nil : file.words[id] ?? defaultWords[id]
    }

    func remoteWordStatus(_ id: String) -> StudyStatus? {
        if let mark = file.wordState.remote[id] { return mark.status }
        return defaultWords[id]
    }

    func wordStatus(_ id: String) -> StudyStatus { wordOverride(for: id) ?? .tolearn }
    func label(for word: StudyWord) -> String { file.vocabulary.labels[word.id] ?? word.display }
    func meaning(for word: StudyWord) -> String { file.vocabulary.meanings[word.id] ?? word.meaning }
    func remoteStatus(_ id: Int) -> StudyStatus? { file.remote[id] }

    func override(for id: Int) -> StudyStatus? {
        // An edit containing nil actively restores Auto, masking the old remote value.
        if let edit = file.pending[id] { return edit.value }
        return file.remote[id]
    }

    func questionGroups(_ questions: [StudyQuestion]) -> StudyGroups<StudyQuestion> {
        StudyGroups(questions) { override(for: $0.id) }
    }

    func wordGroups(_ words: [StudyWord]) -> StudyGroups<StudyWord> {
        StudyGroups(words) { wordOverride(for: $0.id) }
    }

    func status(for question: StudyQuestion) -> StudyStatus {
        if let status = override(for: question.id) { return status }
        let statuses = question.wordIDs.map(wordStatus)
        if statuses.isEmpty { return .tolearn }
        if statuses.allSatisfy({ $0 == .learned }) { return .learned }
        if statuses.contains(.review) { return .review }
        return statuses.contains(.learning) || statuses.contains(.learned) ? .learning : .tolearn
    }

    func setWord(_ id: String, _ status: StudyStatus) { updateWord(id, WordMark(status)) }
    func clearWord(_ id: String) { updateWord(id, WordMark(nil)) }

    private func updateWord(_ id: String, _ mark: WordMark) {
        var state = file.wordState
        guard (state.pending[id]?.value ?? state.remote[id]) != mark else { return }
        if state.pending[id] == nil {
            state.pending[id] = WordChange(base: state.remote[id], value: mark)
        } else {
            state.pending[id]?.value = mark
        }
        if commit({ $0.wordState = state }) { scheduleSync() }
    }

    func resolveWord(_ id: String, keepLocal: Bool) {
        var state = file.wordState
        guard state.hasConflict(id) else { return }
        if keepLocal { state.pending[id]?.base = state.remote[id] }
        else { state.pending[id] = nil }
        if commit({ $0.wordState = state }) { scheduleSync() }
    }

    func setQuestion(_ id: Int, _ status: StudyStatus?) {
        guard (0..<100).contains(id), override(for: id) != status else { return }
        if commit({ next in
            if next.pending[id] == nil {
                next.pending[id] = .init(base: next.remote[id], value: status)
            } else {
                next.pending[id]?.value = status
            }
        }) { scheduleSync() }
    }

    func resolve(_ id: Int, keepLocal: Bool) {
        guard file.hasConflict(id) else { return }
        if commit({ next in
            if keepLocal { next.pending[id]?.base = next.remote[id] }
            else { next.pending[id] = nil }
        }) { scheduleSync() }
    }

    func setSyncEnabled(_ enabled: Bool) {
        guard enabled != syncEnabled else { return }
        if enabled {
            if commit({ $0.syncEnabled = true }) { scheduleSync() }
        } else {
            debounce?.cancel()
            active?.cancel()
            syncAgain = false
            if commit({ $0.syncEnabled = false }) {
                questionError = nil
                wordError = nil
                vocabularyError = nil
            } else {
                file.syncEnabled = false
                storageError = "Sync paused. Couldn’t save this setting. Check free storage and turn sync off again before restarting."
            }
        }
    }

    @discardableResult
    private func commit(_ edit: (inout ProgressFile) -> Void) -> Bool {
        guard !unreadable else { return false }
        var next = file
        edit(&next)
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(next).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            file = next
            return true
        } catch {
            storageError = "Couldn’t save progress on this device. Check free storage and try again."
            return false
        }
    }

    private func scheduleSync() {
        guard syncEnabled else { return }
        if isSyncing { syncAgain = true; return }
        debounce?.cancel()
        debounce = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(600))
            guard !Task.isCancelled else { return }
            self?.debounce = nil
            await self?.sync()
        }
    }

    func sync() async {
        guard syncEnabled, !isSyncing, !Task.isCancelled else { return }
        debounce?.cancel()
        let task = Task { await exchange() }
        active = task
        await task.value
        active = nil
        if syncAgain {
            syncAgain = false
            scheduleSync()
        }
    }

    private func merge(_ snapshot: [Int: StudyStatus]) -> Bool {
        commit { next in
            next.remote = snapshot
            // A matching edit can be the result of a previous upload whose reply was lost.
            next.pending = next.pending.filter { snapshot[$0.key] != $0.value.value }
        }
    }

    private func exchange() async {
        async let questions: Void = exchangeQuestions()
        async let words: Void = exchangeWords()
        async let vocabulary: Void = exchangeVocabulary()
        _ = await (questions, words, vocabulary)
    }

    private func exchangeQuestions() async {
        do {
            var snapshot = try await transport.download()
            try Task.checkCancellation()
            guard merge(snapshot) else { return }

            for id in file.pending.keys.sorted() {
                try Task.checkCancellation()
                // A receipt may be partial or another device may have edited this question.
                // Check a fresh snapshot before relying on a change to an unrelated ID.
                if snapshot[id] != file.remote[id] {
                    snapshot = try await transport.download()
                    try Task.checkCancellation()
                    guard merge(snapshot) else { return }
                }
                guard let edit = file.pending[id], !file.hasConflict(id) else { continue }
                if edit.value == file.remote[id] {
                    guard commit({ $0.pending[id] = nil }) else { return }
                    continue
                }
                snapshot = try await transport.save(id, status: edit.value)
                try Task.checkCancellation()
                guard commit({ next in
                    next.remote[id] = edit.value
                    if next.pending[id]?.value == edit.value { next.pending[id] = nil }
                    else { next.pending[id]?.base = edit.value } // A new tap arrived during upload.
                }) else { return }
            }
            if commit({ $0.lastSync = Date() }) { questionError = nil }
        } catch {
            if !Task.isCancelled { questionError = "Couldn’t sync questions. Your changes are saved on this device." }
        }
    }

    private func exchangeWords() async {
        do {
            let snapshot = try await transport.downloadWords()
            try Task.checkCancellation()
            var state = file.wordState
            state.merge(snapshot)
            let changes = state.pending.filter { !state.hasConflict($0.key) }
            if !changes.isEmpty {
                guard commit({ $0.wordState = state }) else { return }
                let saved = try await transport.saveWords(changes)
                try Task.checkCancellation()
                state = file.wordState
                state.merge(saved, sent: changes)
            }
            state.lastSync = Date()
            if commit({ $0.wordState = state }) { wordError = nil }
        } catch {
            if !Task.isCancelled { wordError = "Couldn’t sync words. Your changes are saved on this device." }
        }
    }

    private func exchangeVocabulary() async {
        do {
            let vocabulary = try await transport.vocabulary()
            try Task.checkCancellation()
            if commit({ $0.vocabulary = vocabulary }) { vocabularyError = nil }
        } catch {
            if !Task.isCancelled { vocabularyError = "Couldn’t update vocabulary. Using the saved words and translations." }
        }
    }
}
