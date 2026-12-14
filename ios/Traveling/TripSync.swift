import Foundation
import Combine
import Security

// Keep the iPhone code in the existing device-only Keychain item.
private enum TravelKey {
    static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.homehomehooray.personal.Traveling.sync",
        kSecAttrAccount as String: "italy-2027"
    ]

    static func load() throws -> String? {
        var request = query
        request[kSecReturnData as String] = true
        var item: CFTypeRef?
        let result = SecItemCopyMatching(request as CFDictionary, &item)
        if result == errSecItemNotFound { return nil }
        guard result == errSecSuccess, let data = item as? Data,
              let value = String(data: data, encoding: .utf8) else { throw SyncFailure.keychain }
        return value
    }

    static func save(_ code: String) throws {
        let data = Data(code.utf8)
        var attributes = query
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        attributes[kSecValueData as String] = data
        var result = SecItemAdd(attributes as CFDictionary, nil)
        if result == errSecDuplicateItem {
            result = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        }
        guard result == errSecSuccess else { throw SyncFailure.keychain }
    }

    static func clear() throws {
        let result = SecItemDelete(query as CFDictionary)
        guard result == errSecSuccess || result == errSecItemNotFound else { throw SyncFailure.keychain }
    }

    // Keep the choice with the device-only credential. A reinstall or pairing
    // with another code must not inherit a preference from a restored backup.
    static func allowsLockedSync() throws -> Bool {
        var request = query
        request[kSecReturnAttributes as String] = true
        var item: CFTypeRef?
        let result = SecItemCopyMatching(request as CFDictionary, &item)
        if result == errSecItemNotFound { return false }
        guard result == errSecSuccess, let attributes = item as? [String: Any],
              let protection = attributes[kSecAttrAccessible as String] as? String else { throw SyncFailure.keychain }
        return protection == kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly as String
    }

    static func setLockedSync(_ enabled: Bool) throws {
        let value = enabled ? kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly : kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let result = SecItemUpdate(query as CFDictionary, [kSecAttrAccessible as String: value] as CFDictionary)
        guard result == errSecSuccess else { throw SyncFailure.keychain }
    }
}

private enum SyncFailure: LocalizedError {
    case keychain, invalidCode, missing, unavailable, editingCode, tooLarge, rejected, secret, busy

    var errorDescription: String? {
        switch self {
        case .keychain: return "Couldn’t access the sync code in Keychain. Unlock the phone and try again."
        case .invalidCode: return "Check the iPhone code in the website’s iPhone sync panel."
        case .editingCode: return "Copy the iPhone editing code from the website to sync your changes."
        case .tooLarge: return "This itinerary is too large. Shorten a note and try again."
        case .rejected: return "The website couldn’t accept these edits. Review your changes and try again."
        case .secret: return "Remove the private sync code from your itinerary."
        case .busy: return "Finish syncing before editing the itinerary."
        case .missing: return "Publish your itinerary on the website first."
        case .unavailable: return "The travel service is unavailable. Try again later."
        }
    }
}

private final class RejectRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct TravelConflict: Decodable, Error {
    let revision: String?
    let updatedAt: String?
    let conflicts: [String]
}

struct TravelUpdate: Encodable {
    let baseRevision: String
    let baseTrip: Trip
    let trip: Trip
    let preferLocal: Bool?
    var previousTrip: Trip?
}

