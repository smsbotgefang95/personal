import Charts
import SwiftUI

struct DailyTrendsView: View {
    let store: DailyStore
    let calendarDate: String?
    let didOpen: (CheckInLink) -> Void

    init(store: DailyStore, calendarDate: String?, didOpen: @escaping (CheckInLink) -> Void) {
        self.store = store
        self.calendarDate = calendarDate
        self.didOpen = didOpen
        _showCalendar = State(initialValue: calendarDate != nil)
    }

    @Environment(\.dismiss) private var dismiss
    @State private var opening: CheckInLink?
    @State private var openError: String?
    @Environment(\.scenePhase) private var phase
    private enum Topic: String, CaseIterable { case sleep = "Sleep", hydration = "Hydration", night = "Night", habits = "Habits", mood = "Mood" }
    @State private var showCalendar = false
    @State private var topic = Topic.sleep
    @State private var range = TrendRange.website
    @State private var history: DailyTrendsData?
    @State private var series: TrendSeries?
    @State private var checked: Date?
    @State private var issue: String?
    @State private var loading = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if !showCalendar {
                    Picker("Charts", selection: $topic) {
                        ForEach(Topic.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }.pickerStyle(.segmented)
                }
                HStack {
                    Button { showCalendar.toggle() } label: {
                        Label(showCalendar ? "Charts" : "Calendar", systemImage: showCalendar ? "chart.xyaxis.line" : "calendar")
                            .font(.subheadline.bold()).frame(minHeight: 44)
                    }.accessibilityIdentifier("trends-calendar")
                    Spacer()
                    if !showCalendar {
                        Menu {
                            Picker("Date range", selection: $range) {
                                ForEach(TrendRange.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                            }
                        } label: {
                            Label(range.rawValue, systemImage: "chevron.down").font(.subheadline.bold())
                        }.accessibilityIdentifier("trends-range")
                    }
                    if loading { ProgressView().controlSize(.small) }
                }
                if let local = store.local, local.ready {
                    Text(local.status).font(.caption).foregroundStyle(.secondary)
                } else if let checked {
                    Text("Updated \(checked.formatted(date: .omitted, time: .shortened))")
                        .font(.caption).foregroundStyle(.secondary)
                }
                if store.dirty || store.pending != nil {
                    Text("Only saved entries appear here. Finish your current Daily entry before opening another date.").font(.footnote).foregroundStyle(.secondary)
                }
                if let issue {
                    Label(issue, systemImage: "exclamationmark.triangle").font(.footnote)
                        .foregroundStyle(Color.labFlag)
                    Button("Try again") { Task { await load() } }.disabled(loading)
                }
                if let series, let history {
                    if showCalendar {
                        MonthlyCompletionView(history: CompletionHistory(rows: history.rows),
                                              selectedDate: calendarDate, open: open)
                    } else {
                        Group {
                            switch topic {
                            case .sleep:
                                ReasonBreakdown(history: series.lateNights, late: true, open: open)
                                sleep(series)
                            case .hydration: hydration(series, history)
                            case .night: night(series)
                            case .habits:
                                ReasonBreakdown(history: series.skippedWorkouts, late: false, open: open)
                                ActivityTrendsView(habits: series.habits)
                            case .mood: MoodTrendView(mood: series.mood, open: open)
                            }
                        }.id(range)
                    }
                } else if loading {
                    Text("Loading saved check-ins…").foregroundStyle(.secondary)
                }
            }
            .padding(16)
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle("Trends")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            Button { Task { await load() } } label: {
                Label("Refresh trends", systemImage: "arrow.clockwise")
            }.disabled(loading)
        }
        .disabled(opening != nil)
        .overlay {
            if opening != nil {
                ProgressView("Opening check-in…")
                    .padding(20).background(.regularMaterial, in: .rect(cornerRadius: 16))
            }
        }
        .alert("Couldn’t open check-in", isPresented: Binding(get: { openError != nil }, set: { if !$0 { openError = nil } })) {
            Button("OK") { openError = nil }
        } message: { Text(openError ?? "") }
        .task(id: opening) {
            guard let target = opening else { return }
            let success = await store.openCheckIn(target.date)
            guard !Task.isCancelled else { return }
            opening = nil
            if success {
                didOpen(target)
                dismiss()
            } else {
                openError = store.error ?? "Refresh Daily and try again."
            }
        }
        .task { await load() }
        .refreshable { await load() }
        .onChange(of: range) { _, next in series = history?.series(next) }
        .onChange(of: phase) { _, value in
            if value == .active { Task { await load() } }
        }
    }

    private func open(_ target: CheckInLink) {
        guard opening == nil else { return }
        if store.dirty || store.pending != nil {
            openError = "Finish your current Daily entry before opening another date."
        } else if store.busy {
            openError = "Daily is updating. Try again when it finishes."
        } else {
            opening = target
        }
    }

    private func load() async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        do {
            let data = try await store.trends()
            history = data
            series = data.series(range)
            checked = .now
            issue = nil
        } catch is CancellationError {
            return
        } catch {
            let reason = (error as? DailyError)?.localizedDescription ?? "Couldn’t load saved history. Try again."
            issue = checked == nil ? reason : "Showing earlier data. " + reason
        }
    }

    @ViewBuilder private func sleep(_ data: TrendSeries) -> some View {
        let label = data.weekly ? "Weekly" : "Daily"
        TrendPlot(title: label + " sleep score", icon: "moon.stars.fill", color: .indigo,
                  summary: data.meanScore.map { "\(formatted($0, 2)) / 100 · \(data.scoreCount) scores" },
                  points: data.sleep, weekly: data.weekly)
        TrendPlot(title: label + " minutes awake", icon: "sunrise.fill", color: .teal,
                  summary: data.meanAwake.map { "\(formatted($0, 0)) min on average" },
                  points: data.awake, unit: " min", weekly: data.weekly)
        Text(data.weekly
             ? "Weeks start Monday. Scores use tracked check-ins. Minutes from waking to getting up use scored days. Overview averages nonzero weekly minutes."
             : "Daily uses tracked check-ins. Minutes from waking to getting up are included on scored days.")
            .font(.footnote).foregroundStyle(.secondary)
    }

    @ViewBuilder private func hydration(_ data: TrendSeries, _ history: DailyTrendsData) -> some View {
        TrendVolumes(source: range == .website ? history.volumes : data.volumes, events: history.events, website: range == .website)
        TrendPlot(title: "Daily water", icon: "drop.fill", color: .blue,
                  summary: data.meanWater.map { "\(formatted($0, 0)) mL on average" },
                  points: data.water, unit: " mL", bars: true)
        Text("Daily water uses calendar dates. The average includes totals of at least 100 mL. Zero stays visible and smaller positive legacy totals are omitted here.")
            .font(.footnote).foregroundStyle(.secondary)
    }

    @ViewBuilder private func night(_ data: TrendSeries) -> some View {
        TrendPlot(title: "Nighttime bathroom trips", icon: "moon.fill", color: .indigo,
                  summary: data.nights.map(\.value).mean.map { "\(formatted($0, 2)) per night · \(data.nights.count) logged" },
                  points: data.nights, bars: true, rolling: true)
        TrendBuckets(title: "Sleep score by trips", icon: "bed.double.fill", groups: data.scoreByTrips,
                     ceiling: 100, color: .indigo, note: "Sleep scores and trips paired by check-in date.")
        TrendBuckets(title: "Trips by last drink", icon: "clock.fill", groups: data.tripsByStop,
                     ceiling: nil, color: .teal, note: "Average trips by last water time on the same check-in. Small groups can vary widely.")
    }
}

