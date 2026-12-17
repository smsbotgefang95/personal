import SwiftUI

struct Dashboard: View {
    @AppStorage(LabChinese.preference) private var chinese = true
    let reviewLabs: () -> Void
    @Environment(HealthModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize
    private let order: [Metric] = [.weight, .bloodPressure, .steps, .exercise, .restingHeartRate, .sleepScore, .sleep]

    var body: some View {
        let sleep = model.readings(for: .sleep)
        let empty = model.readings.isEmpty
        let flagged = model.labSeries.filter { $0.latestAssessment.isFlagged }
        let items = empty ? Metric.loggable : order.filter { $0 != .sleep || sleep.isEmpty }
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    if !model.demo { PeriodHistoryCard() }
                    if !flagged.isEmpty {
                        Button(action: reviewLabs) {
                            HStack(spacing: 12) {
                                Image(systemName: "flag.fill").font(.title3)
                                    .foregroundStyle(Color.labFlag)
                                    .frame(width: 40, height: 40)
                                    .background(Color.labFlag.opacity(0.12), in: Circle())
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(flagged.count == 1 ? "1 lab result flagged" : "\(flagged.count) lab results flagged")
                                        .font(.headline)
                                    Text("Latest per test · " + flagged.map { chinese ? (LabChinese.names[$0.name] ?? $0.name) : $0.name }.joined(separator: ", "))
                                        .font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                                }
                                Spacer(minLength: 4)
                                Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(.secondary)
                            }
                            .padding().background(.background, in: .rect(cornerRadius: 20))
                        }.buttonStyle(.plain).accessibilityIdentifier("todayLabFlags")
                    }
                    if !sleep.isEmpty {
                        NavigationLink(value: Metric.sleep) {
                            SleepHighlight(readings: sleep, goal: model.profile.sleepGoalMinutes)
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("card-sleep")
                    } else if empty && !model.useHealth {
                        welcome
                    }
                    if !model.demo && (model.useHealth || !empty) {
                        syncInfo
                    }
                    if model.profile == HealthProfile() && !model.demo {
                        Button { model.sheet = .profile } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "person.crop.circle").font(.title)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text("Set up your profile").font(.headline)
                                    Text("Choose units and personal goals.").font(.subheadline).foregroundStyle(.secondary)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(.caption.bold())
                            }
                            .padding().background(.background, in: .rect(cornerRadius: 20))
                        }.buttonStyle(.plain).accessibilityIdentifier("setupProfile")
                    }
                    Text(empty ? "Log a reading" : "Latest readings")
                        .font(.title3.bold()).accessibilityAddTraits(.isHeader)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12),
                                             count: typeSize.isAccessibilitySize ? 1 : 2), spacing: 12) {
                        ForEach(items) { metric in
                            let latest = model.readings.first { $0.metric == metric }
                            if latest == nil && metric.canLog {
                                Button { model.sheet = .entry(metric, nil) } label: {
                                    MetricTile(metric: metric, item: nil, pounds: model.profile.usePounds)
                                }
                                .accessibilityIdentifier("add-\(metric.id)")
                            } else {
                                NavigationLink(value: metric) {
                                    MetricTile(metric: metric, item: latest, pounds: model.profile.usePounds)
                                }
                                .accessibilityIdentifier("card-\(metric.id)")
                            }
                        }
                    }.buttonStyle(.plain)
                    if model.canPreview {
                        Button("Explore sample data") { model.preview() }
                            .frame(maxWidth: .infinity).padding(.vertical, 8)
                            .accessibilityIdentifier("tryDemo")
                    }
                }
                .padding(.horizontal, 18).padding(.vertical, 12)
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationDestination(for: Metric.self) { MetricDetail(metric: $0) }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar(.hidden, for: .navigationBar)
            .refreshable { await model.refresh() }
        }
    }

    private var header: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(Date.now.formatted(.dateTime.weekday(.wide).month(.wide).day()).uppercased())
                    .font(.caption.bold()).tracking(1).foregroundStyle(.secondary)
                Text(model.profile.name.isEmpty ? "My Health" : "Hello, \(model.profile.name)")
                    .font(.largeTitle.bold()).lineLimit(2).minimumScaleFactor(0.75)
                    .accessibilityAddTraits(.isHeader)
            }
            Spacer()
            AddMenu()
        }
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 14) {
            HealthMark().frame(width: 46, height: 46)
            Text("Your day at a glance").font(.title2.bold())
            Text("Bring your sleep, activity and vital signs together. Choose what to share or add readings by hand.")
                .font(.subheadline).lineSpacing(3)
            Button { model.sheet = .access } label: {
                Label(model.busy ? "Checking Apple Health…" : "Connect Apple Health", systemImage: model.busy ? "hourglass" : "heart.fill")
                    .font(.headline).foregroundStyle(Color(red: 0, green: 0.29, blue: 0.27))
                    .padding(14).frame(maxWidth: .infinity)
                    .background(Color.seaGlass, in: Capsule())
            }
            .disabled(model.busy)
            .accessibilityIdentifier("setupHealth")
        }
        .padding(22).foregroundStyle(.white)
        .background(.tide, in: .rect(cornerRadius: 26))
    }

    private var syncInfo: some View {
        Button { model.sheet = .access } label: {
            HStack(spacing: 7) {
                if model.busy {
                    ProgressView().controlSize(.small)
                    Text("Checking Apple Health…")
                } else if !model.useHealth {
                    Label("Connect Apple Health", systemImage: "heart.fill")
                } else if !model.snapshot.failed.isEmpty {
                    Label("Some readings couldn’t load. Review access.", systemImage: "exclamationmark.circle")
                } else if model.snapshot.readings.isEmpty {
                    Label("No readings from Apple Health. Review access.", systemImage: "heart")
                } else if let date = model.lastRefresh {
                    Image(systemName: "heart.fill")
                    Text("Apple Health · Checked \(date.formatted(date: .omitted, time: .shortened))")
                }
                Spacer()
                Image(systemName: "chevron.right").font(.caption2.bold())
            }.font(.subheadline.weight(.medium)).contentShape(Rectangle())
        }
        .disabled(model.busy)
    }
}

