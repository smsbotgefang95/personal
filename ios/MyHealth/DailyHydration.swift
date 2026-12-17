import SwiftUI

struct DailyHydration: View {
    let store: DailyStore
    let day: DailyDraft
    @State private var adding: DailyKind?
    @State private var editing: DailyEvent?
    @State private var expanded: Set<DailyKind> = []
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        TimelineView(.everyMinute) { timeline in
            let totals = DailyTotals(day: day, events: store.events, now: timeline.date)
            let today = DailyDate.day(timeline.date) == day.date
            VStack(spacing: 16) {
                card(.water, total: totals.waterMl, entries: totals.water, today: today,
                     note: totals.unitemized > 0 ? "\(totals.unitemized) mL recorded only in the daily total" : nil)
                card(.urine, total: totals.urineMl, entries: totals.urine, today: today,
                     note: totals.urineDay == day.date ? "6 am to 6 am" : "Since 6 am yesterday")
            }
            .sheet(item: $adding) { kind in
                DailyEventEditor(store: store, kind: kind, day: day.date)
            }
            .sheet(item: $editing) { entry in
                DailyEventEditor(store: store, kind: entry.kind, day: entry.date, original: entry)
            }
            .onChange(of: day.date) { expanded.removeAll() }
        }
    }

    private func card(_ kind: DailyKind, total: Int, entries: [DailyEvent], today: Bool, note: String?) -> some View {
        let tint: Color = kind == .water ? .blue : .indigo
        let icon = kind == .water ? "drop.fill" : "toilet.fill"
        return VStack(alignment: .leading, spacing: 12) {
            ViewThatFits {
                HStack {
                    Label(kind.rawValue, systemImage: icon).foregroundStyle(tint).font(.headline).fixedSize()
                    Spacer()
                    amount(total, kind)
                }
                VStack(alignment: .leading, spacing: 6) {
                    Label(kind.rawValue, systemImage: icon).foregroundStyle(tint).font(.headline)
                    amount(total, kind)
                }
            }
            if today {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6),
                                         count: typeSize.isAccessibilitySize ? 2 : 4), spacing: 8) {
                    ForEach(kind.presets, id: \.self) { amount in
                        Button {
                            let now = Date()
                            guard DailyDate.day(now) == day.date else { Task { await store.refresh() }; return }
                            Task { await store.log(kind.event(amount, at: now)) }
                        } label: {
                            Text("+\(amount)").font(.subheadline.bold()).monospacedDigit()
                                .lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth: .infinity, minHeight: 44)
                                .background(tint.opacity(0.12), in: .rect(cornerRadius: 13))
                        }
                        .accessibilityLabel("Log \(amount) mL of \(kind.rawValue.lowercased())")
                        .accessibilityIdentifier("daily-\(kind.rawValue)-\(amount)")
                    }
                    Button { adding = kind } label: {
                        Image(systemName: "plus.circle.fill").font(.title2)
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .background(tint.opacity(0.12), in: .rect(cornerRadius: 13))
                    }.accessibilityLabel("Custom \(kind.rawValue.lowercased()) entry")
                        .accessibilityIdentifier("daily-custom-\(kind.rawValue)")
                }.buttonStyle(.plain).foregroundStyle(tint)
                    .disabled(store.busy || store.pending != nil)
            } else {
                Button { adding = kind } label: {
                    Label("Add \(kind.rawValue.lowercased())", systemImage: "plus.circle.fill")
                }.buttonStyle(.bordered).tint(tint).disabled(store.busy || store.pending != nil)
            }
            if let note {
                Text(note).font(.caption).foregroundStyle(.secondary)
            }
            if let first = entries.first {
                let shown = expanded.contains(kind)
                Button {
                    if shown { expanded.remove(kind) }
                    else { expanded.insert(kind) }
                } label: {
                    HStack(spacing: 8) {
                        Text("\(entries.count) \(entries.count == 1 ? "entry" : "entries") · Last at \(first.time)")
                            .foregroundStyle(.secondary)
                        Spacer(minLength: 0)
                        Label(shown ? "Hide" : "Edit", systemImage: shown ? "chevron.up" : "pencil")
                            .fontWeight(.semibold).foregroundStyle(tint).fixedSize()
                    }
                    .font(.subheadline).frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint(shown ? "Hide entries" : "Show entries to edit or delete")
                .accessibilityIdentifier("daily-history-\(kind.rawValue)")
                if shown {
                    ForEach(entries) { item in
                        Divider()
                        Button { editing = item } label: {
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(item.date == day.date ? item.time : "\(item.date) · \(item.time)")
                                        .monospacedDigit()
                                    let details = [item.color, item.urgency].compactMap { $0 }.filter { !$0.isEmpty }
                                    if !details.isEmpty {
                                        Text(details.joined(separator: " · ")).font(.caption).foregroundStyle(.secondary)
                                    }
                                }
                                Spacer(minLength: 0)
                                Text("\(item.amount) mL").monospacedDigit().fontWeight(.medium)
                                Image(systemName: "pencil.circle.fill").font(.title2)
                                    .foregroundStyle(tint).accessibilityHidden(true)
                            }
                            .frame(minHeight: 46)
                            .contentShape(Rectangle())
                        }
                        .font(.subheadline).buttonStyle(.plain)
                        .disabled(store.busy || store.pending != nil)
                        .accessibilityHint("Edit or delete this entry")
                        .accessibilityIdentifier("daily-edit-\(kind.rawValue)-\(item.id)")
                    }
                }
            }
        }.dailyCard()
    }

    private func amount(_ total: Int, _ kind: DailyKind) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(total.formatted()).font(.system(.title2, design: .rounded, weight: .bold))
                .monospacedDigit().accessibilityIdentifier("daily-total-\(kind.rawValue)")
            Text("mL").foregroundStyle(.secondary).font(.subheadline)
        }.fixedSize()
    }
}

