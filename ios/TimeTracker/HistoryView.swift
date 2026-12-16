import SwiftUI

struct HistoryView: View {
    let store: TrackerStore
    @Environment(\.scenePhase) private var phase
    @State private var date = HistoryClock.calendar.startOfDay(for: .now)
    @State private var history: HistoryDay?
    @State private var reviewTime = Date.now
    @State private var loadError: String?
    @State private var request = UUID()
    @State private var editor: HistoryDraft?

    private struct LoadKey: Equatable {
        let day: String
        let revision: String?
        let visible: Bool
    }

    private var key: LoadKey {
        LoadKey(day: HistoryClock.key(date), revision: store.historyRevision, visible: phase == .active && editor == nil)
    }
    private var day: HistoryDay? { history?.day == key.day ? history : nil }
    private var today: Date { HistoryClock.calendar.startOfDay(for: .now) }

    var body: some View {
        let review = day?.review(at: reviewTime)
        let suggestion = review?.suggestedGap
        NavigationStack {
            VStack(spacing: 0) {
                dateBar
                List {
                    if let loadError {
                        ContentUnavailableView {
                            Label("Couldn’t load history", systemImage: "exclamationmark.triangle")
                        } description: {
                            Text(loadError)
                        } actions: {
                            Button("Try again") { Task { await load() } }
                        }
                        .listRowBackground(Color.clear)
                    } else if let day, let review {
                        HistoryReviewView(day: day, review: review) { editor = $0 }
                    } else {
                        ProgressView("Loading history…")
                            .frame(maxWidth: .infinity).padding(.vertical, 32)
                            .listRowBackground(Color.clear)
                    }
                }
                .listStyle(.insetGrouped)
                .listSectionSpacing(.compact)
                .contentMargins(.top, 4, for: .scrollContent)
                .refreshable { await load() }
                .id(key.day)
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationTitle(store.isDemo ? "History · Demo" : "History")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Today") { date = today }.disabled(date == today)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        if let suggestion { editor = HistoryDraft(gap: suggestion) }
                    } label: {
                        Image(systemName: "plus")
                    }
                    .accessibilityLabel("Add missed entry")
                    .accessibilityIdentifier("history.add")
                    .disabled(suggestion == nil || loadError != nil)
                }
            }
            .task(id: key) {
                guard key.visible else { return }
                reviewTime = .now
                await load()
                // Keep today's elapsed time current without fetching or changing timer state.
                while date == HistoryClock.calendar.startOfDay(for: reviewTime) && !Task.isCancelled {
                    do { try await Task.sleep(for: .seconds(15)) } catch { return }
                    reviewTime = .now
                }
            }
            .sheet(item: $editor) { draft in
                if let history {
                    HistoryEditor(store: store, date: date, history: history, draft: draft) { saved, start, stop in
                        self.history = saved
                        editor = nil
                        // Follow a correction moved entirely to another day.
                        let interval = HistoryClock.bounds(date)
                        if stop <= interval.start || start >= interval.end {
                            date = HistoryClock.calendar.startOfDay(for: start)
                        }
                    }
                }
            }
        }
        .environment(\.calendar, HistoryClock.calendar)
        .environment(\.timeZone, HistoryClock.calendar.timeZone)
    }

    private var dateBar: some View {
        HStack(spacing: 8) {
            step(-1)
            Spacer(minLength: 0)
            DatePicker("History day", selection: Binding(
                get: { date }, set: { date = HistoryClock.calendar.startOfDay(for: $0) }
            ), in: ...Date.now, displayedComponents: .date)
            .labelsHidden()
            .accessibilityIdentifier("history.date")
            Spacer(minLength: 0)
            step(1).disabled(date >= today)
        }
        .padding(.horizontal, 20).padding(.vertical, 8)
    }

    private func step(_ direction: Int) -> some View {
        Button {
            if let next = HistoryClock.calendar.date(byAdding: .day, value: direction, to: date) {
                date = min(next, today)
            }
        } label: {
            Image(systemName: direction < 0 ? "chevron.left" : "chevron.right")
                .font(.headline)
                .frame(width: 44, height: 44)
                .background(Color(uiColor: .secondarySystemGroupedBackground), in: Circle())
        }
        .accessibilityLabel(direction < 0 ? "Previous day" : "Next day")
    }

    private func load() async {
        guard key.visible else { return }
        let token = UUID()
        let expected = key
        request = token
        loadError = nil
        do {
            let result = try await store.loadHistory(for: date)
            guard !Task.isCancelled, request == token, key == expected else { return }
            reviewTime = .now
            history = result
        } catch {
            guard !Task.isCancelled, request == token, key == expected else { return }
            loadError = error.localizedDescription
        }
    }
}

func durationLabel(_ duration: TimeInterval) -> String {
    if duration > 0 && duration < 1 { return "<1 sec" }
    return Duration.seconds(max(0, duration).rounded())
        .formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated))
}

private struct HistoryEditor: View {
    let store: TrackerStore
    let date: Date
    let history: HistoryDay
    @State var draft: HistoryDraft
    let saved: (HistoryDay, Date, Date) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var saving = false
    @State private var editedTime = false
    @State private var errorMessage: String?
    @State private var mustReview = false
    @State private var confirmDiscard = false

    private var validation: String? { draft.validation(in: history) }
    private var dirty: Bool { draft.hasChanges || (draft.original == nil && editedTime) }
    private var canSave: Bool {
        draft.hasChanges && validation == nil && !saving && !store.isSaving && !mustReview
    }

