import SwiftUI

struct MacHistoryView: View {
    let store: TrackerStore

    var body: some View {
        Group {
            if store.connected {
                MacHistoryDay(store: store)
                    .id(store.isDemo)
            } else {
                ContentUnavailableView("Connect to Time Analysis", systemImage: "clock.arrow.circlepath",
                                       description: Text("Open Time Tracker in the menu bar to connect or try sample activities."))
            }
        }
        .environment(\.calendar, HistoryClock.calendar)
        .environment(\.timeZone, HistoryClock.calendar.timeZone)
        .frame(minWidth: 600, minHeight: 460)
        .navigationTitle(store.isDemo ? "History · Demo" : "History")
    }
}

private struct MacHistoryDay: View {
    let store: TrackerStore
    @State private var date = HistoryClock.calendar.startOfDay(for: .now)
    @State private var history: HistoryDay?
    @State private var loadError: String?
    @State private var reload = UUID()
    @State private var showCalendar = false
    @State private var editor: HistoryDraft?

    // Keep the day and revision together. A late response must never replace
    // a new day, a newer revision or the snapshot beneath an open editor.
    private struct Request: Equatable {
        let date: Date
        let revision: String?
        let reload: UUID
    }

    private var request: Request? {
        editor == nil ? Request(date: date, revision: store.historyRevision, reload: reload) : nil
    }

