import Foundation

// Only these display fields cross the app/extension boundary. The private key,
// full catalog, notes and history stay out of the group container.
struct TrackerShortcut: Codable, Hashable, Identifiable {
    let id: String
    let taskName: String
    let listName: String
    let isFavorite: Bool
}

struct TrackerSurface: Codable, Equatable {
    let updatedAt: Date
    let revision: String
    let active: TrackerShortcut?
    let start: Date?
    let shortcuts: [TrackerShortcut]
    let notice: String?
    let isDemo: Bool

    static let freshness: TimeInterval = 15 * 60

    func needsUpdate(from previous: Self?) -> Bool {
        guard let previous else { return true }
        return revision != previous.revision || start != previous.start || active != previous.active
            || shortcuts != previous.shortcuts || notice != previous.notice || isDemo != previous.isDemo
            || updatedAt.timeIntervalSince(previous.updatedAt) >= Self.freshness / 3
    }

    static let sample = TrackerSurface(
        updatedAt: .now, revision: "preview", active: nil, start: nil,
        shortcuts: [
            TrackerShortcut(id: "1", taskName: "Planning", listName: "Business", isFavorite: true),
            TrackerShortcut(id: "2", taskName: "Reading", listName: "Personal", isFavorite: true),
            TrackerShortcut(id: "3", taskName: "Exercise", listName: "Personal", isFavorite: true),
            TrackerShortcut(id: "4", taskName: "Lunch", listName: "Personal", isFavorite: false)
        ], notice: nil, isDemo: false)
}

#if os(iOS)
import ActivityKit

enum TrackerLinks {
    // Navigation only. Neither a URL nor a notification can issue a command.
    static let switchTask = URL(string: "hhh-timetracker://switch")!
}

struct TimerAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        let task: TrackerShortcut
        let start: Date
        let revision: String
        let next: TrackerShortcut?
        let isDemo: Bool
        let notice: String?
    }
}

enum TrackerSurfaceCache {
    static let kind = "TimeTrackerQuickTimer"
    private static var file: URL? {
        FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: "group.com.homehomehooray.personal.TimeTracker"
        )?.appendingPathComponent("timer-display-v1.json")
    }

    static func read() -> TrackerSurface? {
        guard let file, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(TrackerSurface.self, from: data)
    }

    #if !TRACKER_WIDGET
    static func write(_ state: TrackerSurface?) throws {
        guard let file else { throw CocoaError(.fileNoSuchFile) }
        if let state {
            try JSONEncoder().encode(state).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } else if FileManager.default.fileExists(atPath: file.path) {
            try FileManager.default.removeItem(at: file)
        }
    }
    #endif
}
#endif