    var body: some View {
        NavigationStack {
            Form {
                if let errorMessage {
                    Section {
                        Label(errorMessage, systemImage: "exclamationmark.triangle")
                        if mustReview {
                            Button("Review latest history") { confirmDiscard = true }
                        }
                    }
                }
                Section("Activity") {
                    NavigationLink {
                        HistoryActivityPicker(store: store, selection: $draft.task, original: draft.original?.task)
                    } label: {
                        if let task = draft.task {
                            ActivityTitle(task: task)
                        } else {
                            Label("Choose an activity", systemImage: "magnifyingglass").foregroundStyle(.indigo)
                        }
                    }
                    .accessibilityIdentifier("history.activity")
                }
                .disabled(mustReview)
                .onChange(of: draft.task?.id) { if !mustReview { errorMessage = nil } }
                Section {
                    let nearby = history.nearbyTimes(for: draft)
                    DatePicker("Start", selection: endpoint(\.start), displayedComponents: [.date, .hourAndMinute])
                        .accessibilityIdentifier("history.start")
                    if let time = nearby.start {
                        match("Use previous end", time: time, path: \.start)
                    }
                    DatePicker("End", selection: endpoint(\.stop), displayedComponents: [.date, .hourAndMinute])
                        .accessibilityIdentifier("history.end")
                    if let time = nearby.stop {
                        match("Use next start", time: time, path: \.stop)
                    }
                    if draft.stop > draft.start {
                        LabeledContent("Duration") {
                            Text(durationLabel(draft.stop.timeIntervalSince(draft.start)))
                                .monospacedDigit().bold().foregroundStyle(.indigo)
                        }
                    }
                } header: {
                    Text("Eastern time")
                } footer: {
                    if let validation, draft.task != nil {
                        Label(validation, systemImage: "exclamationmark.circle").foregroundStyle(.red)
                    } else {
                        Text("This entry won’t change your running timer.")
                    }
                }
                .disabled(mustReview)
            }
            .disabled(saving)
            .navigationTitle(draft.original == nil ? "Add entry" : "Edit entry")
            .navigationBarTitleDisplayMode(.inline)
            .interactiveDismissDisabled(saving || dirty)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        if dirty { confirmDiscard = true } else { dismiss() }
                    }
                    .disabled(saving)
                }
                ToolbarItem(placement: .confirmationAction) {
                    if saving {
                        ProgressView().accessibilityLabel("Saving entry")
                    } else {
                        Button("Save", action: save)
                            .disabled(!canSave).accessibilityIdentifier("history.save")
                    }
                }
            }
            .confirmationDialog("Discard your changes?", isPresented: $confirmDiscard, titleVisibility: .visible) {
                Button(mustReview ? "Discard draft and reload" : "Discard changes", role: .destructive) {
                    dismiss()
                }
                Button("Keep draft", role: .cancel) {}
            }
        }
    }

    private func match(_ title: String, time: Date, path: WritableKeyPath<HistoryDraft, Date>) -> some View {
        Button {
            draft[keyPath: path] = time
            editedTime = true
            errorMessage = nil
        } label: {
            LabeledContent(title) {
                Text(time, format: .dateTime.hour().minute().second()).monospacedDigit()
            }
            .font(.subheadline)
        }
    }

    private func endpoint(_ path: WritableKeyPath<HistoryDraft, Date>) -> Binding<Date> {
        Binding(get: { draft[keyPath: path] }, set: { newDate in
            guard !HistoryClock.calendar.isDate(draft[keyPath: path], equalTo: newDate, toGranularity: .minute) else { return }
            editedTime = true
            errorMessage = nil
            draft.setMinute(newDate, for: path)
        })
    }

    private func save() {
        guard canSave else { return }
        saving = true
        errorMessage = nil
        Task {
            do {
                let day = try await store.saveHistory(draft, for: date)
                saved(day, draft.start, draft.stop)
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

private struct ActivityTitle: View {
    let task: TrackerTask
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(task.taskName).font(.headline)
            Text(task.listName).font(.subheadline).foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }
}

private struct HistoryActivityPicker: View {
    let store: TrackerStore
    @Binding var selection: TrackerTask?
    let original: TrackerTask?
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""

    var body: some View {
        let matches = store.search(search)
        List {
            if search.isEmpty {
                if let original, !store.tasks.contains(where: { $0.id == original.id }) {
                    Section("Original activity") { row(original) }
                }
                let shortcuts = store.favorites + store.recents.filter { !store.isFavorite($0) }
                let ids = Set(shortcuts.map(\.id))
                if !shortcuts.isEmpty {
                    Section("Favorites and recent") { ForEach(shortcuts) { row($0) } }
                }
                let remaining = matches.filter { !ids.contains($0.id) }
                if !remaining.isEmpty {
                    Section("Activities") { ForEach(remaining) { row($0) } }
                }
            } else {
                ForEach(matches) { row($0) }
            }
        }
        .overlay {
            if matches.isEmpty && !search.isEmpty { ContentUnavailableView.search(text: search) }
            else if store.tasks.isEmpty && original == nil {
                ContentUnavailableView("No activities", systemImage: "list.bullet")
            }
        }
        .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always),
                    prompt: "Search activities or lists")
        .navigationTitle("Choose activity")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func row(_ task: TrackerTask) -> some View {
        Button {
            selection = task
            dismiss()
        } label: {
            HStack {
                ActivityTitle(task: task)
                Spacer()
                if selection?.id == task.id {
                    Image(systemName: "checkmark").foregroundStyle(.indigo)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selection?.id == task.id ? .isSelected : [])
    }
}
