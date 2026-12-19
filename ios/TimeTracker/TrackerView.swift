import SwiftUI

struct TrackerView: View {
    let store: TrackerStore
    let showSettings: () -> Void
    @State private var dueFilter = DueFilter.all
    private var due: DueTasks { DueTasks(dueFilter, now: store.lastSync ?? Date()) }
    @State private var query = ""
    @State private var showingNewTask = false
    @State private var addedID: String?
    @State private var addNotice: String?
    @FocusState private var searching: Bool
    @Environment(\.verticalSizeClass) private var height
    @Environment(\.dynamicTypeSize) private var textSize

    private var compact: Bool { height == .compact || searching }
    private var filter: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if !compact { header }
                searchBar
                DueFilterBar(selection: $dueFilter, counts: due.counts(store.tasks))
                if let message = addNotice ?? store.message { notice(message) }
                activities
                if let active = store.active {
                    TimerDock(timer: active, compact: compact || textSize.isAccessibilitySize,
                              saving: store.isSaving, canTrack: store.canTrack, stop: store.stop)
                } else if store.isSaving {
                    ProgressView("Saving…").padding()
                }
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .toolbar(.hidden, for: .navigationBar)
            .sheet(isPresented: $showingNewTask) {
                NewTaskSheet(store: store, initialName: filter) { task, message in
                    resetSearch()
                    dueFilter = .all
                    addedID = store.active?.key == task.id ? nil : task.id
                    addNotice = message
                    showingNewTask = false
                }
            }
        }
    }

    private var header: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Time Tracker").font(.system(.title, design: .rounded, weight: .bold))
                    .lineLimit(1).minimumScaleFactor(0.65).accessibilityAddTraits(.isHeader)
                if !store.tasks.isEmpty && !textSize.isAccessibilitySize {
                    Text(store.active == nil ? "Tap an activity to start" : "Tap another activity to switch")
                        .font(.footnote).foregroundStyle(.secondary)
                        .opacity(store.canTrack ? 1 : 0)
                }
            }
            Spacer(minLength: 0)
            if store.isDemo {
                Button(action: showSettings) {
                    Text("Demo").font(.subheadline.bold())
                        .padding(.horizontal, 12).padding(.vertical, 6)
                        .background(.indigo.opacity(0.12), in: Capsule())
                        .frame(minHeight: 44)
                }
                .accessibilityLabel("Demo mode, open settings")
            }
            settings
        }
        .padding(.horizontal, 18).padding(.vertical, 8)
    }

    private var settings: some View {
        Button(action: showSettings) {
            Group {
                if store.isRefreshing { ProgressView() }
                else { Image(systemName: "gearshape").font(.title3) }
            }
            .frame(width: 44, height: 44)
            .background(Color(uiColor: .secondarySystemGroupedBackground), in: Circle())
        }
        .accessibilityLabel("Tracker settings")
        .accessibilityIdentifier("tracker.settings")
    }

    private var searchBar: some View {
        HStack(spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                TextField("Search activities", text: $query)
                    .focused($searching).textInputAutocapitalization(.never)
                    .autocorrectionDisabled().submitLabel(.search)
                    .accessibilityIdentifier("tracker.search")
                if !query.isEmpty {
                    Button { query = "" } label: {
                        Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
                            .frame(width: 44, height: 44)
                    }.accessibilityLabel("Clear search")
                }
            }
            .padding(.leading, 14).frame(minHeight: 46)
            .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 15))
            Button {
                searching = false
                addNotice = nil
                showingNewTask = true
            } label: {
                Image(systemName: "plus").font(.title3.bold())
                    .foregroundStyle(.white).frame(width: 44, height: 44)
                    .background(Color.indigo, in: Circle())
            }
            .accessibilityLabel("New task").accessibilityIdentifier("tracker.newTask")
            .disabled(!store.canTrack || store.tasks.isEmpty)
            if searching {
                Button("Cancel") { resetSearch() }.frame(minHeight: 44)
            } else if compact { settings }
        }
        .padding(.horizontal, 18).padding(.top, compact ? 6 : 0).padding(.bottom, 4)
    }

    private func resetSearch() {
        searching = false
        query = ""
    }

    private func notice(_ message: String) -> some View {
        HStack {
            Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange)
            Text(message).font(.footnote).frame(maxWidth: .infinity, alignment: .leading)
            Button("Refresh") {
                addNotice = nil
                Task { await store.refresh() }
            }
                .font(.subheadline.bold()).frame(minHeight: 44)
                .disabled(store.isRefreshing || store.isSaving)
        }
        .padding(.horizontal, 20).padding(.vertical, 4)
    }

    @ViewBuilder private var activities: some View {
        let due = self.due
        let results = store.rankedSearch(filter).filter { (!filter.isEmpty && dueFilter == .all) || due.includes($0) }
        if results.isEmpty {
            if store.tasks.isEmpty && store.isRefreshing {
                ProgressView("Loading activities…").frame(maxHeight: .infinity)
            } else if !filter.isEmpty {
                ContentUnavailableView.search(text: filter)
            } else {
                ContentUnavailableView {
                    Label("No activities", systemImage: "timer")
                } actions: {
                    Button("Refresh activities") { Task { await store.refresh() } }
                }
            }
        } else {
            List {
                if filter.isEmpty {
                    let added = results.filter { $0.id == addedID && $0.id != store.active?.key }
                    let favorites = store.favorites.filter { $0.id != added.first?.id && due.includes($0) }
                    let recents = store.recents.filter { $0.id != added.first?.id && due.includes($0) && !store.isFavorite($0) }
                    let shortcuts = Set((added + favorites + recents).map(\.id))
                    section("Just added", added)
                    section("Favorites", favorites)
                    section("Recent", recents)
                    section(shortcuts.isEmpty ? "All activities" : "More activities",
                            results.filter { !shortcuts.contains($0.id) })
                } else {
                    section("Search results", results)
                }
            }
            .listStyle(.insetGrouped)
            .listSectionSpacing(.compact)
            .contentMargins(.top, 4, for: .scrollContent)
            .scrollDismissesKeyboard(.interactively)
            .refreshable { await store.refresh() }
            .id(dueFilter.rawValue + filter + (addedID ?? ""))
        }
    }

    @ViewBuilder private func section(_ title: String, _ tasks: [TrackerTask]) -> some View {
        if !tasks.isEmpty {
            Section {
                ForEach(tasks) { task in
                    row(task)
                        .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 6))
                }
            } header: {
                Text(title)
                    .font(.system(.headline, design: .rounded, weight: .bold))
                    .foregroundStyle(.primary).textCase(nil)
                    .listRowInsets(EdgeInsets(top: 10, leading: 0, bottom: 8, trailing: 0))
            }
        }
    }

    private func row(_ task: TrackerTask) -> some View {
        let favorite = store.isFavorite(task)
        let current = store.active?.key == task.id
        let action = current ? "Tracking" : store.active == nil ? "Start" : "Switch to"
        return HStack(spacing: 6) {
            Button {
                addedID = nil
                addNotice = nil
                store.start(task)
                resetSearch()
            } label: {
                HStack(spacing: 12) {
                    Image(systemName: current ? "waveform" : "play.fill")
                        .font(.subheadline.bold())
                        .foregroundStyle(current ? .white : Color.indigo)
                        .frame(width: 34, height: 34)
                        .background(current ? Color.indigo : .indigo.opacity(0.11), in: Circle())
                    VStack(alignment: .leading, spacing: 3) {
                        Text(task.taskName).font(.headline)
                        Text(task.listName).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 10)
                .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(current || !store.canTrack)
            .accessibilityLabel("\(action) \(task.taskName), \(task.listName)")
            .accessibilityIdentifier("tracker.start.\(task.id)")
            Button { store.toggleFavorite(task) } label: {
                Image(systemName: favorite ? "star.fill" : "star")
                    .font(.title3).foregroundStyle(favorite ? Color.orange : .secondary)
                    .frame(width: 44, height: 48).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(favorite ? "Remove \(task.taskName) from favorites" : "Add \(task.taskName) to favorites")
            .accessibilityIdentifier("tracker.favorite.\(task.id)")
            .sensoryFeedback(.selection, trigger: favorite)
        }
    }
}

private struct NewTaskSheet: View {
    let store: TrackerStore
    let saved: (TrackerTask, String?) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var textSize
    @FocusState private var editingName: Bool
    @State private var name: String
    @State private var listID: String
    @State private var due = Due.none
    @State private var customDate = Date()
    @State private var submitting = false
    @State private var errorMessage: String?

    private enum Due: String, CaseIterable {
        case none = "None", today = "Today", tomorrow = "Tomorrow", date = "Date…"
    }

    init(store: TrackerStore, initialName: String, saved: @escaping (TrackerTask, String?) -> Void) {
        self.store = store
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

    private var dueDate: Date? {
        switch due {
        case .none: nil
        case .today: Date()
        case .tomorrow: HistoryClock.bounds(Date()).end
        case .date: customDate
        }
    }

    private var issue: AddTaskError? { store.taskIssue(name: name, listID: listID) }
    private var ready: Bool { !submitting && store.canTrack && issue == nil }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Task name", text: $name)
                        .focused($editingName)
                        .submitLabel(.done).onSubmit { save(start: false) }
                        .accessibilityIdentifier("task.name")
                    Picker("List", selection: $listID) {
                        ForEach(lists, id: \.listId) { list in Text(list.listName).tag(list.listId) }
                    }
                    .accessibilityIdentifier("task.list")
                } footer: {
                    if let problem = errorMessage ?? (issue == .missingName ? nil : issue?.localizedDescription) {
                        Text(problem).foregroundStyle(.red)
                    }
                }
                Section {
                    if textSize.isAccessibilitySize {
                        dateOptions.pickerStyle(.menu)
                    } else {
                        dateOptions.labelsHidden().pickerStyle(.segmented)
                    }
                    if due == .date {
                        DatePicker("Date", selection: $customDate, displayedComponents: .date)
                            .accessibilityIdentifier("task.date")
                    }
                } header: {
                    Text("Due date")
                } footer: {
                    if let active = store.active {
                        Text("Add Task keeps “\(active.taskName)” running. Add & Start switches to the new task.")
                    } else {
                        Text("Add Task saves for later. Add & Start begins timing now.")
                    }
                }
                if !store.canTrack && !store.isSaving {
                    Section {
                        if let message = store.message, message != errorMessage {
                            Text(message).font(.footnote)
                        }
                        Button("Refresh activities") {
                            Task {
                                await store.refresh()
                                if store.canTrack { errorMessage = nil }
                            }
                        }
                        .disabled(store.isRefreshing)
                    }
                }
            }
            .disabled(submitting)
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom) { actions }
            .navigationTitle("New Task").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                        .disabled(submitting).accessibilityIdentifier("task.cancel")
                }
            }
        }
        .environment(\.calendar, HistoryClock.calendar)
        .environment(\.timeZone, HistoryClock.calendar.timeZone)
        .interactiveDismissDisabled(submitting)
        .onAppear { editingName = true }
        .onChange(of: name) { errorMessage = nil }
        .onChange(of: listID) { errorMessage = nil }
    }

    private var dateOptions: some View {
        Picker("Due date", selection: $due) {
            ForEach(Due.allCases, id: \.self) { Text($0.rawValue).tag($0) }
        }
        .accessibilityIdentifier("task.due")
        .onChange(of: due) { editingName = false }
    }

    @ViewBuilder private var actions: some View {
        let layout = textSize >= .xxLarge ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
        layout {
            if submitting {
                ProgressView("Saving…").frame(maxWidth: .infinity, minHeight: 48)
            } else {
                Button { save(start: false) } label: {
                    Text("Add Task").frame(maxWidth: .infinity, minHeight: 32)
                }
                .buttonStyle(.borderedProminent).accessibilityIdentifier("task.add")
                Button { save(start: true) } label: {
                    Label("Add & Start", systemImage: "play.fill").frame(maxWidth: .infinity, minHeight: 32)
                }
                .buttonStyle(.bordered).accessibilityIdentifier("task.addAndStart")
            }
        }
        .font(.headline).disabled(!ready)
        .padding(.horizontal, 18).padding(.vertical, 12)
        .background(.bar)
    }

    private func save(start: Bool) {
        guard ready else { return }
        submitting = true
        editingName = false
        errorMessage = nil
        let date = dueDate
        Task {
            defer { submitting = false }
            do {
                let result = try await store.addTask(name: name, listID: listID, dueDate: date, start: start)
                saved(result.task, result.notice)
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }
}

private struct TimerDock: View {
    let timer: RunningTimer
    let compact: Bool
    let saving: Bool
    let canTrack: Bool
    let stop: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                if !compact {
                    HStack(spacing: 6) {
                        Circle().frame(width: 7, height: 7)
                        Text("Tracking").font(.subheadline.bold())
                        Text(timer.listName).font(.subheadline).lineLimit(1)
                    }
                    .foregroundStyle(.mint)
                }
                Text(timer.taskName).font(.headline).lineLimit(compact ? 1 : 2)
                    .accessibilityIdentifier("tracker.currentTask")
                TimelineView(.periodic(from: timer.start, by: 1)) { tick in
                    let elapsed = Duration.seconds(max(0, tick.date.timeIntervalSince(timer.start)).rounded(.down))
                    Text(elapsed.formatted(.time(pattern: .hourMinuteSecond(padHourToLength: 2))))
                        .font(.system(compact ? .title3 : .largeTitle, design: .rounded, weight: .semibold))
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                        .accessibilityLabel(elapsed.formatted(.units(allowed: [.hours, .minutes, .seconds], width: .wide)))
                        .accessibilityIdentifier("tracker.elapsed")
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if saving {
                ProgressView("Saving…").tint(.white)
            } else {
                Button(action: stop) {
                    Label("Stop", systemImage: "stop.fill")
                        .font(.headline).padding(.horizontal, 16).frame(minHeight: 48)
                        .background(Color(red: 0.79, green: 0.13, blue: 0.24), in: Capsule())
                }
                .buttonStyle(.plain).disabled(!canTrack)
                .accessibilityIdentifier("tracker.stop")
            }
        }
        .padding(.horizontal, 16).padding(.vertical, compact ? 8 : 14)
        .foregroundStyle(.white)
        .background(Color(red: 0.09, green: 0.12, blue: 0.23), in: RoundedRectangle(cornerRadius: 24))
        .padding(.horizontal, 12).padding(.vertical, 6)
    }
}
