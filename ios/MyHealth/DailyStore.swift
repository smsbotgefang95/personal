import Foundation
import Observation

protocol DailyAPI: Sendable {
    func trends() async throws -> DailyTrendsData
    func day(_ date: String) async throws -> [String: String]
    func save(_ date: String, base: [String: String], changes: [String: String]) async throws -> [String: String]
    func water() async throws -> [DailyEvent]
    func urine() async throws -> [DailyEvent]
    func add(_ event: DailyEvent) async throws -> DailyEvent
    func update(_ original: DailyEvent, to replacement: DailyEvent) async throws -> DailyEvent
    func delete(_ original: DailyEvent) async throws
}


private actor DailyExample: DailyAPI {
    private var days = [String: [String: String]]()
    private var events = [DailyEvent]()
    // A total entered by hand can include drinks without individual entries.
    private var unitemized = [String: (amount: Int, time: String)]()

    func day(_ date: String) -> [String: String] {
        days[date] ?? Dictionary(uniqueKeysWithValues: DailySchema.fieldNames.map { ($0, "") })
    }
    func save(_ date: String, base: [String: String], changes: [String: String]) -> [String: String] {
        let row = day(date).merging(changes) { _, new in new }
        if changes["water"] != nil || changes["stopWaterTime"] != nil {
            let drinks = water().filter { $0.date == date }
            let amount = (Int(row["water"] ?? "") ?? 0) - drinks.reduce(0) { $0 + $1.amount }
            let stop = row["stopWaterTime"] ?? ""
            let time = drinks.contains { $0.time == stop } ? (unitemized[date]?.time ?? "") : stop
            unitemized[date] = amount > 0 ? (amount, time) : nil
        }
        days[date] = row
        return row
    }
    func trends() throws -> DailyTrendsData {
        let records = days.map { date, fields in fields.merging(["date":date]) { _, new in new } }
        let rows = try JSONDecoder().decode([TrendRow].self, from: JSONEncoder().encode(records))
        return try DailyTrendsData(rows: rows, flags: [:], events: events)
    }

    func water() -> [DailyEvent] { events.filter { $0.kind == .water } }
    func urine() -> [DailyEvent] { events.filter { $0.kind == .urine } }
    func add(_ event: DailyEvent) -> DailyEvent {
        guard !events.contains(where: { $0.id == event.id }) else { return event }
        refreshTrips(nil, event)
        events.append(event)
        if event.kind == .water { refreshWater(event.date) }
        return event
    }

    func update(_ original: DailyEvent, to replacement: DailyEvent) throws -> DailyEvent {
        try replace(original, with: replacement)
        return replacement
    }

    func delete(_ original: DailyEvent) throws {
        try replace(original, with: nil)
    }

    private func replace(_ original: DailyEvent, with replacement: DailyEvent?) throws {
        guard let index = events.firstIndex(of: original) else { throw DailyError.eventChanged }
        refreshTrips(original, replacement)
        events.remove(at: index)
        if let replacement { events.append(replacement) }
        guard original.kind == .water else { return }
        refreshWater(original.date)
        if let replacement, replacement.date != original.date { refreshWater(replacement.date) }
    }

    private func refreshTrips(_ old: DailyEvent?, _ new: DailyEvent?) {
        guard (old ?? new)?.kind == .urine else { return }
        var history = DailyHistory(days: days, events: events)
        try? history.replace(old, with: new)
        days = history.days
    }

    private func refreshWater(_ date: String) {
        var row = day(date)
        let drinks = water().filter { $0.date == date }
        let total = drinks.reduce(unitemized[date]?.amount ?? 0) { $0 + $1.amount }
        row["water"] = total == 0 ? "" : String(total)
        row["stopWaterTime"] = max(drinks.map(\.time).max() ?? "", unitemized[date]?.time ?? "")
        days[date] = row
    }
}

@Observable @MainActor
final class DailyStore {
    private let storage: any DailyStorage
    private let client: @MainActor () -> any DailyAPI
    private var api: (any DailyAPI)?
    var local: DailyLocal? { api as? DailyLocal }
    private var generation = 0
    private var followToday = true
    private let today: () -> String
    private var lastToday: String
    private var sample = false
    private(set) var connected = false
    private(set) var busy = false
    private(set) var draft: DailyDraft?
    private(set) var events = [DailyEvent]()
    private(set) var pending: DailyEvent?
    private(set) var checked: Date?
    private(set) var scores = [String: Reading]()
    private(set) var error: String?
    private(set) var notice: String?
    private(set) var storageIssue = false
    var dirty: Bool { draft?.changes.isEmpty == false }
    @ObservationIgnored private var autosave: Task<Void, Never>?

    private func scheduleSave() {
        autosave?.cancel()
        autosave = nil
        guard canSave else { return }
        autosave = Task { [weak self] in
            do { try await Task.sleep(for: .milliseconds(400)) }
            catch { return }
            guard let self, !Task.isCancelled else { return }
            self.autosave = nil
            await self.save()
        }
    }

    var canSave: Bool {
        dirty && !busy && draft?.validation == nil && draft?.conflicts.isEmpty == true && pending == nil
    }