private func formatted(_ value: Double, _ places: Int) -> String {
    value.formatted(.number.precision(.fractionLength(places)))
}

private func trendDate(_ key: String, year: Bool = false) -> String {
    guard let date = DailyDate.date(key) else { return key }
    return year ? date.formatted(.dateTime.month(.abbreviated).day().year()) : date.formatted(.dateTime.month(.abbreviated).day())
}

private struct TrendPlot: View {
    let title: String
    let icon: String
    let color: Color
    let summary: String?
    let points: [TrendPoint]
    var unit = ""
    var weekly = false
    var bars = false
    var rolling = false
    @State private var selected: Date?

    private struct Mark: Identifiable {
        let point: TrendPoint
        let date: Date
        let segment: Int
        var id: String { point.id }
    }

    // Split lines at unreported days or weeks instead of interpolating across them.
    private var marks: [Mark] {
        var last: Date?
        var segment = 0
        return points.compactMap { point -> Mark? in
            guard let date = DailyDate.date(point.id) else { return nil }
            if let previous = last, DailyDate.calendar.dateComponents([.day], from: previous, to: date).day != (weekly ? 7 : 1) {
                segment += 1
            }
            last = date
            return Mark(point: point, date: date, segment: segment)
        }
    }

    var body: some View {
        let values = marks
        VStack(alignment: .leading, spacing: 10) {
            Label(title, systemImage: icon).font(.headline).foregroundStyle(color)
            if let summary { Text(summary).font(.subheadline.weight(.medium)).monospacedDigit().accessibilityIdentifier("trend-summary-" + title) }
            if let last = values.last {
                let pick = selected.flatMap { selection in
                    values.min { abs($0.date.timeIntervalSince(selection)) < abs($1.date.timeIntervalSince(selection)) }
                } ?? last
                Chart {
                    ForEach(values) { mark in
                        if bars {
                            BarMark(x: .value("Date", mark.date, unit: .day), y: .value(title, mark.point.value))
                                .foregroundStyle(color.opacity(rolling ? 0.48 : 0.8))
                        } else {
                            LineMark(x: .value("Week or day", mark.date), y: .value(title, mark.point.value),
                                     series: .value("Run", mark.segment))
                                .foregroundStyle(color)
                            PointMark(x: .value("Week or day", mark.date), y: .value(title, mark.point.value))
                                .foregroundStyle(color).symbolSize(values.count > 45 ? 9 : 23)
                        }
                        if let mean = mark.point.second {
                            LineMark(x: .value("Date", mark.date), y: .value("7-night average", mean),
                                     series: .value("Run", mark.segment))
                                .foregroundStyle(Color.teal).lineStyle(StrokeStyle(lineWidth: 2))
                        }
                    }
                    if selected != nil {
                        RuleMark(x: .value("Selected", pick.date)).foregroundStyle(.secondary.opacity(0.45))
                    }
                }
                .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                    AxisGridLine()
                    AxisValueLabel(format: .dateTime.month(.abbreviated).day())
                } }
                .chartYScale(domain: .automatic(includesZero: bars))
                .chartXSelection(value: $selected)
                .frame(height: 165)
                HStack {
                    Text((weekly ? "Week of " : "") + trendDate(pick.id, year: true))
                    Spacer()
                    Text(formatted(pick.point.value, 0) + unit).bold().monospacedDigit()
                }.font(.subheadline)
                if let mean = pick.point.second {
                    Label("7-night average · \(formatted(mean, 2))", systemImage: "line.diagonal")
                        .font(.caption.bold()).foregroundStyle(.teal)
                    Text("Uses recorded check-ins in the last seven nights. Missing nights are skipped.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                DisclosureGroup("All values") {
                    LazyVStack(spacing: 8) {
                        ForEach(points.reversed()) { point in
                            HStack {
                                Text(trendDate(point.id, year: true))
                                Spacer()
                                Text(formatted(point.value, 0) + unit).monospacedDigit()
                            }.font(.footnote)
                        }
                    }.padding(.top, 8)
                }.font(.footnote.bold())
            } else { Text("No records in this period.").foregroundStyle(.secondary) }
        }.dailyCard()
    }
}