private struct SleepHighlight: View {
    let readings: [Reading]
    let goal: Int?

    var body: some View {
        let latest = readings[0]
        let calendar = Calendar.current
        let lastDay = calendar.startOfDay(for: latest.date)
        let days = (-6...0).compactMap { calendar.date(byAdding: .day, value: $0, to: lastDay) }
        let scale = max(1, readings.prefix(7).map(\.value).max() ?? 1, Double(goal ?? 0))
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Label("Sleep", systemImage: "moon.stars.fill").foregroundStyle(Color.seaGlass)
                Spacer()
                Text(calendar.isDateInToday(latest.date) ? "Today" : latest.date.formatted(.dateTime.month().day().year()))
                Image(systemName: "chevron.right").font(.caption.bold())
            }.font(.subheadline.weight(.semibold))
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .bottom) { total(latest); Spacer(); goalLabel }
                VStack(alignment: .leading) { total(latest); goalLabel }
            }
            HStack(alignment: .bottom, spacing: 12) {
                ForEach(days, id: \.self) { day in
                    let sample = readings.prefix(7).first { calendar.isDate($0.date, inSameDayAs: day) }
                    let duration = sample?.value ?? 0
                    VStack(spacing: 8) {
                        ZStack(alignment: .bottom) {
                            Capsule().fill(.white.opacity(0.1)).frame(height: 56)
                            if sample != nil {
                                Capsule().fill(day == lastDay ? Color.seaGlass : Color.white.opacity(0.74))
                                    .frame(height: max(3, 56 * duration / scale))
                            }
                        }
                        .frame(maxWidth: 24)
                        Text(day.formatted(.dateTime.weekday(.abbreviated)))
                            .font(.caption2.bold()).lineLimit(1).minimumScaleFactor(0.6)
                    }.frame(maxWidth: .infinity)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(day.formatted(date: .abbreviated, time: .omitted))
                    .accessibilityValue(sample.map { Metric.sleep.display($0, pounds: false) } ?? "No reading")
                }
            }
        }
        .padding(20).foregroundStyle(.white)
        .background(.tide, in: .rect(cornerRadius: 26))
    }

    private func total(_ reading: Reading) -> some View {
        Text(Metric.sleep.display(reading, pounds: false))
            .font(.system(.largeTitle, design: .rounded, weight: .bold))
            .fixedSize()
    }

    @ViewBuilder private var goalLabel: some View {
        if let goal {
            Text("Goal \(goal / 60)h \(goal % 60)m").font(.subheadline.weight(.medium))
                .foregroundStyle(Color.seaGlass).fixedSize().padding(.bottom, 5)
        }
    }
}

