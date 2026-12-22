import AppKit
import SwiftUI

struct MacTrackerView: View {
    let store: TrackerStore
    let showHistory: () -> Void
    let showSettings: () -> Void
    let openAnalysis: () -> Void

    @State private var dueFilter = DueFilter.all
    private var due: DueTasks { DueTasks(dueFilter, now: store.lastSync ?? Date()) }
    @State private var query = ""
    @State private var selection: String?
    @State private var hovered: String?
    @State private var addingTask = false
    @State private var addedID: String?
    @State private var addNotice: String?

    private struct Grouping: Identifiable {
        let id: String
        let tasks: [TrackerTask]
    }

    private var groups: [Grouping] {
        let due = self.due
        let filter = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if !filter.isEmpty {
            let search = ActivitySearchRank(filter)
            let ranked = store.search(filter).filter { dueFilter == .all || due.includes($0) }.compactMap { task in
                search.rank(task: task.taskName, list: task.listName).map { ($0, task) }
            }
            let results = ranked.sorted { $0.0 < $1.0 }.map { $0.1 }
            return [Grouping(id: "Search results", tasks: results)]
        }
        let added = store.tasks.filter { $0.id == addedID && $0.id != store.active?.key && due.includes($0) }
        let favorites = store.favorites.filter { $0.id != added.first?.id && due.includes($0) }
        let recent = store.recents.filter { $0.id != added.first?.id && due.includesRecent($0) && !favorites.contains($0) }
        let shortcuts = Set((added + favorites + recent).map(\.id))
        return [
            Grouping(id: "Just added", tasks: added),
            Grouping(id: "Favorites", tasks: favorites),
            Grouping(id: "Recent", tasks: recent),
            Grouping(id: shortcuts.isEmpty ? "All activities" : "More activities",
                     tasks: store.tasks.filter { due.includes($0) && !shortcuts.contains($0.id) })
        ].filter { !$0.tasks.isEmpty }
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            timerCard
            if let message = addNotice ?? store.message {
                HStack {
                    Label(message, systemImage: "exclamationmark.triangle.fill")
                        .font(.callout)
                        .symbolRenderingMode(.multicolor)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if addNotice != nil {
                        Button("Dismiss", systemImage: "xmark.circle.fill") { addNotice = nil }
                            .labelStyle(.iconOnly).buttonStyle(.plain).foregroundStyle(.secondary)
                    }
                }
                .padding(.horizontal, 16).padding(.top, 10)
            }
            if addingTask {
                NewTaskForm(store: store, initialName: query, cancel: { addingTask = false }) { task, notice in
                    dueFilter = .all
                    query = ""
                    selection = nil
                    addedID = store.active?.key == task.id ? nil : task.id
                    addNotice = notice
                    addingTask = false
                }
            } else {
                activities
            }
        }
        .onDisappear { query = ""; selection = nil; hovered = nil }
    }

    private var activities: some View {
        let sections = groups
        let matches = sections.flatMap(\.tasks)
        return VStack(spacing: 0) {
            HStack(spacing: 10) {
                ActivitySearch(text: $query, move: { delta in
                    guard !matches.isEmpty else { return }
                    if let index = matches.firstIndex(where: { $0.id == selection }) {
                        selection = matches[min(max(index + delta, 0), matches.count - 1)].id
                    } else {
                        selection = (delta > 0 ? matches.first : matches.last)?.id
                    }
                }, submit: {
                    if let task = matches.first(where: { $0.id == selection }) { start(task) }
                })
                .fixedSize(horizontal: false, vertical: true)
                .onChange(of: query) {
                    selection = query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : matches.first?.id
                }
                Button {
                    addNotice = nil
                    addingTask = true
                } label: {
                    Image(systemName: "plus").font(.headline.bold())
                        .foregroundStyle(.white).frame(width: 30, height: 30)
                        .background(Color.indigo, in: Circle())
                }
                .buttonStyle(.plain).keyboardShortcut("n")
                .accessibilityLabel("New task").accessibilityIdentifier("tracker.newTask")
                .help("New task (⌘N)")
                .disabled(!store.canTrack || store.tasks.isEmpty)
            }
            .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 6)

            DueFilterBar(selection: $dueFilter, counts: due.counts(store.tasks))
                .onChange(of: dueFilter) { selection = query.isEmpty ? nil : matches.first?.id }
            if matches.isEmpty {
                if store.tasks.isEmpty && store.isRefreshing {
                    ProgressView("Loading activities…").frame(maxHeight: .infinity)
                } else {
                    ContentUnavailableView(query.isEmpty ? "No activities" : "No matches",
                                           systemImage: "magnifyingglass")
                        .frame(maxHeight: .infinity)
                }
            } else {
                ScrollViewReader { reader in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 1) {
                            ForEach(sections) { section in
                                Text(section.id)
                                    .font(.caption.bold()).foregroundStyle(.secondary)
                                    .textCase(.uppercase).tracking(0.6)
                                    .padding(.horizontal, 8).padding(.top, 9).padding(.bottom, 4)
                                    .accessibilityAddTraits(.isHeader)
                                ForEach(section.tasks) { task in
                                    row(task).id(task.id)
                                }
                            }
                        }
                        .padding(.horizontal, 9).padding(.bottom, 10)
                    }
                    .id(dueFilter.rawValue + query)
                    .onChange(of: selection) {
                        if let selection { reader.scrollTo(selection) }
                    }
                }
            }
            Divider()
            HStack(spacing: 18) {
                Button(action: showHistory) { Label("History", systemImage: "clock.arrow.circlepath") }
                    .accessibilityIdentifier("tracker.history")
                Button(action: openAnalysis) { Label("Time Analysis", systemImage: "arrow.up.right.square") }
                    .help("Open Time Analysis in your browser")
                Spacer()
                Button("Quit") { NSApp.terminate(nil) }
                    .disabled(store.isSaving)
                    .help("Quit Time Tracker (⌘Q)")
            }
            .font(.callout.weight(.medium)).buttonStyle(.borderless)
            .padding(.horizontal, 17).frame(height: 42)
        }
    }

    private var header: some View {
        HStack(spacing: 8) {
            Image(systemName: "timer").foregroundStyle(.indigo).font(.title3.weight(.semibold))
            Text("Time Tracker").font(.system(.title3, design: .rounded, weight: .bold))
            Spacer(minLength: 2)
            Group {
                if store.isDemo {
                    Text("Demo").fontWeight(.semibold).foregroundStyle(.indigo)
                        .padding(.horizontal, 9).padding(.vertical, 3)
                        .background(.indigo.opacity(0.13), in: Capsule())
                } else if store.isSaving {
                    Text("Saving…")
                } else if let sync = store.lastSync {
                    Text("Synced \(sync, format: .dateTime.hour().minute().second())")
                        .monospacedDigit().help(sync.formatted(date: .complete, time: .standard))
                }
            }
            .font(.caption).foregroundStyle(.secondary).lineLimit(1)
            if !store.isDemo {
                Button {
                    addNotice = nil
                    Task { await store.refresh() }
                } label: {
                    if store.isRefreshing {
                        ProgressView().controlSize(.small).frame(width: 22, height: 22)
                    } else {
                        Image(systemName: "arrow.clockwise").frame(width: 22, height: 22)
                    }
                }
                .disabled(store.isSaving || store.isRefreshing)
                .accessibilityLabel("Refresh").help("Refresh activities and timer")
            }
            Button(action: showSettings) {
                Image(systemName: "gearshape").font(.title3).frame(width: 22, height: 22)
            }
            .accessibilityIdentifier("tracker.settings")
            .accessibilityLabel("Settings").help("Settings (⌘,)")
        }
        .buttonStyle(.borderless)
        .padding(.horizontal, 16).frame(height: 45)
    }

    private var timerCard: some View {
        let confirmed = store.canTrack || store.isSaving
        return HStack(spacing: 10) {
            if let timer = store.active {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Circle().frame(width: 7, height: 7)
                        Text(confirmed ? "Tracking · \(timer.listName)" : "Last known · \(timer.listName)")
                            .font(.callout.weight(.semibold)).lineLimit(1)
                    }
                    .foregroundStyle(confirmed ? Color.mint : .yellow)
                    Text(timer.taskName).font(.headline).lineLimit(1).help(timer.taskName)
                    TimelineView(.periodic(from: timer.start, by: 1)) { tick in
                        let elapsed = Duration.seconds(max(0, tick.date.timeIntervalSince(timer.start)).rounded(.down))
                        Text(elapsed.formatted(.time(pattern: .hourMinuteSecond(padHourToLength: 2))))
                            .font(.system(size: 30, weight: .semibold, design: .rounded))
                            .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
                            .accessibilityIdentifier("tracker.elapsed")
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Button(action: store.stop) {
                    Label("Stop", systemImage: "stop.fill").font(.headline)
                        .padding(.horizontal, 15).frame(height: 34)
                        .background(Color(red: 0.79, green: 0.13, blue: 0.24), in: Capsule())
                }
                .buttonStyle(.plain).disabled(!store.canTrack)
                .accessibilityIdentifier("tracker.stop")
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Text(confirmed ? "No timer running" : "Timer unconfirmed")
                        .font(.system(.title2, design: .rounded, weight: .bold))
                    Text(confirmed ? "Choose an activity to start tracking." : "Waiting for a server update.")
                        .foregroundStyle(.white.opacity(0.8))
                }
                Spacer(minLength: 0)
                Image(systemName: "play.circle").font(.system(size: 35, weight: .light))
                    .foregroundStyle(.mint).accessibilityHidden(true)
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 16).frame(height: 100)
        .background(LinearGradient(colors: [Color(red: 0.09, green: 0.12, blue: 0.23),
                                            Color(red: 0.19, green: 0.20, blue: 0.43)],
                                   startPoint: .leading, endPoint: .trailing),
                    in: RoundedRectangle(cornerRadius: 15))
        .padding(.horizontal, 14)
    }

    private func start(_ task: TrackerTask) {
        guard store.canTrack, store.active?.key != task.id else { return }
        addedID = nil
        addNotice = nil
        store.start(task)
        query = ""
        selection = nil
    }

    private func row(_ task: TrackerTask) -> some View {
        let favorite = store.isFavorite(task)
        let current = store.active?.key == task.id
        let selected = selection == task.id
        let action = current ? "Tracking" : store.active == nil ? "Start" : "Switch to"
        return HStack(spacing: 0) {
            Button { start(task) } label: {
                HStack(spacing: 9) {
                    Image(systemName: current ? "waveform" : "play.fill")
                        .font(.caption.bold()).foregroundStyle(current ? Color.white : .indigo)
                        .frame(width: 22, height: 22)
                        .background(current ? Color.indigo : .indigo.opacity(0.11), in: Circle())
                    Text(task.taskName).fontWeight(.medium).layoutPriority(1)
                    Spacer(minLength: 0)
                    Text(task.listName).font(.caption).foregroundStyle(.secondary)
                        .frame(maxWidth: 90, alignment: .trailing)
                    if selected { Image(systemName: "return").font(.caption).foregroundStyle(.indigo) }
                }
                .lineLimit(1).padding(.leading, 8).frame(height: 36).contentShape(Rectangle())
            }
            .disabled(current || !store.canTrack)
            .accessibilityLabel("\(action) \(task.taskName), \(task.listName)")
            .accessibilityIdentifier("tracker.start.\(task.id)")
            .help("\(action) \(task.taskName) · \(task.listName)")
            Button { store.toggleFavorite(task) } label: {
                Image(systemName: favorite ? "star.fill" : "star")
                    .foregroundStyle(favorite ? Color.orange : .secondary)
                    .frame(width: 36, height: 36).contentShape(Rectangle())
            }
            .accessibilityLabel(favorite ? "Remove \(task.taskName) from favorites" : "Add \(task.taskName) to favorites")
            .accessibilityIdentifier("tracker.favorite.\(task.id)")
            .help(favorite ? "Remove from favorites" : "Add to favorites")
        }
        .buttonStyle(.plain)
        .background(selected ? Color.indigo.opacity(0.16) : .primary.opacity(hovered == task.id ? 0.07 : 0),
                    in: RoundedRectangle(cornerRadius: 8))
        .onHover { inside in
            if inside { hovered = task.id }
            else if hovered == task.id { hovered = nil }
        }
    }
}