private struct TrendVolumes: View {
    let source: [TrendVolume]
    let events: [DailyEvent]
    let website: Bool
    @State private var selected: Date?

    @State private var pairedOnly = false

    private var days: [TrendVolume] {
        let filtered = pairedOnly ? source.filter { $0.water != nil && $0.urine != nil } : source
        return website ? Array(filtered.suffix(14)) : filtered
    }

    private func entries(_ day: TrendVolume) -> [DailyEvent] {
        events.filter { DailyDate.trackingDay($0.date, time: $0.time) == day.id }
    }

    var body: some View {
        let days = self.days
        VStack(alignment: .leading, spacing: 12) {
            Label("Water and urine", systemImage: "drop.halffull").font(.headline)
            Text(website ? "Last 14 logged dates · 6 AM to 6 AM" : "Tracking days run from 6 AM to 6 AM")
                .font(.footnote).foregroundStyle(.secondary)
            Toggle("Both recorded", isOn: $pairedOnly).font(.subheadline)
                .accessibilityIdentifier("trends-paired")
                .onChange(of: pairedOnly) { selected = nil }
            if let last = days.last {
                let pick = selected.flatMap { selection in
                    days.min { abs((DailyDate.date($0.id) ?? selection).timeIntervalSince(selection)) <
                        abs((DailyDate.date($1.id) ?? selection).timeIntervalSince(selection)) }
                } ?? last
                let paired = days.filter { $0.water != nil && $0.urine != nil }
                Chart {
                    ForEach(days) { day in
                        if let date = DailyDate.date(day.id) {
                            if let volume = day.water {
                                BarMark(x: .value("Day", date, unit: .day), y: .value("mL", volume))
                                    .position(by: .value("Type", "Water"))
                                    .foregroundStyle(.blue)
                            }
                            if let volume = day.urine {
                                BarMark(x: .value("Day", date, unit: .day), y: .value("mL", volume))
                                    .position(by: .value("Type", "Urine"))
                                    .foregroundStyle(.orange)
                            }
                        }
                    }
                    if let date = DailyDate.date(pick.id) {
                        RuleMark(x: .value("Selected", date)).foregroundStyle(.secondary.opacity(0.4))
                    }
                }
                .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                    AxisValueLabel(format: .dateTime.month(.abbreviated).day())
                } }
                .chartXSelection(value: $selected)
                .frame(height: 180)
                HStack {
                    let index = days.firstIndex(of: pick) ?? 0
                    Button {
                        selected = DailyDate.date(days[index - 1].id)
                    } label: {
                        Image(systemName: "chevron.left").frame(width: 44, height: 44)
                    }.disabled(index == 0).accessibilityLabel("Previous logged date")
                    Spacer()
                    Text(trendDate(pick.id, year: true)).font(.subheadline.bold())
                    Spacer()
                    Button {
                        selected = DailyDate.date(days[index + 1].id)
                    } label: {
                        Image(systemName: "chevron.right").frame(width: 44, height: 44)
                    }.disabled(index + 1 >= days.count).accessibilityLabel("Next logged date")
                }
                ViewThatFits(in: .horizontal) {
                    HStack { readings(pick) }
                    VStack(alignment: .leading) { readings(pick) }
                }
                DisclosureGroup("Entry timeline") {
                    timeline(pick)
                }.font(.subheadline)
                Divider()
                if paired.isEmpty {
                    Text("No paired dates in this view. Try Both recorded or a longer range.").font(.footnote)
                } else {
                    Text("Dates with both recorded · \(paired.count)").font(.footnote).foregroundStyle(.secondary)
                        .accessibilityIdentifier("trend-paired-count")
                    Text("Water \(paired.reduce(0) { $0 + ($1.water ?? 0) }) mL · Urine \(paired.reduce(0) { $0 + ($1.urine ?? 0) }) mL")
                        .font(.footnote.bold()).monospacedDigit()
                }
            } else { Text(pairedOnly ? "No paired dates in this period." : "No entries in this period.").foregroundStyle(.secondary) }
        }.dailyCard()
    }

    @ViewBuilder private func readings(_ day: TrendVolume) -> some View {
        Label("Water " + (day.water.map { "\($0) mL" } ?? "—"), systemImage: "circle.fill")
            .foregroundStyle(.blue).font(.footnote.bold()).fixedSize()
        Label("Urine " + (day.urine.map { "\($0) mL" } ?? "—"), systemImage: "diamond.fill")
            .foregroundStyle(Color.labFlag).font(.footnote.bold()).fixedSize()
    }

    private func timeline(_ day: TrendVolume) -> some View {
        let list = entries(day)
        let remainder = (day.water ?? 0) - list.reduce(0) { $0 + ($1.amountMl ?? 0) }
        return VStack(alignment: .leading, spacing: 10) {
            ForEach(list, id: \.timelineID) { event in
                HStack {
                    Text(event.time + (event.date == day.id ? "" : " +1"))
                    Text(event.kind.rawValue)
                    Spacer()
                    Text("\(event.amount) mL")
                }
            }
            if remainder > 0 { Text("Water without a time · \(remainder) mL") }
            if list.isEmpty { Text("No timed entries.") }
            if list.contains(where: { $0.date != day.id }) {
                Text("+1 means the next morning.").foregroundStyle(.secondary)
            }
        }.font(.footnote).monospacedDigit().padding(.top, 8)
    }
}