    convenience init(storage: DailyDisk, today: @escaping () -> String = { DailyDate.day() }) {
        self.init(storage: storage, today: today, client: { DailyLocal(directory: storage.directory) })
    }

    init(storage: any DailyStorage, today: @escaping () -> String = { DailyDate.day() },
         client: @escaping @MainActor () -> any DailyAPI) {
        self.storage = storage
        self.client = client
        self.today = today
        self.lastToday = today()
    }

    func open(demo: Bool) async {
        guard !busy else { return }
        if sample != demo { suspend() }
        if api == nil {
            if demo {
                sample = true
                api = DailyExample()
            } else {
                do {
                    let saved = try storage.read() ?? DailyRecovery()
                    api = client()
                    pending = saved.pending
                    draft = saved.draft
                } catch {
                    storageFailure()
                    return
                }
            }
            connected = true
        }
        await refresh()
    }

    func trends() async throws -> DailyTrendsData {
        guard connected, let api else { throw DailyError.unavailable }
        let token = generation
        let result = try await api.trends()
        try Task.checkCancellation()
        guard token == generation else { throw CancellationError() }
        return result
    }

    // A date link must confirm the requested row, even when it was already selected.
    // Never fall back to editing the last loaded draft after a failed read.
    func openCheckIn(_ date: String) async -> Bool {
        guard connected, !busy, !dirty, pending == nil, let api,
              let stamp = DailyDate.date(date), DailyDate.day(stamp) == date,
              date <= today(), !Task.isCancelled else { return false }
        let loaded = await load(api, date: date)
        return loaded && draft?.date == date && error == nil && !Task.isCancelled
    }

    func refresh(select date: String? = nil) async {
        guard !busy, let api else { return }
        let today = self.today()
        if date != nil && (dirty || pending != nil) { return }
        let rollover = today != lastToday && followToday && !dirty && pending == nil
        let target = date ?? (rollover ? today : draft?.date ?? pending?.date ?? today)
        await load(api, date: target)
    }

    @discardableResult
    private func load(_ service: any DailyAPI, date: String) async -> Bool {
        let token = begin()
        defer { finish(token) }
        do {
            if let local = service as? DailyLocal {
                try await local.prepare()
                guard generation == token else { return false }
            }
            async let row = service.day(date)
            async let drinks = service.water()
            async let visits = service.urine()
            let (fields, water, urine) = try await (row, drinks, visits)
            guard generation == token, !Task.isCancelled else { return false }
            lastToday = today()
            followToday = date == lastToday
            events = water + urine
            if let pending, events.contains(where: {
                $0.id == pending.id && $0.date == pending.date && $0.time == pending.time &&
                $0.kind == pending.kind && $0.amount == pending.amount
            }) {
                self.pending = nil
                notice = "Your last entry is saved on this iPhone."
            }
            accept(fields, for: date)
            if draft?.conflicts.isEmpty == false { error = "Review the saved changes before continuing." }
            return true
        } catch { handle(error, token); return false }
    }

    func edit(_ key: String, _ value: String) {
        guard !busy, draft != nil else { return }
        draft?.edit(key, value)
        notice = nil
        persist()
        scheduleSave()
    }

    func resolve(_ key: String, keepMine: Bool) {
        guard !busy else { return }
        draft?.resolve(key, keepMine: keepMine)
        if draft?.conflicts.isEmpty == true { error = nil }
        persist()
        scheduleSave()
    }

    func discard() {
        guard !busy, let draft else { return }
        self.draft = DailyDraft(date: draft.date, fields: draft.fields)
        error = nil
        notice = nil
        persist()
    }

    @discardableResult
    func save() async -> Bool {
        guard canSave, let api, let draft else { return false }
        for key in ["sleepScore", "minutesAwake", "nightUrination", "water"] {
            if let raw = draft.changes[key], let number = Int(raw) { edit(key, String(number)) }
        }
        autosave?.cancel()
        autosave = nil
        guard let update = self.draft, !update.changes.isEmpty else { return !dirty }
        let token = begin()
        defer { finish(token) }
        do {
            let row = try await api.save(draft.date, base: update.base, changes: update.changes)
            guard generation == token else { return false }
            accept(row, for: draft.date)
            if dirty { error = "Some changes could not be confirmed. Review the saved values." }
            else if error == nil {
                notice = sample ? "Sample check-in updated." : "Check-in saved on this iPhone."
                return true
            }
        } catch DailyError.conflict(let row) {
            guard generation == token else { return false }
            accept(row, for: draft.date)
            error = "The saved check-in changed. Review the values before saving."
        } catch { handle(error, token) }
        return false
    }