private struct NewTaskForm: View {
    let store: TrackerStore
    let cancel: () -> Void
    let saved: (TrackerTask, String?) -> Void
    @State private var name: String
    @State private var listID: String
    @State private var due = Due.none
    @State private var customDate = Date()
    @State private var submitting = false
    @State private var error: String?
    @FocusState private var editingName: Bool

    private enum Due: String, CaseIterable {
        case none = "None", today = "Today", tomorrow = "Tomorrow", date = "Date…"
        var value: Date? {
            switch self {
            case .today: Date()
            case .tomorrow: HistoryClock.bounds(Date()).end
            default: nil
            }
        }
    }

    init(store: TrackerStore, initialName: String, cancel: @escaping () -> Void,
         saved: @escaping (TrackerTask, String?) -> Void) {
        self.store = store
        self.cancel = cancel
        self.saved = saved
        _name = State(initialValue: initialName)
        let list = store.active?.task ?? store.recents.first ?? store.tasks.first
        _listID = State(initialValue: list?.listId ?? "")
    }

    private var lists: [TrackerTask] {
        var seen = Set<String>()
        return store.tasks.filter { seen.insert($0.listId).inserted }
            .sorted { $0.listName.localizedStandardCompare($1.listName) == .orderedAscending }
    }

    private var issue: AddTaskError? { store.taskIssue(name: name, listID: listID) }
    private var ready: Bool { !submitting && store.canTrack && issue == nil }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("New Task").font(.title2.bold())
                Spacer()
                Button("Cancel", action: cancel).buttonStyle(.borderless)
                    .keyboardShortcut(.cancelAction).disabled(submitting)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("Task name").font(.headline)
                TextField("What do you need to do?", text: $name)
                    .textFieldStyle(.roundedBorder).controlSize(.large)
                    .focused($editingName).onSubmit { save(start: false) }
                    .accessibilityLabel("Task name").accessibilityIdentifier("task.name")
            }
            Picker("List", selection: $listID) {
                ForEach(lists, id: \.listId) { list in Text(list.listName).tag(list.listId) }
            }
            .controlSize(.large).accessibilityIdentifier("task.list")
            VStack(alignment: .leading, spacing: 7) {
                Text("Due date").font(.headline)
                Picker("Due date", selection: $due) {
                    ForEach(Due.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .labelsHidden().pickerStyle(.segmented).accessibilityIdentifier("task.due")
                if due == .date {
                    DatePicker("Date", selection: $customDate, displayedComponents: .date)
                        .environment(\.calendar, HistoryClock.calendar)
                        .environment(\.timeZone, HistoryClock.calendar.timeZone)
                }
            }
            if let problem = error ?? (issue == .missingName ? nil : issue?.localizedDescription) {
                Text(problem).font(.callout).foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            Text(store.active == nil ? "Add Task saves for later. Add & Start starts the timer."
                                     : "Add Task keeps your timer running. Add & Start switches to the new task.")
                .font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 10) {
                Button { save(start: false) } label: {
                    Text("Add Task").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent).accessibilityIdentifier("task.add")
                Button { save(start: true) } label: {
                    Label("Add & Start", systemImage: "play.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered).accessibilityIdentifier("task.addAndStart")
            }
            .controlSize(.large).disabled(!ready)
        }
        .disabled(submitting)
        .padding(20)
        // Wait for the outgoing AppKit search field to release first responder.
        .onAppear { DispatchQueue.main.async { editingName = true } }
        .onChange(of: name) { error = nil }
        .onChange(of: listID) { error = nil }
    }

    private func save(start: Bool) {
        guard ready else { return }
        submitting = true
        error = nil
        let date = due == .date ? customDate : due.value
        Task {
            defer { submitting = false }
            do {
                let result = try await store.addTask(name: name, listID: listID, dueDate: date, start: start)
                saved(result.task, result.notice)
            } catch {
                self.error = store.message == error.localizedDescription ? nil : error.localizedDescription
            }
        }
    }
}

// Route arrow keys through the field editor so typing, selection and Return
// keep working without moving keyboard focus into the scrolling list.
private struct ActivitySearch: NSViewRepresentable {
    @Binding var text: String
    let move: (Int) -> Void
    let submit: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeNSView(context: Context) -> NSSearchField {
        let search = InitialSearchField()
        search.delegate = context.coordinator
        search.controlSize = .large
        search.placeholderString = "Search activities"
        search.toolTip = "Use ↑ and ↓ to select an activity, then press Return"
        search.setAccessibilityIdentifier("tracker.search")
        search.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        return search
    }

    final class InitialSearchField: NSSearchField {
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            guard window != nil else { return }
            DispatchQueue.main.async { [weak self] in
                guard let self, let window = self.window else { return }
                window.makeFirstResponder(self)
            }
        }
    }

    func updateNSView(_ field: NSSearchField, context: Context) {
        context.coordinator.parent = self
        if field.stringValue != text { field.stringValue = text }
    }

    final class Coordinator: NSObject, NSSearchFieldDelegate {
        var parent: ActivitySearch
        init(_ parent: ActivitySearch) { self.parent = parent }

        func controlTextDidChange(_ notification: Notification) {
            if let field = notification.object as? NSSearchField { parent.text = field.stringValue }
        }

        func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
            guard !textView.hasMarkedText() else { return false }
            switch selector {
            case #selector(NSResponder.moveUp(_:)): parent.move(-1)
            case #selector(NSResponder.moveDown(_:)): parent.move(1)
            case #selector(NSResponder.insertNewline(_:)): parent.submit()
            default: return false
            }
            return true
        }
    }
}