    var body: some View {
        TimelineView(.periodic(from: .now, by: 15)) { tick in
            let day = history?.day == HistoryClock.key(date) ? history : nil
            let review = day?.review(at: tick.date)
            VStack(spacing: 0) {
                controls(today: HistoryClock.calendar.startOfDay(for: tick.date),
                         suggestion: loadError == nil ? review?.suggestedGap : nil)
                Divider()
                if let loadError {
                    ContentUnavailableView {
                        Label("Couldn’t load history", systemImage: "exclamationmark.triangle")
                    } description: {
                        Text(loadError)
                    } actions: {
                        Button("Try again") { reload = UUID() }
                    }
                } else if let day, let review {
                    List {
                        HistoryReviewView(day: day, review: review) { editor = $0 }
                    }
                    .listStyle(.inset)
                    .id(day.day)
                } else {
                    ProgressView("Loading history…").frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
        }
        .task(id: request) { [expected = request] in
            guard let expected else { return }
            loadError = nil
            do {
                let result = try await store.loadHistory(for: expected.date)
                guard !Task.isCancelled, request == expected else { return }
                history = result
            } catch {
                guard !Task.isCancelled, request == expected else { return }
                loadError = error.localizedDescription
            }
        }
        .sheet(item: $editor) { draft in
            if let history {
                MacHistoryEditor(store: store, history: history, draft: draft) { saved, interval in
                    self.history = saved
                    if interval.end <= saved.bounds.start || interval.start >= saved.bounds.end {
                        date = HistoryClock.calendar.startOfDay(for: interval.start)
                    }
                    editor = nil
                }
            }
        }
    }

    private func controls(today: Date, suggestion: DateInterval?) -> some View {
        HStack(spacing: 10) {
            Button("Previous day", systemImage: "chevron.left") { step(-1, today: today) }
                .labelStyle(.iconOnly).help("Previous day")
                .keyboardShortcut("[", modifiers: .command)
            Button {
                showCalendar.toggle()
            } label: {
                HStack {
                    Text(date, format: .dateTime.weekday(.abbreviated).month(.abbreviated).day().year())
                        .font(.headline)
                    Image(systemName: "chevron.down").font(.caption).foregroundStyle(.secondary)
                }
            }
            .buttonStyle(.plain)
            .help("Choose a day in Eastern time")
            .accessibilityIdentifier("history.date")
            .popover(isPresented: $showCalendar) {
                DatePicker("Day", selection: Binding(get: { date }, set: { day in
                    date = HistoryClock.calendar.startOfDay(for: day)
                    showCalendar = false
                }), in: ...Date.now, displayedComponents: .date)
                .datePickerStyle(.graphical).labelsHidden().padding()
            }
            Button("Next day", systemImage: "chevron.right") { step(1, today: today) }
                .labelStyle(.iconOnly).help("Next day")
                .keyboardShortcut("]", modifiers: .command)
                .disabled(date >= today)
            Button("Today") { date = today }.disabled(date == today)
            Spacer()
            Button("Refresh", systemImage: "arrow.clockwise") { reload = UUID() }
                .labelStyle(.iconOnly).help("Refresh history")
                .keyboardShortcut("r", modifiers: .command)
            Button("Add entry", systemImage: "plus") {
                if let suggestion { editor = HistoryDraft(gap: suggestion) }
            }
            .buttonStyle(.borderedProminent)
            .accessibilityIdentifier("history.add")
            .disabled(suggestion == nil)
            .help(suggestion == nil ? "No untracked time available" : "Add an entry in the latest gap")
        }
        .padding(.horizontal, 18).padding(.vertical, 14)
    }

    private func step(_ amount: Int, today: Date) {
        if let next = HistoryClock.calendar.date(byAdding: .day, value: amount, to: date) {
            date = min(next, today)
        }
    }
}

private struct MacHistoryEditor: View {
    let store: TrackerStore
    let history: HistoryDay
    @State var draft: HistoryDraft
    let saved: (HistoryDay, DateInterval) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var saving = false
    @State private var editedTime = false
    @State private var errorMessage: String?
    @State private var mustReview = false
    @State private var confirmDiscard = false

    private var dirty: Bool { draft.hasChanges || (draft.original == nil && editedTime) }
    private var canSave: Bool {
        draft.hasChanges && draft.validation(in: history) == nil && !saving && !store.isSaving
            && !mustReview && store.connected
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(draft.original == nil ? "Add entry" : "Edit entry").font(.title2.bold())
            HStack(alignment: .top, spacing: 20) {
                activityPicker.frame(width: 234)
                Divider()
                details.frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: 320)
            .disabled(saving || mustReview)
            if let errorMessage {
                Label(errorMessage, systemImage: "exclamationmark.triangle")
                    .foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
            }
            Divider()
            HStack {
                if saving { ProgressView().controlSize(.small) }
                Spacer()
                Button(mustReview ? "Review latest history" : "Cancel") {
                    if dirty { confirmDiscard = true } else { dismiss() }
                }
                .keyboardShortcut(.cancelAction)
                .disabled(saving)
                if !mustReview {
                    Button(saving ? "Saving…" : "Save", action: save)
                        .buttonStyle(.borderedProminent)
                        .keyboardShortcut("s", modifiers: .command)
                        .disabled(!canSave)
                        .accessibilityIdentifier("history.save")
                }
            }
        }
        .padding(22)
        .frame(width: 640)
        .interactiveDismissDisabled(saving || dirty)
        .confirmationDialog("Discard your changes?", isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button(mustReview ? "Discard draft and reload" : "Discard changes", role: .destructive) { dismiss() }
            Button("Keep draft", role: .cancel) {}
        }
    }

    private var activityPicker: some View {
        let matches = store.search(query)
        return VStack(alignment: .leading, spacing: 10) {
            Text("Activity").font(.headline)
            TextField("Search activities or lists", text: $query)
                .textFieldStyle(.roundedBorder)
                .accessibilityIdentifier("history.search")
                .onSubmit { if matches.count == 1 { choose(matches[0]) } }
            List(selection: Binding<String?>(get: { draft.task?.id }, set: { id in
                if let task = store.tasks.first(where: { $0.id == id }) ?? draft.original?.task, task.id == id {
                    choose(task)
                }
            })) {
                if query.isEmpty {
                    if let original = draft.original?.task, !store.tasks.contains(where: { $0.id == original.id }) {
                        Section("Original") { row(original) }
                    }
                    let shortcuts = store.favorites + store.recents.filter { !store.isFavorite($0) }
                    let ids = Set(shortcuts.map(\.id))
                    if !shortcuts.isEmpty {
                        Section("Favorites & recent") { ForEach(shortcuts) { row($0) } }
                    }
                    let others = matches.filter { !ids.contains($0.id) }
                    if !others.isEmpty {
                        Section("Activities") { ForEach(others) { row($0) } }
                    }
                } else {
                    ForEach(matches) { row($0) }
                }
            }
            .listStyle(.inset)
            .overlay {
                if matches.isEmpty && (!query.isEmpty || draft.original == nil) {
                    Text(query.isEmpty ? "No activities" : "No matches").foregroundStyle(.secondary)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 8))
        }
    }

    private func choose(_ task: TrackerTask) {
        guard !saving, !mustReview else { return }
        draft.task = task
        errorMessage = nil
    }

    private func row(_ task: TrackerTask) -> some View {
        Button { choose(task) } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(task.taskName).lineLimit(1)
                    Text(task.listName).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer(minLength: 4)
                if draft.task?.id == task.id {
                    Image(systemName: "checkmark").fontWeight(.semibold)
                }
            }
            .padding(.vertical, 3)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("history.activity.\(task.id)")
        .help("\(task.taskName) · \(task.listName)")
        .tag(task.id)
    }