private struct DailyEventEditor: View {
    let store: DailyStore
    let kind: DailyKind
    let original: DailyEvent?
    @Environment(HealthModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var date: Date
    @State private var amount: String
    @State private var color: String
    @State private var urgency: String
    @State private var confirmDelete = false
    @State private var submitting = false
    @State private var failure: String?

    init(store: DailyStore, kind: DailyKind, day: String, original: DailyEvent? = nil) {
        self.store = store
        self.kind = kind
        self.original = original
        let initial = original.flatMap { DailyDate.date($0.date, time: $0.time) }
        _date = State(initialValue: initial ?? (day == DailyDate.day() ? .now : DailyDate.date(day) ?? .now))
        _amount = State(initialValue: original.map { String($0.amount) } ?? "")
        _color = State(initialValue: original?.color ?? "")
        _urgency = State(initialValue: original?.urgency ?? "")
    }

    private var stale: Bool {
        guard let original, !submitting else { return false }
        return !store.events.contains(original)
    }

    private var draft: DailyEvent? {
        guard let volume = Int(amount), (kind.minimum...5000).contains(volume) else { return nil }
        guard date <= .now else { return nil }
        if let original {
            let updated = original.edited(date: DailyDate.day(date), time: DailyDate.time(date),
                                          amount: volume, color: color, urgency: urgency)
            return updated.sameDetails(as: original) ? nil : updated
        }
        return kind.event(volume, at: date, color: color, urgency: urgency)
    }

    private func dayShortcut(_ title: String, day: String) -> some View {
        Button(title) {
            if let changed = DailyDate.date(day, time: DailyDate.time(date)) { date = changed }
        }
        .buttonStyle(.bordered).controlSize(.small)
        .disabled(DailyDate.day(date) == day)
        .accessibilityIdentifier("daily-edit-\(title)")
    }

    private var blocked: Bool { submitting || store.busy || stale || store.pending != nil }

    var body: some View {
        NavigationStack {
            Form {
                if let message = stale ? "This entry changed. Close this editor and open the latest entry." : failure {
                    Label(message, systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(Color.labFlag).font(.callout)
                }
                Section {
                    LabeledContent("Amount") {
                        TextField("250", text: $amount).keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing).accessibilityIdentifier("daily-amount")
                        Text("mL").foregroundStyle(.secondary)
                    }
                    if original != nil {
                        DatePicker("Date", selection: $date, in: ...Date.now, displayedComponents: .date)
                            .accessibilityIdentifier("daily-edit-date")
                        HStack {
                            Spacer()
                            dayShortcut("Yesterday", day: DailyDate.previous(DailyDate.day()))
                            dayShortcut("Today", day: DailyDate.day())
                        }
                        DatePicker("Time", selection: $date, displayedComponents: .hourAndMinute)
                            .accessibilityIdentifier("daily-edit-time")
                    } else {
                        DatePicker("When", selection: $date, in: ...Date.now)
                    }
                } footer: {
                    if original == nil {
                        Text("Enter \(kind.minimum)–5000 mL. This saves one entry immediately.")
                    } else if date > .now {
                        Text("Choose a date and time that have already passed.").foregroundStyle(Color.labFlag)
                    } else if let original, original.date != DailyDate.day(date) {
                        Text("Move this entry from \(original.date) to \(DailyDate.day(date)). Both days’ totals will update.")
                    } else {
                        Text("Enter \(kind.minimum)–5000 mL. " + (model.demo ? "Sample entry only." : "Changes are saved on this iPhone."))
                    }
                }
                if kind == .urine {
                    Section("Optional details") {
                        detailPicker("Color", selection: $color, choices: ["Colorless", "Pale yellow", "Yellow", "Dark yellow"])
                        detailPicker("Urgency", selection: $urgency, choices: ["Mild", "Moderate", "Strong"])
                    }
                    let day = DailyDate.day(date)
                    let tracking = DailyDate.trackingDay(day, time: DailyDate.time(date))
                    if tracking != day {
                        Text("Visits before 6 am count toward \(tracking).").foregroundStyle(.secondary)
                    }
                }
                if let original {
                    Section {
                        Button(role: .destructive) { confirmDelete = true } label: {
                            Label("Delete entry", systemImage: "trash")
                        }
                        .disabled(blocked)
                        .accessibilityIdentifier("daily-delete-event")
                        .alert("Delete this \(kind.rawValue.lowercased()) entry?", isPresented: $confirmDelete) {
                            Button("Delete entry", role: .destructive) { commit(original, replacement: nil) }
                            Button("Cancel", role: .cancel) {}
                        } message: {
                            let location = model.demo ? "from sample data" : "from My Health"
                            Text("Remove \(original.amount) mL on \(original.date) at \(original.time) \(location)?")
                        }
                    }
                }
            }
            .disabled(submitting || stale)
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle((original == nil ? "Log " : "Edit ") + kind.rawValue)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(stale ? "Close" : "Cancel") { dismiss() }.disabled(submitting)
                }
                ToolbarItem(placement: .confirmationAction) {
                    if submitting {
                        ProgressView().accessibilityLabel("Updating entry")
                    } else {
                        Button(original == nil ? "Log" : "Save") {
                            guard let event = draft, !blocked else { return }
                            if let original {
                                commit(original, replacement: event)
                            } else {
                                Task { await store.log(event) }
                                dismiss()
                            }
                        }.disabled(blocked || draft == nil).accessibilityIdentifier("daily-submit-event")
                    }
                }
            }
        }
        .interactiveDismissDisabled(submitting)
        .overlay { if phase != .active { Rectangle().fill(.tide).ignoresSafeArea() } }
    }

    private func detailPicker(_ title: String, selection: Binding<String>, choices: [String]) -> some View {
        Picker(title, selection: selection) {
            Text("Not recorded").tag("")
            if !selection.wrappedValue.isEmpty && !choices.contains(selection.wrappedValue) {
                Text(selection.wrappedValue).tag(selection.wrappedValue)
            }
            ForEach(choices, id: \.self) { Text($0).tag($0) }
        }
    }

    private func commit(_ entry: DailyEvent, replacement: DailyEvent?) {
        guard !blocked else { return }
        submitting = true
        failure = nil
        Task {
            let saved: Bool
            if let replacement {
                saved = await store.update(entry, to: replacement)
            } else {
                saved = await store.delete(entry)
            }
            submitting = false
            if saved { dismiss() }
            else { failure = store.error ?? "Refresh Daily before trying again." }
        }
    }
}
