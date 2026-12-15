import SwiftUI

struct HistoryView: View {
    let store: TrackerStore
    @Environment(\.scenePhase) private var phase
    @State private var date = HistoryClock.calendar.startOfDay(for: .now)
    @State private var history: HistoryDay?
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
                    } else if let day {
                        summary(day)
                        if day.entries.isEmpty {
                            ContentUnavailableView {
                                Label("No completed entries", systemImage: "clock")
                            } description: {
                                Text("Choose another day or add an activity you missed.")
                            } actions: {
                                Button("Add missed entry") { add(day) }
                                    .buttonStyle(.borderedProminent)
                            }
                            .listRowBackground(Color.clear)
                        } else {
                            Section {
                                ForEach(day.entries) { entry in
                                    Button {
                                        editor = HistoryDraft(entry: entry)
                                    } label: {
                                        HistoryRow(entry: entry, date: date)
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityHint("Edit this entry")
                                    .accessibilityIdentifier("history.edit.\(entry.id)")
                                }
                            } header: {
                                Text("Completed").font(.headline).foregroundStyle(.primary)
                                    .textCase(nil)
                            } footer: {
                                Text("Times are Eastern. Only the portion of each entry on this day counts toward the total.")
                            }
                        }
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
                        if let day { add(day) }
                    } label: {
                        Image(systemName: "plus")
                    }
                    .accessibilityLabel("Add missed entry")
                    .accessibilityIdentifier("history.add")
                    .disabled(day == nil || loadError != nil)
                }
            }
            .task(id: key) {
                if key.visible { await load() }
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

    private func summary(_ day: HistoryDay) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Label("Time logged", systemImage: "clock.fill")
                Spacer()
                Text(day.entries.count == 1 ? "1 entry" : "\(day.entries.count) entries")
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(.mint)
            Text(Duration.seconds(day.total.rounded()).formatted(.time(pattern: .hourMinuteSecond(padHourToLength: 2))))
                .font(.system(.largeTitle, design: .rounded, weight: .bold))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                .accessibilityLabel(durationLabel(day.total))
            if let start = day.activeStart, start < HistoryClock.bounds(date).end {
                Text("Running timer excluded").font(.footnote).foregroundStyle(.white.opacity(0.8))
            }
        }
        .foregroundStyle(.white)
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
        .listRowBackground(Color(red: 0.09, green: 0.12, blue: 0.23))
    }

    private func add(_ day: HistoryDay) {
        editor = HistoryDraft(day: date, history: day)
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
            history = result
        } catch {
            guard !Task.isCancelled, request == token, key == expected else { return }
            loadError = error.localizedDescription
        }
    }
}

private func durationLabel(_ duration: TimeInterval) -> String {
    Duration.seconds(max(0, duration).rounded())
        .formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated))
}

private struct HistoryRow: View {
    let entry: HistoryEntry
    let date: Date
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            let layout = size.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8))
            layout {
                Text(entry.task.taskName).font(.headline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text(durationLabel(entry.stop.timeIntervalSince(entry.start)))
                    .font(.subheadline.weight(.semibold)).monospacedDigit()
                    .foregroundStyle(.indigo).layoutPriority(1)
            }
            Text(entry.task.listName).font(.subheadline).foregroundStyle(.secondary)
            Text("\(endpoint(entry.start)) – \(endpoint(entry.stop))")
                .font(.footnote).monospacedDigit().foregroundStyle(.secondary)
        }
        .padding(.vertical, 3)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func endpoint(_ value: Date) -> String {
        var format = Date.FormatStyle.dateTime.hour().minute()
        if !HistoryClock.calendar.isDate(value, inSameDayAs: date) {
            format = format.month(.abbreviated).day()
        }
        format.timeZone = HistoryClock.calendar.timeZone
        return value.formatted(format)
    }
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

    // Preserve exact server timestamps unless the user actually changes the
    // calendar minute. Returning to the original minute also restores seconds.
    private func endpoint(_ path: WritableKeyPath<HistoryDraft, Date>) -> Binding<Date> {
        Binding(get: { draft[keyPath: path] }, set: { newDate in
            let calendar = HistoryClock.calendar
            guard !calendar.isDate(draft[keyPath: path], equalTo: newDate, toGranularity: .minute) else { return }
            editedTime = true
            errorMessage = nil
            let exact = path == \HistoryDraft.start ? draft.original?.start : draft.original?.stop
            if let exact, calendar.isDate(exact, equalTo: newDate, toGranularity: .minute) {
                draft[keyPath: path] = exact
            } else {
                draft[keyPath: path] = calendar.dateInterval(of: .minute, for: newDate)?.start ?? newDate
            }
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
