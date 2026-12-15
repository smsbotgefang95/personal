import Foundation

enum HistoryError: LocalizedError, Equatable {
    case conflict, unconfirmed, invalid(String)

    var errorDescription: String? {
        switch self {
        case .conflict: "This entry or activity changed elsewhere. Refresh and review the latest version before editing."
        case .unconfirmed: "The server may have saved this change. Refresh to check your history before trying again."
        case .invalid(let message): message
        }
    }
}

// A day in Time Analysis follows the Eastern calendar, even while traveling.
enum HistoryClock {
    static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/New_York")!
        return calendar
    }()

    static func key(_ date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    static func bounds(_ date: Date) -> DateInterval {
        calendar.dateInterval(of: .day, for: date)!
    }
}

struct HistoryEntry: Identifiable, Equatable {
    let id: String
    let version: String
    let task: TrackerTask
    let start: Date
    let stop: Date
}

extension HistoryEntry: Decodable {
    private enum CodingKeys: String, CodingKey { case id, version, start, stop }
    init(from decoder: Decoder) throws {
        let fields = try decoder.container(keyedBy: CodingKeys.self)
        id = try fields.decode(String.self, forKey: .id)
        version = try fields.decode(String.self, forKey: .version)
        task = try TrackerTask(from: decoder)
        start = try fields.decode(Date.self, forKey: .start)
        stop = try fields.decode(Date.self, forKey: .stop)
        guard !id.isEmpty, !version.isEmpty else { throw TrackerError.invalidResponse }
    }
}

struct HistoryDay: Equatable {
    let day: String
    let entries: [HistoryEntry]
    let activeStart: Date?
    let total: TimeInterval

    init(date: Date, entries: [HistoryEntry], activeStart: Date?) {
        let bounds = HistoryClock.bounds(date)
        day = HistoryClock.key(date)
        self.activeStart = activeStart
        self.entries = entries.filter { $0.start < bounds.end && $0.stop > bounds.start }
            .sorted { $0.start == $1.start ? $0.id < $1.id : $0.start > $1.start }
        // Show the original interval in the editor, but count only this day's portion.
        total = self.entries.reduce(0) { sum, entry in
            sum + max(0, min(bounds.end, entry.stop).timeIntervalSince(max(bounds.start, entry.start)))
        }
    }

    // DatePicker edits minutes, but a real timer can stop between seconds.
    // Offer an exact boundary without ever silently moving an endpoint.
    func nearbyTimes(for draft: HistoryDraft) -> (start: Date?, stop: Date?) {
        func close(to target: Date, in choices: [Date]) -> Date? {
            let closest = choices.min { abs($0.timeIntervalSince(target)) < abs($1.timeIntervalSince(target)) }
            guard let closest, closest != target, abs(closest.timeIntervalSince(target)) < 60 else { return nil }
            return closest
        }
        let others = entries.filter { $0.id != draft.id }
        let ends = others.filter { $0.start < draft.start && $0.stop < draft.stop }.map(\.stop)
        var starts = others.filter { $0.start > draft.start && $0.stop > draft.stop }.map(\.start)
        if let activeStart, activeStart > draft.start { starts.append(activeStart) }
        return (close(to: draft.start, in: ends), close(to: draft.stop, in: starts))
    }

    static func decode(_ data: Data, for date: Date) throws -> Self {
        struct Response: Decodable {
            let ok: Bool
            let day: String
            let entries: [HistoryEntry]
            let activeStart: Date?
        }
        let decoder = JSONDecoder()
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            guard let date = iso.date(from: text) ?? (try? Date(text, strategy: .iso8601)) else {
                throw TrackerError.invalidResponse
            }
            return date
        }
        guard let value = try? decoder.decode(Response.self, from: data),
              value.ok, value.day == HistoryClock.key(date),
              Set(value.entries.map(\.id)).count == value.entries.count else { throw TrackerError.invalidResponse }
        return Self(date: date, entries: value.entries, activeStart: value.activeStart)
    }
}

struct HistoryDraft: Identifiable {
    let id: String
    let original: HistoryEntry?
    var task: TrackerTask?
    var start: Date
    var stop: Date

    init(entry: HistoryEntry) {
        id = entry.id
        original = entry
        task = entry.task
        start = entry.start
        stop = entry.stop
    }

    init(day: Date, history: HistoryDay) {
        // Keep the same ID throughout retries, including a lost response.
        id = "manual-" + UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "")
        original = nil
        let bounds = HistoryClock.bounds(day)
        let now = Date()
        let cutoff = min(bounds.end, now, history.activeStart ?? now)
        var end = cutoff == now ? HistoryClock.calendar.dateInterval(of: .minute, for: now)!.start : cutoff
        // Suggest the most recent free quarter-hour, shortened to fit a gap.
        for entry in history.entries where entry.start < end {
            if end.timeIntervalSince(entry.stop) >= 60 { break }
            end = entry.start
        }
        stop = max(bounds.start, end)
        let prior = history.entries.filter { $0.stop <= end }.map(\.stop).max() ?? bounds.start
        start = max(bounds.start, prior, stop.addingTimeInterval(-900))
    }

    var hasChanges: Bool {
        guard let original else { return task != nil }
        return task?.id != original.task.id || start != original.start || stop != original.stop
    }

    var intervalError: String? {
        if stop <= start { return "End time must be after start time." }
        if stop > .now { return "Choose an end time that has already passed." }
        return nil
    }

    func validation(in history: HistoryDay) -> String? {
        validation(entries: history.entries, activeStart: history.activeStart)
    }

    func validation(entries: [HistoryEntry], activeStart: Date?) -> String? {
        guard task != nil else { return "Choose an activity." }
        if let intervalError { return intervalError }
        // Existing overlaps can be repaired without forcing neighboring edits.
        func increasesOverlap(_ begin: Date, _ end: Date) -> Bool {
            let overlap = min(stop, end).timeIntervalSince(max(start, begin))
            guard overlap > 0 else { return false }
            guard let original else { return true }
            return overlap > min(original.stop, end).timeIntervalSince(max(original.start, begin))
        }
        if let active = activeStart, increasesOverlap(active, .distantFuture) {
            return "This overlaps the running timer. Choose an earlier end time."
        }
        for row in entries where row.id != id && increasesOverlap(row.start, row.stop) {
            return "This overlaps \(row.task.taskName). Adjust the start or end time."
        }
        return nil
    }
}

struct HistoryCommand: Encodable {
    let action, day, id, start, stop: String
    let version, listId, taskId: String?

    init(_ draft: HistoryDraft, day: Date) throws {
        guard let task = draft.task else { throw HistoryError.invalid("Choose an activity.") }
        if let issue = draft.intervalError { throw HistoryError.invalid(issue) }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        action = draft.original == nil ? "add" : "edit"
        self.day = HistoryClock.key(day)
        id = draft.id
        start = iso.string(from: draft.start)
        stop = iso.string(from: draft.stop)
        version = draft.original?.version
        // A time correction must leave historical task metadata intact.
        let reassign = task.id != draft.original?.task.id
        listId = reassign ? task.listId : nil
        taskId = reassign ? task.taskId : nil
    }
}
