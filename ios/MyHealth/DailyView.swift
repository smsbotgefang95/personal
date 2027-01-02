import SwiftUI

struct DailyView: View {
    let store: DailyStore
    @Environment(HealthModel.self) private var model
    @Environment(\.scenePhase) private var phase
    @State private var showingStorage = false
    @State private var discarding = false
    @State private var cancelRetry = false
    @State private var visible = false
    private enum DayDestination { case day(String), calendar }
    @State private var requestedDay: DayDestination?
    @State private var showCalendar = false
    @State private var link: CheckInLink?
    private struct TrendsDestination: Hashable {
        let calendarDate: String?
    }
    @State private var trends: TrendsDestination?

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        if store.connected {
                            Button {
                                Task {
                                    if store.canSave { await store.save() }
                                    trends = TrendsDestination(calendarDate: link?.source == .calendar ? link?.date : nil)
                                }
                            } label: {
                                HStack {
                                    Label("Trends", systemImage: "chart.xyaxis.line").font(.headline)
                                    Spacer()
                                    Image(systemName: "chevron.right").font(.caption.bold())
                                }.padding(.horizontal, 14).frame(minHeight: 44)
                                    .background(.tint.opacity(0.10), in: .rect(cornerRadius: 14))
                            }.accessibilityIdentifier("daily-trends")
                            if let day = store.draft {
                                dateBar(day.date)
                                status
                                if let pending = store.pending, !store.busy { recovery(pending) }
                                if !day.conflicts.isEmpty { conflicts(day) }
                                let source = link?.date == day.date ? link?.source : nil
                                if source == nil { DailyHydration(store: store, day: day) }
                                DailyCheckIn(store: store, day: day, first: source ?? .calendar)
                                    .disabled(store.busy)
                                if source != nil { DailyHydration(store: store, day: day) }
                            } else {
                                status
                                if !store.busy {
                                    Button("Reload Daily") { Task { await store.refresh() } }
                                }
                            }
                        } else if !model.demo {
                            if store.storageIssue {
                                Text(store.error ?? "Unable to open Daily")
                                Button("Retry") { Task { await store.open(demo: false) } }
                            } else { ProgressView("Opening Daily…") }
                        }
                    }
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                }
                .toolbar {
                    if store.draft != nil && model.useHealth {
                        ToolbarItem(placement: .topBarLeading) {
                            Button { proxy.scrollTo("daily-sleep", anchor: .top) } label: {
                                Label("Jump to sleep", systemImage: "moon.stars")
                            }
                        }
                    }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationTitle("Daily")
            .navigationDestination(item: $trends) { destination in
                DailyTrendsView(store: store, calendarDate: destination.calendarDate) { link = $0 }
            }
            .toolbar {
                if !model.demo, store.local?.ready == true {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { showingStorage = true } label: {
                            Label("Saved history", systemImage: "info.circle")
                        }.accessibilityIdentifier("daily-history")
                    }
                }
            }
            .refreshable { await store.open(demo: model.demo) }
            .sheet(isPresented: $showingStorage) {
                if let local = store.local {
                    NavigationStack {
                        Form {
                            Section("Saved on this iPhone") {
                                Text(local.counts).accessibilityIdentifier("history-counts")
                                Text("\(local.stopCount) historical stop times").accessibilityIdentifier("history-stops")
                                Text("Your check-ins, water and urine logs are stored on this iPhone. Manage encrypted backups in Profile.")
                                    .font(.footnote).foregroundStyle(.secondary)
                            }
                            Section("Stop time checksum") {
                                Text(local.stopChecksum).font(.system(.caption, design: .monospaced))
                                    .accessibilityIdentifier("history-stop-checksum")
                            }
                            Section("History checksum") {
                                Text(local.checksum).font(.system(.caption, design: .monospaced))
                                    .textSelection(.enabled).accessibilityIdentifier("history-checksum")
                            }
                        }
                        .navigationTitle("Saved history")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar { Button("Done") { showingStorage = false } }
                    }
                }
            }
            .safeAreaInset(edge: .bottom) { if store.dirty && !store.busy && (store.error != nil || store.draft?.validation != nil || store.draft?.conflicts.isEmpty == false) {
                saveBar
            } }
            .onChange(of: store.draft?.date) { _, date in
                if link?.date != date { link = nil }
            }
            .onAppear { visible = true }
            .onDisappear { visible = false }
            .task { await store.open(demo: model.demo) }
            .onChange(of: phase) { _, new in
                if new == .inactive && store.canSave { Task { await store.save() } }
                if visible && new == .active && !model.locked { Task { await store.open(demo: model.demo) } }
            }
            .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
                if visible && !model.locked { Task { await store.refresh() } }
            }
        }
    }

    private func dateBar(_ date: String) -> some View {
        let today = DailyDate.day()
        let yesterday = DailyDate.previous(today)
        let selected = DailyDate.date(date) ?? .now
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                dayButton("Today", today, date)
                dayButton("Yesterday", yesterday, date)
                Button { requestDay(.calendar) } label: {
                    Label("Choose date", systemImage: "calendar").labelStyle(.iconOnly)
                        .frame(minWidth: 44, minHeight: 44)
                }
                .sheet(isPresented: $showCalendar) {
                    NavigationStack {
                        DatePicker("Check-in date", selection: Binding(get: { selected }, set: { value in
                            showCalendar = false
                            Task { await store.refresh(select: DailyDate.day(value)) }
                        }), in: ...Date.now, displayedComponents: .date)
                        .datePickerStyle(.graphical).padding()
                        .navigationTitle("Choose a day").navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { showCalendar = false } }
                        }
                    }.presentationDetents([.medium, .large])
                }
            }
            .disabled(store.busy || store.pending != nil)
            .confirmationDialog("Unsaved check-in for " + date, isPresented: Binding(
                get: { requestedDay != nil },
                set: { if !$0 { requestedDay = nil } }
            ), titleVisibility: .visible, presenting: requestedDay) { destination in
                if store.canSave {
                    Button("Save and continue") {
                        Task {
                            guard store.draft?.date == date, await store.save() else { return }
                            openDay(destination)
                        }
                    }
                }
                Button("Discard changes and continue", role: .destructive) {
                    guard store.draft?.date == date, !store.busy, store.pending == nil else { return }
                    store.discard()
                    openDay(destination)
                }
                Button("Keep editing", role: .cancel) {}
            } message: { _ in
                Text(store.canSave ? "Save your changes before switching dates?" :
                    "Keep editing to resolve the outstanding changes before saving.")
            }
            Text(selected.formatted(.dateTime.weekday(.wide).month(.wide).day().year()))
                .font(.headline).accessibilityIdentifier("daily-date-" + date)
        }
    }

    private func requestDay(_ destination: DayDestination) {
        if store.canSave {
            Task {
                if await store.save() { openDay(destination) }
            }
        } else if store.dirty { requestedDay = destination }
        else { openDay(destination) }
    }

    private func openDay(_ destination: DayDestination) {
        switch destination {
        case .calendar: showCalendar = true
        case .day(let date): Task { await store.refresh(select: date) }
        }
    }

    private func dayButton(_ label: String, _ day: String, _ selected: String) -> some View {
        Button { if day != selected { requestDay(.day(day)) } } label: {
            Text(label).font(.subheadline.bold()).frame(maxWidth: .infinity, minHeight: 44)
                .foregroundStyle(day == selected ? Color.white : Color.primary)
                .background(day == selected ? Color.lagoon : Color(uiColor: .secondarySystemGroupedBackground), in: Capsule())
        }.buttonStyle(.plain)
        .accessibilityAddTraits(day == selected ? .isSelected : [])
        .accessibilityIdentifier("daily-\(label)")
    }

    private var status: some View {
        VStack(alignment: .leading, spacing: 6) {
            if store.busy {
                HStack { ProgressView().controlSize(.small); Text("Updating Daily…") }
            } else if let local = store.local, local.ready {
                Label(local.status, systemImage: "iphone")
                    .foregroundStyle(.secondary).accessibilityIdentifier("local-status")
            } else if model.demo {
                Label("Sample check-in", systemImage: "sparkles").foregroundStyle(.secondary)
            }
            if let notice = store.notice {
                Label(notice, systemImage: "checkmark.circle.fill").foregroundStyle(.tint)
                    .accessibilityIdentifier("daily-notice")
            }
            if let error = store.error {
                Label(error, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color.labFlag)
            }
        }.font(.footnote.weight(.medium))
    }

    private func recovery(_ item: DailyEvent) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("Save unconfirmed", systemImage: "exclamationmark.circle").font(.headline)
            Text("\(item.kind.rawValue) · \(item.amount) mL · \(item.date) at \(item.time)")
            Text("Retrying uses the same entry ID.").font(.footnote).foregroundStyle(.secondary)
            HStack {
                Button("Refresh") { Task { await store.refresh() } }
                Button("Retry") { Task { await store.log(item) } }.disabled(store.draft == nil)
                Button("Dismiss", role: .destructive) { cancelRetry = true }
                    .confirmationDialog("Stop retrying this entry?", isPresented: $cancelRetry, titleVisibility: .visible) {
                        Button("Dismiss", role: .destructive) { store.clearPending() }
                    } message: { Text("Any saved entry stays on this iPhone.") }
            }.buttonStyle(.bordered)
        }.dailyCard()
    }

    private func conflicts(_ day: DailyDraft) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Choose which changes to keep").font(.headline)
            ForEach(day.conflicts, id: \.self) { key in
                let site = day.fields[key] ?? ""
                Text(DailyCheckIn.labels[key] ?? key).font(.subheadline.bold())
                Button("Use saved · \(site.isEmpty ? "Blank" : site)") { store.resolve(key, keepMine: false) }
                Button("Keep mine · \(day[key].isEmpty ? "Blank" : day[key])") { store.resolve(key, keepMine: true) }
            }
        }.buttonStyle(.bordered).disabled(store.busy).dailyCard()
    }

    private var saveBar: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let message = store.draft?.validation ?? store.error {
                Text(message).font(.footnote).foregroundStyle(Color.labFlag)
            } else if store.draft?.conflicts.isEmpty == false {
                Text("Review changes at the top of Daily.").font(.footnote)
            }
            HStack {
                Button("Discard") { discarding = true }.disabled(store.busy || !store.dirty)
                    .confirmationDialog("Discard your check-in changes?", isPresented: $discarding, titleVisibility: .visible) {
                        Button("Discard", role: .destructive) { store.discard() }
                    } message: { Text("Water and urine entries already logged will stay saved.") }
                Spacer()
                Button("Retry save") {
                    Task { await store.save() }
                }
                .buttonStyle(.borderedProminent).disabled(!store.canSave)
                .accessibilityIdentifier("daily-save")
            }
        }.padding(.horizontal, 18).padding(.vertical, 10).background(.regularMaterial)
    }
}

extension View {
    func dailyCard() -> some View {
        padding(16).frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 22))
    }
}
