import Foundation

struct TrackerTask: Decodable, Identifiable, Hashable {
    let listId: String
    let taskId: String
    let taskName: String
    let listName: String

    var dueDate: String? = nil
    var done: Bool? = nil

    var id: String { listId + "|||" + taskId }
    // History and running timers omit schedule metadata. Preserve their task identity.
    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.listId == rhs.listId && lhs.taskId == rhs.taskId &&
        lhs.taskName == rhs.taskName && lhs.listName == rhs.listName
    }

    func hash(into hasher: inout Hasher) {
        hasher.combine(listId)
        hasher.combine(taskId)
        hasher.combine(taskName)
        hasher.combine(listName)
    }

    var sortName: String {
        String(taskName.drop(while: { !$0.isLetter && !$0.isNumber }))
    }
}

struct RunningTimer: Decodable {
    let task: TrackerTask
    let start: Date
    var taskName: String { task.taskName }
    var listName: String { task.listName }
    var key: String { task.id }

    init(task: TrackerTask, start: Date) {
        self.task = task
        self.start = start
    }

    private enum CodingKeys: String, CodingKey { case start }
    init(from decoder: Decoder) throws {
        task = try TrackerTask(from: decoder)
        let values = try decoder.container(keyedBy: CodingKeys.self)
        let text = try values.decode(String.self, forKey: .start)
        guard let date = (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
                ?? (try? Date(text, strategy: .iso8601)) else {
            throw TrackerError.invalidResponse
        }
        start = date
    }
}

struct TrackerSnapshot: Decodable {
    var message: String?
    let ok: Bool
    let revision: String
    let activeEntry: RunningTimer?
    let tasks: [TrackerTask]
    let recentTasks: [TrackerTask]

    static func decode(_ data: Data, conflict: Bool) throws -> Self {
        guard let result = try? JSONDecoder().decode(Self.self, from: data),
              result.ok == !conflict, !result.revision.isEmpty,
              result.tasks.allSatisfy({ !$0.listId.isEmpty && !$0.taskId.isEmpty && !$0.taskName.isEmpty }),
              Set(result.tasks.map(\.id)).count == result.tasks.count else {
            throw TrackerError.invalidResponse
        }
        return result
    }
}

// Only the server closes the prior interval, chooses timestamps and creates entries.
struct TrackerCommand: Encodable {
    let action: String
    let revision: String
    let taskId: String?
    let listId: String?

    init(switchTo task: TrackerTask?, revision: String) {
        self.action = task == nil ? "stop" : "switch"
        self.revision = revision
        self.taskId = task?.taskId
        self.listId = task?.listId
    }
}

extension TrackerSnapshot {
    static let demo: Self = {
        func sample(_ id: String, _ name: String, work: Bool = false) -> TrackerTask {
            TrackerTask(listId: work ? "work" : "personal", taskId: id, taskName: name,
                        listName: work ? "Business" : "Personal")
        }
        let items = [
            sample("planning", "📋 Planning", work: true),
            sample("read", "📚 Reading"),
            sample("exercise", "🏃 Exercise"),
            sample("ai", "💻 AI Agent", work: true),
            sample("driving", "🚙 Driving"),
            sample("calls", "📞 Client calls", work: true),
            sample("family", "🏡 Family time"),
            sample("groceries", "🛒 Grocery shopping"),
            sample("lunch", "🥗 Lunch"),
            sample("email", "✉️ Email", work: true),
            sample("sleep", "🛏️ Sleep")
        ]
        return Self(ok: true, revision: "demo", activeEntry: nil, tasks: items,
                    recentTasks: Array(items[3...6]))
    }()
}

enum DueFilter: String, CaseIterable {
    case overdue = "Overdue", today = "Due today", tomorrow = "Due tomorrow", all = "Due all"
}

struct DueTasks {
    let today: String
    let tomorrow: String
    let selection: DueFilter

    init(_ selection: DueFilter, now: Date = Date()) {
        self.selection = selection
        today = HistoryClock.key(now)
        tomorrow = HistoryClock.key(HistoryClock.bounds(now).end)
    }

    func bucket(_ task: TrackerTask) -> DueFilter? {
        guard task.done != true, let due = task.dueDate, !due.isEmpty else { return nil }
        if due < today { return .overdue }
        if due == today { return .today }
        if due == tomorrow { return .tomorrow }
        return nil
    }

    func includes(_ task: TrackerTask) -> Bool {
        selection == .all ? task.done != true : bucket(task) == selection
    }

    // Recent reflects tracking history. Specific date filters still require open tasks.
    func includesRecent(_ task: TrackerTask) -> Bool {
        selection == .all || includes(task)
    }

    func counts(_ tasks: [TrackerTask]) -> [DueFilter: Int] {
        var result = [DueFilter: Int]()
        for task in tasks where task.done != true {
            result[.all, default: 0] += 1
            if let group = bucket(task) { result[group, default: 0] += 1 }
        }
        return result
    }
}