private struct MetricTile: View {
    let metric: Metric
    let item: Reading?
    let pounds: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                metric.badge
                Spacer()
                Image(systemName: item == nil && metric.canLog ? "plus" : "chevron.right")
                    .font(.caption.weight(.bold)).foregroundStyle(.tertiary).accessibilityHidden(true)
            }
            Text(metric.title).font(.subheadline.weight(.medium))
                .lineLimit(1).minimumScaleFactor(0.75)
            if let item {
                ReadingLabel(item: item, pounds: pounds).font(.title2)
                Text(stamp(item)).font(.caption).foregroundStyle(.secondary)
            } else {
                Text(metric.canLog ? "Add reading" : "No data")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
        }
        .padding(15).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 20))
        .contentShape(Rectangle()).accessibilityElement(children: .combine)
    }

    private func stamp(_ reading: Reading) -> String {
        let calendar = Calendar.current
        if calendar.isDateInToday(reading.date) {
            if metric == .steps || metric == .exercise || metric == .sleepScore { return "Today" }
            return "Today, " + reading.date.formatted(date: .omitted, time: .shortened)
        }
        if calendar.isDateInYesterday(reading.date) { return "Yesterday" }
        return reading.date.formatted(date: .abbreviated, time: .omitted)
    }
}

private struct PeriodHistoryCard: View {
    @Environment(HealthModel.self) private var model
    var body: some View {
        if let history = model.periods {
            NavigationLink {
                PeriodTracker()
            } label: {
                HStack(spacing: 12) {
                    Image(systemName: "drop.fill").foregroundStyle(.pink).font(.title2)
                        .frame(width: 42, height: 42).background(.pink.opacity(0.1), in: Circle())
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Period history").font(.headline)
                        if let day = history.entries.last?.first {
                            Text(history.ongoing ? "Ongoing since \(day)" : "Latest recorded start · \(day)")
                                .font(.subheadline).foregroundStyle(.secondary)
                        } else { Text("Log a period").foregroundStyle(.secondary) }
                    }
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(.secondary)
                }.padding().background(.background, in: .rect(cornerRadius: 20))
            }.buttonStyle(.plain).accessibilityIdentifier("period-history")
        } else {
            Button("Couldn’t read period history. Tap to retry.") { model.reloadPeriods() }
        }
    }
}

private struct PeriodDraft: Identifiable {
    let id = UUID()
    let original: PeriodHistory
    let index: Int?
    let title: String
    var start: Date
    var end: Date
    var active: Bool

    init(_ history: PeriodHistory, index: Int? = nil, ending: Bool = false) {
        original = history
        self.index = index
        let days = index.map { history.entries[$0] }
        start = days.flatMap { PeriodHistory.date($0[0]) } ?? .now
        end = ending ? .now : (days.flatMap { PeriodHistory.date($0.last!) } ?? .now)
        active = !ending && (index == nil ? !history.ongoing : history.ongoing && index == history.entries.indices.last)
        title = ending ? "Period Ended" : (index == nil ? "Period Started" : "Edit period")
    }
}

private struct PeriodTracker: View {
    @Environment(HealthModel.self) private var model
    @Environment(AutomaticBackups.self) private var backups
    @State private var draft: PeriodDraft?
    @State private var month = Date.now

    var body: some View {
        List {
            if let history = model.periods {
                Section {
                    if history.ongoing, let latest = history.entries.last {
                        Text("Ongoing since \(latest[0])").font(.headline)
                        Button("Period Ended") {
                            draft = PeriodDraft(history, index: history.entries.indices.last, ending: true)
                        }.buttonStyle(.borderedProminent)
                        Button("Add a past period") { draft = PeriodDraft(history) }
                    } else {
                        Button { draft = PeriodDraft(history) } label: {
                            Label("Period Started", systemImage: "plus.circle.fill")
                        }.buttonStyle(.borderedProminent)
                    }
                } footer: {
                    Text(history.ongoing ? "Only recorded days are highlighted. Choose the last day when your period ends." : "Choose today or an earlier start. You can also enter a past period with an end date.")
                }
                Section {
                    PeriodCalendar(month: $month, recorded: Set(history.entries.joined()))
                } footer: {
                    Label("Recorded period days", systemImage: "drop.fill").foregroundStyle(.pink)
                }
                Section {
                    ForEach(history.entries.indices.reversed(), id: \.self) { i in
                        let days = history.entries[i]
                        Button {
                            month = PeriodHistory.date(days[0])!
                            draft = PeriodDraft(history, index: i)
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(days.count == 1 ? days[0] : "\(days[0]) – \(days.last!)")
                                        .font(.headline).foregroundStyle(.primary)
                                    Text(history.ongoing && i == history.entries.indices.last ? "Ongoing" : (days.count == 1 ? "1 recorded day" : "\(days.count) recorded days"))
                                        .font(.subheadline).foregroundStyle(.secondary)
                                }
                                Spacer()
                                Image(systemName: "pencil").foregroundStyle(Color.lagoon)
                            }
                        }.buttonStyle(.plain)
                    }
                } header: {
                    Text("\(history.entries.count) periods · \(history.entries.joined().count) recorded days")
                } footer: {
                    Text(backups.enabled ? "Automatic backup · \(backups.status)" : "Automatic backup is off.")
                }
            }
        }
        .navigationTitle("Period history")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $draft) { item in
            PeriodEditor(draft: item) { month = $0 }
        }
    }
}