private extension DailyEvent {
    var timelineID: String { kind.rawValue + "-" + id }
}

private struct TrendBuckets: View {
    let title: String
    let icon: String
    let groups: [TrendBucket]
    let ceiling: Double?
    let color: Color
    let note: String

    var body: some View {
        let scale = ceiling ?? max(1, groups.compactMap { $0.values.mean }.max() ?? 0)
        VStack(alignment: .leading, spacing: 14) {
            Label(title, systemImage: icon).font(.headline)
            ForEach(groups) { group in
                VStack(alignment: .leading, spacing: 5) {
                    HStack {
                        Text(group.id)
                        Text("· \(group.values.count) logged").font(.caption).foregroundStyle(.secondary)
                        Spacer()
                        Text(group.values.mean.map { formatted($0, 2) } ?? "—").bold().monospacedDigit()
                    }.font(.subheadline)
                    if let mean = group.values.mean {
                        GeometryReader { proxy in
                            Capsule().fill(color.opacity(0.12))
                                .overlay(alignment: .leading) {
                                    Capsule().fill(color).frame(width: proxy.size.width * min(1, mean / scale))
                                }
                        }.frame(height: 6)
                    }
                }.accessibilityElement(children: .combine)
            }
            Text(note).font(.footnote).foregroundStyle(.secondary)
        }.dailyCard()
    }
}