    func log(_ event: DailyEvent) async {
        guard !busy, let api, let draft, pending == nil || pending == event else { return }
        let token = begin()
        defer { finish(token) }
        // Persist the id before committing. An interrupted request can then be checked or retried safely.
        pending = event
        guard persist() else { return }
        do {
            let saved = try await api.add(event)
            guard generation == token else { return }
            events.removeAll { $0.id == saved.id && $0.kind == saved.kind }
            events.append(saved)
            pending = nil
            notice = "\(saved.kind.rawValue) logged · \(saved.amount) mL at \(saved.time)"
            guard persist() else { return }
            if let night = saved.nightTripDay {
                notice = "Urine logged · Nighttime trip counted for \(night)"
            }
            if (saved.kind == .water && draft.date == saved.date) || saved.nightTripDay == draft.date {
                let row = try await api.day(draft.date)
                guard generation == token else { return }
                accept(row, for: draft.date)
            }
        } catch { handle(error, token) }
    }

    func clearPending() {
        guard !busy else { return }
        pending = nil
        error = nil
        persist()
        scheduleSave()
    }

    @discardableResult
    func update(_ original: DailyEvent, to replacement: DailyEvent) async -> Bool {
        guard replacement.id == original.id, replacement.kind == original.kind,
              let date = DailyDate.date(replacement.date), DailyDate.day(date) == replacement.date else {
            error = DailyError.rejected.localizedDescription
            return false
        }
        return await change(original, to: replacement)
    }

    @discardableResult
    func delete(_ original: DailyEvent) async -> Bool {
        await change(original, to: nil)
    }

    // An edit or deletion must never be retried as a new log. Re-read the
    // selected day and both histories, even if a mutation receipt was lost.
    private func change(_ original: DailyEvent, to replacement: DailyEvent?) async -> Bool {
        guard !busy, pending == nil, let api, let day = draft?.date else { return false }
        guard events.contains(original) else {
            error = DailyError.eventChanged.localizedDescription
            return false
        }
        let token = begin()
        defer { finish(token) }
        var failure: DailyError?
        do {
            if let replacement {
                _ = try await api.update(original, to: replacement)
            } else {
                try await api.delete(original)
            }
        } catch let issue as DailyError {
            switch issue {
            case .unavailable, .invalidResponse, .eventChanged: failure = issue
            default: handle(issue, token); return false
            }
        } catch {
            handle(error, token)
            return false
        }
        guard generation == token else { return false }
        let loaded = await load(api, date: day)
        guard generation == token else { return false }
        guard loaded else {
            if failure == nil {
                error = "Your change was saved. Refresh Daily to reload the totals."
                return true
            }
            return false
        }
        let current = events.first { $0.kind == original.kind && $0.id == original.id }
        let confirmed: Bool
        if let replacement {
            confirmed = current?.sameDetails(as: replacement) == true
        } else {
            confirmed = current == nil
        }
        guard confirmed, failure != .eventChanged else {
            error = (failure ?? .eventChanged).localizedDescription
            return false
        }
        if let replacement, replacement.date != original.date {
            let tracking = DailyDate.trackingDay(replacement.date, time: replacement.time)
            let detail = replacement.kind == .urine && tracking != replacement.date
                ? " Counts toward \(tracking)." : ""
            notice = "\(original.kind.rawValue) entry moved to \(replacement.date) at \(replacement.time).\(detail)"
        } else {
            let action = replacement == nil ? "deleted" : "updated"
            notice = "\(original.kind.rawValue) entry \(action)."
        }
        return true
    }

    private func accept(_ fields: [String: String], for date: String) {
        if draft?.date == date { draft?.refresh(fields) }
        else { draft = DailyDraft(date: date, fields: fields) }
        if let score = Int(fields["sleepScore"] ?? ""), (0...100).contains(score), let stamp = DailyDate.date(date) {
            scores[date] = Reading(id: scores[date]?.id ?? UUID(), metric: .sleepScore,
                                   date: DailyDate.calendar.startOfDay(for: stamp), value: Double(score))
        } else { scores[date] = nil }
        checked = .now
        persist()
    }

    @discardableResult
    private func persist() -> Bool {
        guard !sample else { return true }
        do {
            try storage.persist(DailyRecovery(draft: dirty ? draft : nil, pending: pending))
            if storageIssue { storageIssue = false; error = nil }
            return true
        } catch { storageFailure(); return false }
    }

    private func storageFailure() {
        storageIssue = true
        error = "Couldn’t access the protected Daily data. Unlock your phone and check storage before retrying."
    }

    private func begin() -> Int {
        busy = true
        notice = nil
        error = nil
        return generation
    }

    private func finish(_ token: Int) {
        guard generation == token else { return }
        busy = false
        if error == nil && dirty { scheduleSave() }
    }

    private func handle(_ issue: Error, _ token: Int) {
        guard generation == token, !(issue is CancellationError) else { return }
        if let problem = issue as? DailyError { error = problem.localizedDescription }
        else { storageFailure() }
    }

    func suspend() {
        autosave?.cancel()
        autosave = nil
        local?.suspend()
        generation += 1
        busy = false
        sample = false
        connected = false
        storageIssue = false
        followToday = true
        api = nil
        draft = nil
        events = []
        pending = nil
        scores = [:]
        checked = nil
        notice = nil
        error = nil
    }

    func erase() throws {
        guard !sample else { suspend(); return }
        guard !busy else { throw DailyError.unavailable }
        do { try storage.remove(); suspend() }
        catch { storageFailure(); throw error }
    }
}