private struct PeriodCalendar: View {
    @Binding var month: Date
    let recorded: Set<String>
    private let cal = PeriodHistory.calendar
    private func shift(_ n: Int) { month = cal.date(byAdding: .month, value: n, to: month)! }

    var body: some View {
        let first = cal.dateInterval(of: .month, for: month)!.start
        let offset = (cal.component(.weekday, from: first) - cal.firstWeekday + 7) % 7
        let count = cal.range(of: .day, in: .month, for: first)!.count
        VStack(spacing: 12) {
            HStack {
                Button { shift(-1) } label: { Image(systemName: "chevron.left").frame(width: 40, height: 40) }
                    .accessibilityLabel("Previous month")
                Spacer()
                Button { month = .now } label: { Text(month.formatted(.dateTime.month(.wide).year())).font(.headline) }
                    .accessibilityHint("Show current month")
                Spacer()
                Button { shift(1) } label: { Image(systemName: "chevron.right").frame(width: 40, height: 40) }
                    .accessibilityLabel("Next month").disabled(cal.isDate(month, equalTo: .now, toGranularity: .month))
            }.buttonStyle(.borderless)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 2), count: 7), spacing: 6) {
                ForEach(0..<7, id: \.self) { i in
                    Text(cal.veryShortStandaloneWeekdaySymbols[(cal.firstWeekday - 1 + i) % 7])
                        .font(.caption.bold()).foregroundStyle(.secondary)
                }
                ForEach(0..<offset, id: \.self) { _ in Color.clear.frame(height: 1) }
                ForEach(0..<count, id: \.self) { i in
                    let date = cal.date(byAdding: .day, value: i, to: first)!
                    let marked = recorded.contains(PeriodHistory.key(date))
                    Text("\(i + 1)").font(.subheadline.weight(marked ? .bold : .regular))
                        .minimumScaleFactor(0.6).lineLimit(1).frame(maxWidth: .infinity).frame(height: 35)
                        .background(marked ? Color.pink.opacity(0.23) : .clear, in: Circle())
                        .overlay(Circle().stroke(cal.isDateInToday(date) ? Color.lagoon : .clear, lineWidth: 1.5))
                        .accessibilityLabel(date.formatted(date: .long, time: .omitted) + (marked ? ", recorded period day" : ""))
                }
            }
        }
    }
}

private struct PeriodEditor: View {
    @Environment(HealthModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var draft: PeriodDraft
    let didSave: (Date) -> Void
    @State private var deleting = false
    @State private var message: String?

    private func save(delete: Bool = false) {
        do {
            let next = delete ? draft.original.removing(draft.index!) :
                try draft.original.updating(draft.index, start: draft.start, end: draft.active && draft.index == nil ? draft.start : draft.end, active: draft.active)
            try model.savePeriods(next, replacing: draft.original)
            didSave(draft.end)
            dismiss()
        } catch { message = error.localizedDescription }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker("First day", selection: $draft.start, in: ...Date.now, displayedComponents: .date)
                        .onChange(of: draft.start) { old, new in
                            if draft.end < new || (draft.active && (draft.index == nil || PeriodHistory.key(draft.end) == PeriodHistory.key(old))) { draft.end = new }
                        }
                    Toggle("Still ongoing", isOn: $draft.active)
                    if !draft.active || draft.index != nil {
                        DatePicker(draft.active ? "Recorded through" : "Last day", selection: $draft.end,
                                   in: ...Date.now, displayedComponents: .date)
                    }
                } footer: {
                    Text(draft.active ? "Use Period Ended later to record the remaining days." : "The first and last day are both included.")
                }
                if let i = draft.index {
                    Section("Previously recorded days") {
                        Text(draft.original.entries[i].joined(separator: " · ")).font(.subheadline)
                    }
                    Section {
                        Button("Delete period", role: .destructive) { deleting = true }
                            .confirmationDialog("Delete this period and all its recorded days?", isPresented: $deleting, titleVisibility: .visible) {
                                Button("Delete period", role: .destructive) { save(delete: true) }
                            }
                    }
                }
                if let message { Text(message).foregroundStyle(.red) }
            }
            .navigationTitle(draft.title).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { save() } }
            }
        }
    }
}
