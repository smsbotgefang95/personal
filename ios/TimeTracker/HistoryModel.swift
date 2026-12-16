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
    let bounds: DateInterval
    let entries: [HistoryEntry]
    let activeStart: Date?

    init(date: Date, entries: [HistoryEntry], activeStart: Date?) {
        let bounds = HistoryClock.bounds(date)
        day = HistoryClock.key(date)
        self.bounds = bounds
        self.activeStart = activeStart
        self.entries = entries.filter { $0.start < $0.stop && $0.start < bounds.end && $0.stop > bounds.start }
            .sorted { $0.start == $1.start ? $0.id < $1.id : $0.start > $1.start }
    }

    // Sweep the endpoints once. The editor still uses the full, original intervals.
    func review(at now: Date) -> HistoryReview {
        let elapsed = DateInterval(start: bounds.start, end: min(bounds.end, max(bounds.start, now)))
        struct Event {
            let time: Date
            let id: String? // nil is the running timer
            let starts: Bool
        }
        var events: [Event] = []
        func include(_ id: String?, _ start: Date, _ stop: Date) {
            let left = max(elapsed.start, start)
            let right = min(elapsed.end, stop)
            guard left < right else { return }
            events.append(Event(time: left, id: id, starts: true))
            events.append(Event(time: right, id: id, starts: false))
        }
        for entry in entries { include(entry.id, entry.start, entry.stop) }
        if let activeStart { include(nil, activeStart, elapsed.end) }
        // Stop before start at a shared endpoint so a timer switch is never a conflict.
        events.sort { $0.time == $1.time ? !$0.starts && $1.starts : $0.time < $1.time }

        var open: Set<String?> = []
        var conflicts: Set<String?> = []
        var gaps: [DateInterval] = []
        var overlaps: [DateInterval] = []
        var gapStart = elapsed.start
        var overlapStart = elapsed.start
        for event in events {
            if event.starts {
                if open.isEmpty && gapStart < event.time {
                    gaps.append(DateInterval(start: gapStart, end: event.time))
                }
                open.insert(event.id)
                if open.count == 2 {
                    overlapStart = event.time
                    conflicts.formUnion(open)
                } else if open.count > 2 {
                    conflicts.insert(event.id)
                }
            } else {
                open.remove(event.id)
                if open.isEmpty { gapStart = event.time }
                if open.count == 1 {
                    overlaps.append(DateInterval(start: overlapStart, end: event.time))
                }
            }
        }
        if gapStart < elapsed.end { gaps.append(DateInterval(start: gapStart, end: elapsed.end)) }
        return HistoryReview(bounds: elapsed, isToday: now >= bounds.start && now < bounds.end,
                             gaps: gaps, overlaps: overlaps,
                             overlappingIDs: Set(conflicts.compactMap { $0 }),
                             runningIncluded: elapsed.duration > 0 && (activeStart ?? .distantFuture) < elapsed.end,
                             runningOverlaps: conflicts.contains(nil))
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

struct HistoryReview {
    let bounds: DateInterval
    let isToday: Bool
    let gaps: [DateInterval]
    let overlaps: [DateInterval]
    let overlappingIDs: Set<String>
    let runningIncluded: Bool
    let runningOverlaps: Bool

    var untracked: TimeInterval { gaps.reduce(0) { $0 + $1.duration } }
    var tracked: TimeInterval { bounds.duration - untracked }
    var overlap: TimeInterval { overlaps.reduce(0) { $0 + $1.duration } }

    // The toolbar + suggests a quarter-hour. A tapped gap uses its full range.
    var suggestedGap: DateInterval? {
        guard let gap = gaps.last(where: { $0.duration >= 60 }) ?? gaps.last else { return nil }
        var end = gap.end
        if isToday && end == bounds.end && gap.duration >= 60 {
            end = HistoryClock.calendar.dateInterval(of: .minute, for: end)!.start
        }
        return DateInterval(start: max(gap.start, end.addingTimeInterval(-900)), end: end)
    }
}

struct HistoryDraft: Identifiable {
    let id: String
    let original: HistoryEntry?
    private let initialTimes: DateInterval
    var task: TrackerTask?
    var start: Date
    var stop: Date

    init(entry: HistoryEntry) {
        id = entry.id
        original = entry
        initialTimes = DateInterval(start: entry.start, end: entry.stop)
        task = entry.task
        start = entry.start
        stop = entry.stop
    }

    init(gap: DateInterval) {
        // Keep the same ID throughout retries, including a lost response.
        id = "manual-" + UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "")
        original = nil
        initialTimes = gap
        start = gap.start
        stop = gap.end
    }

    // Pickers show minutes. Returning to the initial minute must rejoin the
    // neighboring entry exactly, including its seconds and milliseconds.
    mutating func setMinute(_ date: Date, for path: WritableKeyPath<HistoryDraft, Date>) {
        let calendar = HistoryClock.calendar
        let minute = calendar.dateInterval(of: .minute, for: date)!
        let exact = path == \HistoryDraft.start ? initialTimes.start : initialTimes.end
        self[keyPath: path] = exact >= minute.start && exact < minute.end ? exact : minute.start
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
