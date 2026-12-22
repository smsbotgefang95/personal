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

    private var loseCreationReply = false
    func dropNextCreationReply() { loseCreationReply = true }
    func createTask(key: String, task: TrackerTask, revision: String) async throws -> String {
        let saved = try await api.createTask(key: key, task: task, revision: revision)
        if loseCreationReply {
            loseCreationReply = false
            throw TrackerError.unavailable
        }
        return saved
    }

    func history(key: String, date: Date, command: HistoryCommand?) async throws -> HistoryDay {
        let day = try await api.history(key: key, date: date, command: command)
        if lost, command != nil {
            lost = false
            throw TrackerError.unavailable
        }
        return day
    }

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
    static func testHistoryCalendar() throws {
        let sample = TrackerSnapshot.demo.tasks[0]
        let spring = try Date("2024-03-10T12:00:00Z", strategy: .iso8601)
        let fall = try Date("2024-11-03T12:00:00Z", strategy: .iso8601)
        precondition(HistoryClock.bounds(spring).duration == 23 * 3600)
        precondition(HistoryClock.bounds(fall).duration == 25 * 3600)
        let midnight = HistoryClock.bounds(spring).start
        let overnight = HistoryEntry(id: "overnight", version: "1", task: sample,
                                     start: midnight.addingTimeInterval(-3600), stop: midnight.addingTimeInterval(1800))
        let day = HistoryDay(date: spring, entries: [overnight], activeStart: midnight.addingTimeInterval(3600))
        precondition(day.day == "2024-03-10" && day.entries[0].start == overnight.start)
        precondition(day.review(at: midnight.addingTimeInterval(3600)).tracked == 1800)
        let prior = HistoryDay(date: overnight.start, entries: [overnight], activeStart: nil)
        precondition(prior.day == "2024-03-09")
        let shortDay = day.review(at: fall)
        precondition(shortDay.tracked == 23 * 3600 - 1800 && shortDay.untracked == 1800)
        precondition(shortDay.gaps == [DateInterval(start: overnight.stop, end: day.activeStart!)])
        precondition(shortDay.runningIncluded && !shortDay.runningOverlaps)
        precondition(prior.review(at: fall).tracked == 3600)
        var draft = HistoryDraft(gap: shortDay.suggestedGap!)
        draft.task = sample
        precondition(draft.start == midnight.addingTimeInterval(2700) && draft.stop == day.activeStart)
        precondition(draft.validation(in: day) == nil)
        draft.stop.addTimeInterval(1)
        precondition(draft.validation(in: day) != nil)
        precondition(day.nearbyTimes(for: draft).stop == day.activeStart)
        draft.stop = day.activeStart!
        draft.start = overnight.stop.addingTimeInterval(-1)
        precondition(draft.validation(in: day) != nil)
        precondition(day.nearbyTimes(for: draft).start == overnight.stop)
        draft.start = overnight.stop
        precondition(draft.validation(in: day) == nil)
        precondition(day.nearbyTimes(for: draft).start == nil)
        draft.start = draft.stop
        precondition(draft.validation(in: day) != nil)
        draft.stop = Date().addingTimeInterval(86400)
        precondition(draft.validation(in: day) != nil)
    }

    static func testDailyReview() throws {
        let midnight = try Date("2024-02-01T05:00:00Z", strategy: .iso8601)
        let task = TrackerSnapshot.demo.tasks[0]
        func time(_ seconds: TimeInterval) -> Date { midnight.addingTimeInterval(seconds) }
        func entry(_ id: String, _ start: TimeInterval, _ end: TimeInterval) -> HistoryEntry {
            HistoryEntry(id: id, version: "1", task: task, start: time(start), stop: time(end))
        }

        // Ignore future time, count a triple overlap once and leave touching entries unflagged.
        let day = HistoryDay(date: midnight, entries: [
            entry("nested", 2100, 2700), entry("outer", 1200, 4200), entry("touching", 0, 1200),
            entry("inner", 1800, 3300), entry("running conflict", 4800, 5400), entry("future", 7000, 8000)
        ], activeStart: time(5100))
        let review = day.review(at: time(6000))
        precondition(review.bounds == DateInterval(start: midnight, end: time(6000)))
        precondition(review.tracked == 5400 && review.untracked == 600 && review.overlap == 1800)
        precondition(review.overlappingIDs == ["inner", "nested", "outer", "running conflict"])
        precondition(review.runningIncluded && review.runningOverlaps)
        precondition(review.gaps == [DateInterval(start: time(4200), end: time(4800))])
        let earlier = day.review(at: time(1200))
        precondition(earlier.tracked == 1200 && earlier.gaps.isEmpty && !earlier.runningIncluded)
        precondition(earlier.overlap == 0 && earlier.overlappingIDs.isEmpty)

        let running = HistoryDay(date: midnight, entries: [], activeStart: time(-60))
        let full = running.review(at: time(90000))
        precondition(full.tracked == 86400 && full.untracked == 0 && full.gaps.isEmpty)
        precondition(full.suggestedGap == nil && !full.isToday && review.isToday)
        precondition(running.review(at: midnight).bounds.duration == 0)

        // A partial-minute gap preserves the exact timestamps of both neighbors.
        let left = entry("left", 30, 66.125)
        let right = entry("right", 70.625, 120)
        let partial = HistoryDay(date: midnight, entries: [left, right], activeStart: nil)
        let gaps = partial.review(at: time(180)).gaps
        precondition(gaps == [DateInterval(start: midnight, end: left.start),
                              DateInterval(start: left.stop, end: right.start),
                              DateInterval(start: right.stop, end: time(180))])
        var fill = HistoryDraft(gap: gaps[1])
        precondition(fill.original == nil && fill.task == nil && fill.id.hasPrefix("manual-"))
        precondition(fill.start == left.stop && fill.stop == right.start && !fill.hasChanges)
        fill.setMinute(time(143), for: \.stop)
        precondition(fill.stop == time(120))
        fill.setMinute(time(60), for: \.stop)
        precondition(fill.stop == right.start)
        fill.task = task
        precondition(fill.hasChanges && fill.validation(in: partial) == nil)
        let command = try HistoryCommand(fill, day: midnight)
        precondition(command.start == "2024-02-01T05:01:06.125Z" && command.stop == "2024-02-01T05:01:10.625Z")
        let filled = HistoryDay(date: midnight, entries: [left, right, entry(fill.id, 66.125, 70.625)], activeStart: nil)
        let repaired = filled.review(at: time(180))
        precondition(repaired.gaps == [gaps[0], gaps[2]] && repaired.overlap == 0)
        print("Daily review passed clipped coverage, nested overlaps, running timers and precise gap fills")
    }

    @MainActor private static func testHistory(_ phone: TrackerStore, transport: TestTransport,
                                       first: TrackerTask, second: TrackerTask) async throws {
        let originalDate = try Date("2024-11-03T05:30:27.123Z", strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))
        let empty = try await phone.loadHistory(for: originalDate)
        precondition(empty.day == "2024-11-03" && empty.entries.isEmpty)
        let before = empty.review(at: .now)
        precondition(before.tracked == 0 && before.untracked == 25 * 3600 && before.gaps == [before.bounds])
        // Choose part of the empty day spanning both 1:30 AMs on fall-back Sunday.
        var add = HistoryDraft(gap: before.gaps[0])
        add.task = first
        add.start = originalDate
        add.stop = originalDate.addingTimeInterval(3600)
        let previous = phone.historyRevision
        await transport.dropNextReply()
        do {
            _ = try await phone.saveHistory(add, for: originalDate)
            fatalError("Lost reply was reported as a confirmed save")
        } catch HistoryError.unconfirmed {}
        let recovered = try await phone.loadHistory(for: originalDate)
        precondition(recovered.entries.count == 1 && previous != phone.historyRevision)
        precondition(recovered.entries[0].task == first && recovered.entries[0].id == add.id)
        let filled = recovered.review(at: .now)
        precondition(filled.tracked == 3600 && filled.untracked == 24 * 3600 && filled.overlap == 0)
        precondition(filled.gaps == [DateInterval(start: before.bounds.start, end: recovered.entries[0].start),
                                     DateInterval(start: recovered.entries[0].stop, end: before.bounds.end)])
        let retry = try await phone.saveHistory(add, for: originalDate)
        precondition(retry == recovered)
        let unchanged = HistoryDraft(entry: recovered.entries[0])
        precondition(!unchanged.hasChanges)
        var edit = unchanged
        edit.stop.addTimeInterval(-600)
        let timeOnly = try HistoryCommand(edit, day: originalDate)
        precondition(timeOnly.taskId == nil && timeOnly.listId == nil && timeOnly.start == "2024-11-03T05:30:27.123Z")
        let edited = try await phone.saveHistory(edit, for: originalDate)
        precondition(edited.review(at: .now).tracked == 3000 && edited.entries[0].version != unchanged.original!.version)
        do {
            _ = try await phone.saveHistory(edit, for: originalDate)
            fatalError("Stale draft was accepted")
        } catch HistoryError.conflict {}
        var move = HistoryDraft(entry: edited.entries[0])
        move.task = second
        move.start.addTimeInterval(86400)
        move.stop.addTimeInterval(86400)
        let after = try await phone.saveHistory(move, for: originalDate)
        let destination = try await phone.loadHistory(for: move.start)
        precondition(after.entries.isEmpty && destination.entries.count == 1)
        precondition(after.review(at: .now).gaps == before.gaps)
        precondition(destination.review(at: .now).tracked == 3000)
        precondition(destination.entries[0].id == add.id && destination.entries[0].task == second)
        var duplicate = HistoryDraft(gap: destination.review(at: .now).suggestedGap!)
        duplicate.task = first
        duplicate.start = move.start
        duplicate.stop = move.stop
        do {
            _ = try await phone.saveHistory(duplicate, for: move.start)
            fatalError("Overlap was accepted")
        } catch HistoryError.invalid(let message) { precondition(message.contains("overlap")) }
        precondition(phone.canTrack && phone.active == nil)
        print("History passed Eastern day boundaries, lost replies, retries, stale edits, reassignment, moves and overlap checks")
    }

    @MainActor static func finish(_ store: TrackerStore) async throws {
        for _ in 0..<500 {
            if !store.isSaving { return }
            try await Task.sleep(for: .milliseconds(10))
        }
        fatalError("Timer save did not finish")
    }

    @MainActor private static func testTaskCreation(_ mac: TrackerStore, other: TrackerStore,
                                                     transport: TestTransport) async throws {
        mac.preview()
        let practice = try await mac.addTask(name: "Practice", listID: "personal", dueDate: nil, start: false)
        precondition(mac.tasks.contains(practice.task) && mac.active == nil)
        let demo = try await mac.addTask(name: "Practice", listID: "work", dueDate: nil, start: true)
        precondition(mac.active?.task == demo.task && demo.task.id != practice.task.id)
        try mac.disconnect()
        await mac.connect("test-key")
        precondition(mac.canTrack && mac.search("Practice").isEmpty)

        for (name, list, expected) in [
            (" \n ", "Personal", AddTaskError.missingName),
            (String(repeating: "x", count: 241), "Personal", .longName),
            ("Missing list", "missing", .missingList),
            (" READ ", "Personal", .duplicate)
        ] {
            do {
                _ = try await mac.addTask(name: name, listID: list, dueDate: nil, start: true)
                fatalError("Accepted invalid task")
            } catch let error as AddTaskError { precondition(error == expected) }
        }

        mac.start(mac.search("Business Read")[0])
        try await finish(mac)
        await other.connect("test-key")
        precondition(other.canTrack && other.active?.start == mac.active?.start)
        let running = mac.active!
        let timerDisplay = mac.display
        let before = try await mac.loadHistory(for: running.start)
        let revision = mac.historyRevision
        let date = try Date("2031-03-10T03:30:00Z", strategy: .iso8601)
        let saved = try await mac.addTask(name: "  🪴 Water plants  ", listID: "Personal", dueDate: date, start: false)
        precondition(saved.notice == nil && saved.task.taskName == "🪴 Water plants" && saved.task.listId == "Personal")
        precondition(mac.tasks.first { $0.id == saved.task.id }?.dueDate == "2031-03-09")
        precondition(mac.historyRevision == revision && mac.active?.key == running.key && mac.active?.start == running.start)
        precondition(mac.display?.active == timerDisplay?.active && mac.display?.start == timerDisplay?.start)
        precondition(mac.display?.shortcuts == timerDisplay?.shortcuts)
        let after = try await mac.loadHistory(for: running.start)
        precondition(after == before)

        // A second client still has the old catalog. The server must reject its duplicate.
        do {
            _ = try await other.addTask(name: "water  PLANTS", listID: "Personal", dueDate: nil, start: true)
            fatalError("Accepted duplicate from a stale client")
        } catch AddTaskError.duplicate {}
        await other.refresh()
        precondition(other.search("water") == [saved.task] && other.active?.start == running.start)
        precondition(other.search("water").first?.dueDate == "2031-03-09")

        let started = try await mac.addTask(name: "Review schedule", listID: "Business", dueDate: nil, start: true)
        precondition(started.notice == nil && mac.active?.key == started.task.id)
        precondition(mac.tasks.contains(started.task) && mac.historyRevision != revision)
        let switchedAt = mac.active!.start
        precondition(mac.display?.active?.taskName == started.task.taskName && mac.display?.start == switchedAt)
        precondition(mac.display?.revision == mac.historyRevision && mac.display?.notice == nil)
        // The second client can still save its new task but must not displace the newer timer.
        let stale = try await other.addTask(name: "Return call", listID: "Personal", dueDate: nil, start: true)
        precondition(stale.notice != nil)
        await mac.refresh()
        precondition(mac.tasks.contains(stale.task) && mac.active?.key == started.task.id && mac.active?.start == switchedAt)

        await transport.dropNextCreationReply()
        do {
            _ = try await mac.addTask(name: "Order supplies", listID: "Business", dueDate: nil, start: true)
            fatalError("Confirmed a save without a receipt")
        } catch AddTaskError.unconfirmed {}
        await mac.refresh()
        precondition(mac.search("supplies").count == 1 && mac.active?.start == switchedAt)

        await transport.dropNextReply()
        let lost = try await mac.addTask(name: "Write notes", listID: "Personal", dueDate: nil, start: true)
        precondition(lost.notice != nil)
        await mac.refresh()
        precondition(mac.active?.key == lost.task.id && mac.search("notes") == [lost.task])
        mac.stop()
        try await finish(mac)
        precondition(mac.active == nil && mac.canTrack)
        print("Shared task creation passed demo, validation, save only, switching, stale timers and lost replies")
    }

    @MainActor static func main() async throws {
        let island = IslandTaskLabel("  👩🏽‍💻  Write \n draft  ")
        precondition(island.full == "👩🏽‍💻 Write draft" && island.short == "Write draft")
        precondition(IslandTaskLabel("✏️ 计划").short == "计划")
        precondition(IslandTaskLabel("📚Read").short == "Read")
        precondition(IslandTaskLabel("🎧").short == "🎧")
        precondition(IslandTaskLabel("3D design").short == "3D design")
        precondition(IslandTaskLabel("#1 Review").short == "#1 Review")
        precondition(IslandTaskLabel("Work_A").short != IslandTaskLabel("Work_B").short)
        let date = try Date("2026-03-09T03:30:00Z", strategy: .iso8601)
        let due = DueTasks(.today, now: date)
        precondition(due.today == "2026-03-08" && due.tomorrow == "2026-03-09")
        let scheduled = ["2026-03-07", due.today, due.tomorrow, "", "2026-03-11", due.today].enumerated().map {
            TrackerTask(listId: "a", taskId: String($0.offset), taskName: "test", listName: "A",
                        dueDate: $0.element, done: $0.offset == 5)
        }
        precondition(due.counts(scheduled) == [.today: 1, .tomorrow: 1, .overdue: 1, .all: 5])
        precondition(scheduled.filter(due.includes) == [scheduled[1]])
        let all = DueTasks(.all, now: date)
        precondition(scheduled.filter(all.includesRecent) == scheduled)
        precondition(!all.includes(scheduled[5]))
        for filter in [DueFilter.overdue, .today, .tomorrow] {
            let scoped = DueTasks(filter, now: date)
            precondition(scheduled.filter(scoped.includesRecent) == scheduled.filter(scoped.includes))
        }
        let catalogBreak = TrackerTask(listId: "personal", taskId: "86a9tae9b", taskName: "🏖️ Take a break", listName: "Personal")
        let chores = ["Do laundry", "Do dishes", "See Doctor Zhu", "Organize Mac docs"].map {
            TrackerTask(listId: "personal", taskId: $0, taskName: $0, listName: "Personal")
        }
        precondition(TrackerStore.rankActivities(chores, query: "do d") == [chores[1]])
        let activities = ["Create a grocery list", "Eat out", "Treat a cavity", "🍔 Eat", "Eat at home"].map {
            TrackerTask(listId: "personal", taskId: $0, taskName: $0, listName: "Personal")
        }
        precondition(TrackerStore.rankActivities(activities, query: "eat").map(\.taskName)
                     == ["🍔 Eat", "Eat out", "Eat at home"])
        precondition(TrackerStore.rankActivities(activities, query: "pers EAT ho") == [activities[4]])
        precondition(TrackerStore.rankActivities(activities, query: "") == activities)
        let nativeBreak = TrackerTask(listId: "personal", taskId: "native-task:take-a-break", taskName: "Take  A Break", listName: "Personal")
        let workBreak = TrackerTask(listId: "work", taskId: nativeBreak.taskId, taskName: catalogBreak.taskName, listName: "Work")
        precondition(ActivityChoices([nativeBreak, catalogBreak, workBreak]).rows == [catalogBreak, workBreak])
        precondition(ActivityChoices([catalogBreak, nativeBreak]).rows == [catalogBreak])
        precondition(ActivityChoices([nativeBreak]).rows == [nativeBreak])
        let copy = TrackerTask(listId: "personal", taskId: "native-task:copy", taskName: "Take a break", listName: "Personal")
        let choices = ActivityChoices([copy, catalogBreak, nativeBreak, workBreak],
                                      active: nativeBreak.id, recent: [copy, workBreak, workBreak],
                                      favorites: [catalogBreak.id, copy.id])
        precondition(choices.rows == [nativeBreak, workBreak] && choices.recent == [workBreak])
        precondition(choices.favorites == [nativeBreak.id])
        precondition(ActivityChoices([copy, nativeBreak]).rows == ActivityChoices([nativeBreak, copy]).rows)
        if CommandLine.arguments.dropFirst().first == "--audit" {
            let snapshot = try TrackerSnapshot.decode(FileHandle.standardInput.readDataToEndOfFile(), conflict: false)
            let result = ActivityChoices(snapshot.tasks, active: snapshot.activeEntry?.key, recent: snapshot.recentTasks)
            let all = Set(snapshot.tasks.map(ActivityChoices.Key.init))
            precondition(all == Set(result.rows.map(ActivityChoices.Key.init)) && result.rows.count == all.count)
            for favorite in snapshot.tasks {
                let view = ActivityChoices(snapshot.tasks, active: snapshot.activeEntry?.key,
                                           recent: snapshot.recentTasks, favorites: [favorite.id])
                let shortcuts = view.rows.filter { view.favorites.contains($0.id) } +
                    view.recent.filter { !view.favorites.contains($0.id) }
                let ids = Set(shortcuts.map(\.id))
                let sections = shortcuts + view.rows.filter { !ids.contains($0.id) }
                precondition(sections.count == all.count && Set(sections.map(ActivityChoices.Key.init)) == all)
            }
            print("Verified", snapshot.tasks.count, "IDs across", all.count, "distinct activity choices")
            return
        }
        try testHistoryCalendar()
        try testDailyReview()
        let port = UInt16(CommandLine.arguments[1])!
        let api = TrackerTransport(endpoint: URL(string: "http://127.0.0.1:\(port)/api/time-entries/tracker")!)
        let transport = TestTransport(api)
        let keys = TestKeys()
        let name = "TestTracker." + UUID().uuidString
        let preferences = UserDefaults(suiteName: name)!
        defer { preferences.removePersistentDomain(forName: name) }
        let phone = TrackerStore(transport: transport, credentials: keys, defaults: preferences)
        if CommandLine.arguments.contains("--add-tasks") {
            let other = TrackerStore(transport: api, credentials: keys, defaults: preferences)
            try await testTaskCreation(phone, other: other, transport: transport)
            return
        }
        var widget: TrackerSurface?
        phone.onDisplayChange = { widget = $0 }
        phone.preview()
        let sampleDay = try await phone.loadHistory(for: Date().addingTimeInterval(-1800))
        var practice = HistoryDraft(entry: sampleDay.entries[0])
        practice.task = phone.favorites[0]
        let practiceDay = try await phone.saveHistory(practice, for: practice.start)
        precondition(practiceDay.entries.first { $0.id == practice.id }?.task == practice.task && keys.value == nil)
        let sample = phone.favorites[0]
        let demo = widget!
        precondition(demo.isDemo && demo.start == nil && demo.shortcuts.count == 4)
        precondition(demo.shortcuts.filter(\.isFavorite).count == 3)
        await phone.performControl(revision: demo.revision, taskID: demo.shortcuts[0].id)
        precondition(phone.active?.key == sample.id && phone.isDemo)
        precondition(widget?.start == phone.active?.start && widget?.active == demo.shortcuts[0])
        precondition(!widget!.shortcuts.contains(demo.shortcuts[0]))
        await phone.performControl(revision: demo.revision, taskID: nil) // Old button.
        precondition(phone.active?.key == sample.id)
        let next = widget!.shortcuts[0]
        await phone.performControl(revision: widget!.revision, taskID: next.id)
        precondition(widget?.active == next && widget!.shortcuts.first == demo.shortcuts[0])
        phone.toggleFavorite(sample)
        precondition(!widget!.shortcuts.contains { $0.id == demo.shortcuts[0].id && $0.isFavorite })
        await phone.performControl(revision: widget!.revision, taskID: nil)
        precondition(widget?.active == nil && widget?.start == nil)
        try phone.disconnect()
        precondition(phone.tasks.isEmpty && !phone.connected && keys.value == nil && widget == nil)

        await phone.connect("wrong-key")
        precondition(!phone.connected && keys.value == nil && phone.message != nil)
        await phone.connect(" test-key ")
        precondition(phone.connected && phone.canTrack && phone.message == nil && keys.value == "test-key")
        precondition(phone.favorites.isEmpty && phone.search("read").count == 2)
        let first = phone.search("business READ")[0]
        let second = phone.search("read personal")[0]
        precondition(first.id != second.id)
        phone.toggleFavorite(first)
        let idle = widget!
        precondition(idle.shortcuts.count == 1 && idle.shortcuts[0].isFavorite)
        let serialized = try JSONEncoder().encode(idle)
        let decoded = try JSONDecoder().decode(TrackerSurface.self, from: serialized)
        precondition(decoded == idle && !decoded.needsUpdate(from: idle))
        precondition(!String(decoding: serialized, as: UTF8.self).contains("test-key"))
        await phone.performControl(revision: idle.revision, taskID: "unknown")
        precondition(phone.active == nil && widget == idle)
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
        let running = widget!
        precondition(running.active == idle.shortcuts.first && running.start == initialStart)
        precondition(running.needsUpdate(from: idle) && running.shortcuts.isEmpty)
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
        phone.toggleFavorite(second)
        let target = widget!.shortcuts.first!
        precondition(target.id != running.active?.id && target.listName == "Personal")
        await phone.performControl(revision: running.revision, taskID: target.id)
        precondition(!phone.isSaving && widget?.active == target)
        await transport.resume()
        await read.value
        precondition(phone.active?.key == second.id && phone.recents == [first])
        // The widget still shows the original interval on a different device.
        // A stale Stop must reconcile with HTTP 409, never stop the new one.
        await other.performControl(revision: running.revision, taskID: nil)
        precondition(other.active?.key == second.id && other.message != nil)
        await other.refresh()
        precondition(other.message == nil)

        await transport.dropNextReply()
        phone.stop()
        try await finish(phone)
        precondition(!phone.canTrack && phone.message != nil)
        precondition(widget?.notice != nil)
        await phone.refresh()
        precondition(phone.active == nil && phone.canTrack && phone.recents == [second, first])
        precondition(widget?.notice == nil && widget?.shortcuts.count == 2)

        // The app process can be gone when a Home Screen button is tapped.
        let cold = TrackerStore(transport: transport, credentials: keys, defaults: preferences)
        precondition(cold.display == nil)
        await cold.performControl(revision: widget!.revision, taskID: idle.shortcuts[0].id)
        precondition(cold.active?.key == first.id && cold.display?.active == idle.shortcuts[0])
        let fresh = cold.display!
        await transport.dropNextReply()
        await cold.performControl(revision: fresh.revision, taskID: nil)
        precondition(cold.active == nil && cold.canTrack && cold.display?.notice == nil)
        await cold.performControl(revision: fresh.revision, taskID: target.id)
        precondition(cold.active == nil)
        try await testHistory(phone, transport: transport, first: first, second: second)
        try phone.disconnect()
        precondition(keys.value == nil && !phone.connected && phone.favorites.isEmpty && widget == nil)
        print("Time Tracker passed demo, credentials, shortcuts, cold start, stale controls and recovery")
    }
}