enum TravelFeed {
    private static func send(code: String, session: URLSession,
                             update: TravelUpdate? = nil) async throws -> (Data, String?) {
        try Task.checkCancellation()
        guard code.wholeMatch(of: #/[A-Za-z0-9_-]{43}/#) != nil else { throw SyncFailure.invalidCode }
        var request = URLRequest(url: URL(string: "https://personal.homehomehooray.com/api/traveling")!,
                                 cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue("Bearer " + code, forHTTPHeaderField: "Authorization")
        if let update {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(update)
        }
        let (data, response) = try await session.data(for: request, delegate: RejectRedirect())
        try Task.checkCancellation()
        guard let http = response as? HTTPURLResponse else { throw SyncFailure.unavailable }
        switch http.statusCode {
        case 200:
            let role = http.value(forHTTPHeaderField: "X-Travel-Access")
            guard role != "publish" else { throw SyncFailure.invalidCode }
            return (data, role)
        case 401, 403: throw SyncFailure.invalidCode
        case 404: throw SyncFailure.missing
        case 409:
            let conflict = try JSONDecoder().decode(TravelConflict.self, from: data)
            guard conflict.revision != nil else { throw SyncFailure.missing }
            throw conflict
        case 400: throw SyncFailure.rejected
        case 413: throw SyncFailure.tooLarge
        default: throw SyncFailure.unavailable
        }
    }

    static func download(code: String, session: URLSession) async throws -> PublishedPlan {
        let (data, role) = try await send(code: code, session: session)
        var plan = try PublishedPlan.decode(data)
        plan.canEdit = role == "edit" || role == "owner"
        plan.canSyncNotes = role == "owner"
        return plan
    }

    static func upload(_ update: TravelUpdate, code: String, session: URLSession) async throws -> PublishedPlan {
        let (data, role) = try await send(code: code, session: session, update: update)
        var plan = try PublishedPlan.decode(data)
        plan.canEdit = true
        plan.canSyncNotes = role == "owner"
        return plan
    }
}

struct PrivateNoteConflict: Identifiable, Equatable {
    let date, local, remote: String
    var id: String { date }
}

private struct NoteChange: Encodable {
    let date, base, text: String
}

private enum NoteFailure: LocalizedError {
    case tooLarge, invalid, changed, storage

    var errorDescription: String? {
        switch self {
        case .tooLarge: return "A private note exceeds 16,384 UTF-8 bytes. Shorten it to sync. The saved text is still on this phone."
        case .invalid: return "Couldn’t sync a private note. Check for a pasted code or an invalid date."
        case .changed: return "This note changed during review. Check both versions before choosing again."
        case .storage: return "Couldn’t access saved private notes. Unlock this phone and try again."
        }
    }
}

private struct NotesResponse: Decodable {
    let notes: [String: String]

    static func fetch(code: String, session: URLSession, change: NoteChange? = nil) async throws -> [String: String] {
        try Task.checkCancellation()
        var request = URLRequest(url: URL(string: "https://personal.homehomehooray.com/api/traveling/notes")!,
                                 cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue("Bearer " + code, forHTTPHeaderField: "Authorization")
        if let change {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(change)
        }
        let (data, response) = try await session.data(for: request, delegate: RejectRedirect())
        try Task.checkCancellation()
        guard let http = response as? HTTPURLResponse else { throw SyncFailure.unavailable }
        switch http.statusCode {
        case 401, 403: throw SyncFailure.invalidCode
        case 400, 413: throw NoteFailure.invalid
        case 200: break
        case 409 where change != nil: break   // Current notes accompany the conflict.
        default: throw SyncFailure.unavailable
        }
        guard data.count <= 2 * 1024 * 1024 else { throw NoteFailure.invalid }
        let result = try JSONDecoder().decode(Self.self, from: data)
        guard result.notes.allSatisfy({ date, text in
            TripCalendar.date(date) != nil && !text.isEmpty && text.utf8.count <= 16384 && !text.contains(code)
        }) else { throw NoteFailure.invalid }
        if let change, http.statusCode == 200, result.notes[change.date, default: ""] != change.text {
            throw NoteFailure.invalid
        }
        return result.notes
    }
}

struct SyncCredentials {
    let load: () throws -> String?
    let save: (String) throws -> Void
    let clear: () throws -> Void
    var allowsLockedSync: () throws -> Bool = { false }
    var setLockedSync: (Bool) throws -> Void = { _ in }
    static let keychain = Self(load: TravelKey.load, save: TravelKey.save, clear: TravelKey.clear,
                               allowsLockedSync: TravelKey.allowsLockedSync, setLockedSync: TravelKey.setLockedSync)
}

@MainActor
final class TripSync: ObservableObject {
    @Published private(set) var published: PublishedPlan?
    @Published private(set) var paired = false
    @Published private(set) var needsCode = false
    @Published private(set) var busy = false
    @Published private(set) var failure: String?
    @Published private(set) var checked: Date?
    @Published private(set) var conflict: TravelConflict?
    @Published private(set) var notesFailure: String?
    @Published private(set) var notesPending = false
    @Published private(set) var noteConflicts: [PrivateNoteConflict] = []
    @Published private(set) var presentationID = UUID()
    var editing = false
    var canEdit: Bool { paired && published?.canEdit == true }
    var canSyncNotes: Bool { paired && published?.canSyncNotes == true }
    var pending: Bool { published?.pending != nil }
    var itinerary: Trip? { published?.pending ?? published?.trip }
    @Published private(set) var syncWhileLocked = false
    @Published private(set) var storageReady = false
    private var cache: PlanCache
    private let protectedDataAvailable: () -> Bool
    private let session: URLSession
    private let credentials: SyncCredentials
    private var verifiedOwner: String?
    private var notes: DayNotes {
        DayNotes(directory: cache.directory, syncWhileLocked: syncWhileLocked && canSyncNotes)
    }

    init(cache: PlanCache = PlanCache(), session: URLSession = URLSession(configuration: .ephemeral),
         credentials: SyncCredentials = .keychain, protectedDataAvailable: @escaping () -> Bool = { true }) {
        self.cache = cache
        self.session = session
        self.credentials = credentials
        self.protectedDataAvailable = protectedDataAvailable
        restoreIfNeeded()
    }

    // A cold background launch may occur before the first unlock. An unreadable
    // cache is never an empty cache: it may contain a pending draft or upload.
    @discardableResult
    func restoreIfNeeded() -> Bool {
        if storageReady { return syncWhileLocked || protectedDataAvailable() }
        do {
            let allowed = try credentials.allowsLockedSync()
            guard allowed || protectedDataAvailable() else { return false }
            let connected = try credentials.load() != nil
            let saved = try cache.load()
            paired = connected
            syncWhileLocked = connected && allowed
            cache.syncWhileLocked = syncWhileLocked
            published = saved
            storageReady = true
            failure = nil
            updateNoteStatus()
            return true
        } catch {
            if protectedDataAvailable() {
                failure = "Couldn’t open saved sync data. Your edits are preserved. Unlock the phone and retry."
            }
            return false
        }
    }

    func setSyncWhileLocked(_ enabled: Bool) throws {
        guard paired, !busy, !editing, protectedDataAvailable() else { throw SyncFailure.busy }
        try changeProtection(enabled)
    }

    private func changeProtection(_ enabled: Bool) throws {
        guard enabled != syncWhileLocked else { return }
        let includeNotes = !enabled || canSyncNotes
        try cache.setFileProtection(syncWhileLocked: enabled, includeNotes: includeNotes)
        do {
            try credentials.setLockedSync(enabled)
        } catch {
            try cache.setFileProtection(syncWhileLocked: !enabled, includeNotes: canSyncNotes)
            throw error
        }
        cache.syncWhileLocked = enabled
        syncWhileLocked = enabled
    }

    private func checkAccess() throws {
        guard !Task.isCancelled, syncWhileLocked || protectedDataAvailable() else { throw CancellationError() }
    }

    // Use the same serial writer as the foreground. A suspended editor or
    // outstanding conflict never authorizes picking one version automatically.
    func backgroundRefresh() async -> Bool {
        guard !Task.isCancelled, !busy, !editing, !needsCode, restoreIfNeeded(), paired else { return false }
        if conflict != nil {
            await refreshNotes()
            return false
        }
        let previous = checked
        await refresh()
        return !Task.isCancelled && checked != previous && failure == nil && notesFailure == nil &&
            !pending && !notesPending && conflict == nil && noteConflicts.isEmpty && !needsCode
    }

    // Saving is always local first. Coalesce edits against the same server
    // revision, so a new edit while offline cannot erase a previous change.
    func save(_ edited: Trip) throws {
        guard !busy else { throw SyncFailure.busy }
        guard var plan = published, canEdit, let key = try credentials.load() else {
            throw SyncFailure.editingCode
        }
        guard edited != itinerary else { return }
        let data = try JSONEncoder().encode(edited)
        guard data.count <= 512 * 1024 else { throw SyncFailure.tooLarge }
        guard data.range(of: Data(key.utf8)) == nil else { throw SyncFailure.secret }
        plan.pending = edited == plan.trip && plan.attempted == nil ? nil : edited
        try cache.save(plan)
        published = plan
        presentationID = UUID()
        conflict = nil
        failure = nil
    }

    func refresh(pairingCode: String? = nil, preferLocal: Bool? = nil) async {
        guard !busy, !editing, !Task.isCancelled, restoreIfNeeded() else { return }
        guard preferLocal == nil || conflict != nil else { return }
        busy = true
        defer { busy = false }
        do {
            guard let key = try pairingCode ?? credentials.load() else {
                paired = false
                return
            }
            let result: PublishedPlan
            if var current = published, let draft = current.pending {
                // Pairing with a new code after rotation must never replace a
                // queued edit with the server copy used to verify that code.
                if pairingCode != nil {
                    let check = try await TravelFeed.download(code: key, session: session)
                    try checkAccess()
                    guard check.canEdit == true else { throw SyncFailure.editingCode }
                    try changeProtection(false)
                    try credentials.save(key)
                    current.canSyncNotes = check.canSyncNotes
                    try cache.save(current)
                    published = current
                    verifiedOwner = check.canSyncNotes == true ? key : nil
                    paired = true
                    needsCode = false
                    updateNoteStatus()
                }
                let revision = preferLocal == nil ? current.revision : (conflict?.revision ?? current.revision)
                let update = TravelUpdate(baseRevision: revision, baseTrip: current.trip,
                                          trip: draft, preferLocal: preferLocal,
                                          previousTrip: current.attempted == draft ? nil : current.attempted)
                // A lost response can mean the server committed our request.
                // Remember what it saw, including if the user later undoes it.
                let previous = current.attempted
                if previous == nil {
                    current.attempted = draft
                    try cache.save(current)
                    published = current
                }
                do {
                    result = try await TravelFeed.upload(update, code: key, session: session)
                    try checkAccess()
                } catch {
                    try checkAccess()
                    if previous == nil && (error is TravelConflict || error is SyncFailure ||
                        (error as? URLError)?.code == .notConnectedToInternet) {
                        current.attempted = nil
                        try cache.save(current)
                        published = current
                    }
                    throw error
                }
            } else {
                result = try await TravelFeed.download(code: key, session: session)
                try checkAccess()
                if pairingCode != nil {
                    try changeProtection(false)
                    try credentials.save(key)
                }
            }
            if syncWhileLocked && result.canSyncNotes != published?.canSyncNotes { try changeProtection(false) }
            paired = true
            needsCode = false
            if result.revision != published?.revision || pending || result.canEdit != published?.canEdit ||
                result.canSyncNotes != published?.canSyncNotes {
                try cache.save(result)
                let changed = itinerary != result.trip
                published = result
                if changed { presentationID = UUID() }
            }
            conflict = nil
            failure = nil
            checked = .now
            verifiedOwner = result.canSyncNotes == true ? key : nil
            updateNoteStatus()
            if canSyncNotes { await syncPrivateNotes() }
        } catch let details as TravelConflict {
            conflict = details
            failure = nil
        } catch is CancellationError {
            return
        } catch let error as SyncFailure {
            if case .invalidCode = error { needsCode = true }
            failure = error.localizedDescription
        } catch let error as URLError {
            if error.code != .cancelled {
                failure = pending ? "Changes saved on this phone. Sync will retry when online."
                    : "Couldn’t reach the website. Your offline plan is still available."
            }
        } catch {
            failure = "Couldn’t validate or save the update. Your previous plan is unchanged."
        }
    }

    func disconnect() {
        guard !busy, !editing else { return }
        do {
            try changeProtection(false)
            try cache.clear()
            try credentials.clear()
            published = nil
            paired = false
            needsCode = false
            checked = nil
            failure = nil
            conflict = nil
            verifiedOwner = nil
            updateNoteStatus()
            presentationID = UUID()
        } catch {
            failure = "Couldn’t disconnect. Unlock your phone and try again."
        }
    }
}

extension TripSync {
    func readNote(date: String) throws -> String {
        try notes.read(tripID: "italy-2027", date: date)
    }

    func saveNote(_ text: String, date: String) throws {
        guard !busy else { throw SyncFailure.busy }
        if canSyncNotes {
            guard text.utf8.count <= 16384 else { throw NoteFailure.tooLarge }
            if let code = try credentials.load(), text.contains(code) { throw SyncFailure.secret }
        }
        try notes.save(text, tripID: "italy-2027", date: date)
        notesFailure = nil
        updateNoteStatus()
    }

    func refreshNotes() async {
        guard !Task.isCancelled, !busy, !editing, !needsCode, restoreIfNeeded(), canSyncNotes else { return }
        busy = true
        defer { busy = false }
        await syncPrivateNotes()
    }

    func resolveNote(_ conflict: PrivateNoteConflict, preferLocal: Bool) async {
        guard canSyncNotes, !busy, !editing, !needsCode else { return }
        guard noteConflicts.contains(conflict) else { notesFailure = NoteFailure.changed.localizedDescription; return }
        busy = true
        defer { busy = false }
        await syncPrivateNotes(resolving: conflict, preferLocal: preferLocal)
    }

    private func updateNoteStatus() {
        guard canSyncNotes, let plan = published else {
            noteConflicts = []
            notesPending = false
            notesFailure = nil
            return
        }
        do {
            let history = try notes.history()
            var pending = false
            var conflicts: [PrivateNoteConflict] = []
            for day in plan.trip.days {
                let local = try readNote(date: day.date)
                let state = history[day.date] ?? DayNotes.History()
                if let remote = state.conflict, remote != local {
                    conflicts.append(PrivateNoteConflict(date: day.date, local: local, remote: remote))
                }
                if state.attempted != nil || local != state.base || state.conflict != nil { pending = true }
            }
            notesPending = pending
            noteConflicts = conflicts
        } catch {
            notesPending = true
            notesFailure = NoteFailure.storage.localizedDescription
        }
    }

    // Saved text is the queue. Compare it with the last acknowledged value
    // for each date, never with a copy of the shared itinerary.
    private func syncPrivateNotes(resolving: PrivateNoteConflict? = nil, preferLocal: Bool = false) async {
        guard let plan = published, canSyncNotes, !editing else { return }
        defer { if syncWhileLocked || protectedDataAvailable() { updateNoteStatus() } }
        do {
            try checkAccess()
            guard let key = try credentials.load() else { throw SyncFailure.invalidCode }
            // Cached roles support offline UI only. Recheck the actual credential
            // before the first private request after relaunch or key rotation.
            if verifiedOwner != key {
                let verified = try await TravelFeed.download(code: key, session: session)
                try checkAccess()
                guard verified.canSyncNotes == true else { throw SyncFailure.invalidCode }
                verifiedOwner = key
            }
            var history = try notes.history()
            var remote = try await NotesResponse.fetch(code: key, session: session)
            try checkAccess()
            notesFailure = nil
            for day in plan.trip.days {
                try checkAccess()
                guard !editing else { return }
                let date = day.date
                if let resolving, resolving.date != date { continue }
                let local = try readNote(date: date)
                let online = remote[date, default: ""]
                var state = history[date] ?? DayNotes.History()
                func record(_ next: DayNotes.History) throws {
                    if next == state { return }
                    history[date] = next == DayNotes.History() ? nil : next
                    try notes.saveHistory(history)
                    state = next
                }
                if local == online {
                    try record(.init(base: local))
                    continue
                }
                if let resolving {
                    // The confirmation must refer to both exact values shown.
                    guard resolving.local == local, resolving.remote == online else {
                        try record(.init(base: state.base, conflict: online))
                        throw NoteFailure.changed
                    }
                    if !preferLocal {
                        try notes.save(online, tripID: plan.trip.id, date: date)
                        try record(.init(base: online))
                        continue
                    }
                } else if state.conflict != nil ||
                            (online != state.base && online != state.attempted &&
                                (local != state.base || state.attempted != nil)) {
                    // Includes first pairing when both sides have different
                    // private notes and a deletion competing with an edit.
                    try record(.init(base: state.base, conflict: online))
                    continue
                } else if local == state.base && state.attempted == nil {
                    try notes.save(online, tripID: plan.trip.id, date: date)
                    try record(.init(base: online))
                    continue
                }
                guard local.utf8.count <= 16384 else {
                    notesFailure = NoteFailure.tooLarge.localizedDescription
                    continue
                }
                guard !local.contains(key) else {
                    notesFailure = SyncFailure.secret.localizedDescription
                    continue
                }
                // Record before sending. A timeout may mean the write landed.
                // A later undo must therefore compare against that attempt.
                try record(.init(base: online, attempted: local))
                let change = NoteChange(date: date, base: online, text: local)
                remote = try await NotesResponse.fetch(code: key, session: session, change: change)
                try checkAccess()
                guard !editing else { return }
                let stored = remote[date, default: ""]
                if stored == local {
                    try record(.init(base: stored))
                } else {
                    try record(.init(base: online, conflict: stored))
                    notesFailure = NoteFailure.changed.localizedDescription
                }
            }
        } catch let error as SyncFailure {
            if case .invalidCode = error { needsCode = true }
            notesFailure = error.localizedDescription
        } catch is CancellationError {
            return
        } catch let error as URLError where error.code == .cancelled {
            return
        } catch let error as NoteFailure {
            notesFailure = error.localizedDescription
        } catch is URLError {
            notesFailure = "Private notes remain on this phone. Sync will retry when connected."
        } catch {
            notesFailure = "Couldn’t verify or save private notes. Your local notes are still available."
        }
    }
}