    private var details: some View {
        let nearby = history.nearbyTimes(for: draft)
        return VStack(alignment: .leading, spacing: 12) {
            if let task = draft.task {
                Text(task.taskName).font(.headline).lineLimit(2)
                Text(task.listName).foregroundStyle(.secondary).lineLimit(1)
            } else {
                Text("Choose an activity").font(.headline).foregroundStyle(.secondary)
            }
            Divider()
            Text("Eastern time").font(.headline)
            Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 10) {
                endpoint("Start", path: \.start, match: nearby.start)
                endpoint("End", path: \.stop, match: nearby.stop)
                if draft.stop > draft.start {
                    GridRow {
                        Text("Duration")
                        Text(durationLabel(draft.stop.timeIntervalSince(draft.start)))
                            .monospacedDigit().bold().foregroundStyle(.indigo)
                    }
                }
            }
            if let issue = draft.validation(in: history), draft.task != nil {
                Label(issue, systemImage: "exclamationmark.circle").foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            } else {
                Text("Saving this entry keeps your running timer unchanged.").foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder private func endpoint(_ title: String, path: WritableKeyPath<HistoryDraft, Date>, match: Date?) -> some View {
        let isStart = path == \HistoryDraft.start
        GridRow {
            Text(title)
            DatePicker(title, selection: Binding(get: { draft[keyPath: path] }, set: { value in
                guard !HistoryClock.calendar.isDate(value, equalTo: draft[keyPath: path], toGranularity: .minute) else { return }
                draft.setMinute(value, for: path)
                editedTime = true
                errorMessage = nil
            }), displayedComponents: [.date, .hourAndMinute])
            .labelsHidden()
            .accessibilityIdentifier(isStart ? "history.start" : "history.end")
        }
        if let match {
            GridRow {
                Color.clear.frame(width: 1, height: 1)
                Button {
                    draft[keyPath: path] = match
                    editedTime = true
                    errorMessage = nil
                } label: {
                    Text("\(isStart ? "Use previous end" : "Use next start") · \(match, format: .dateTime.hour().minute().second())")
                }
                .buttonStyle(.link).font(.callout)
            }
        }
    }

    private func save() {
        guard canSave else { return }
        saving = true
        errorMessage = nil
        let change = draft
        Task {
            do {
                let result = try await store.saveHistory(change, for: history.bounds.start)
                saved(result, DateInterval(start: change.start, end: change.stop))
            } catch {
                saving = false
                errorMessage = error.localizedDescription
                if let issue = error as? HistoryError {
                    mustReview = issue == .conflict || issue == .unconfirmed
                }
            }
        }
    }
}
