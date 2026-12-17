import SwiftUI
import Charts

struct ActivityTrendsView: View {
    let habits: [HabitTrend]
    @State private var selected = DailyHabit.workout
    @State private var week: Date?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Workouts and habits", systemImage: "figure.run").font(.headline)
            Text("Choose a habit to see its weekly chart. Only Yes and No count toward the rate.")
                .font(.footnote).foregroundStyle(.secondary)
            ForEach(habits) { habit in
                Button {
                    selected = habit.id
                    week = nil
                } label: {
                    VStack(spacing: 7) {
                        ViewThatFits(in: .horizontal) {
                            HStack { name(habit); Spacer(); rate(habit) }
                            VStack(alignment: .leading) { name(habit); rate(habit) }
                        }
                        ProgressView(value: Double(habit.total.yes), total: Double(max(1,habit.total.total)))
                            .tint(selected == habit.id ? Color.teal : .secondary)
                            .accessibilityHidden(true)
                    }.frame(minHeight: 44).contentShape(Rectangle())
                }.buttonStyle(.plain)
                    .accessibilityIdentifier("habit-" + habit.id.rawValue)
                    .accessibilityLabel(habit.id.label)
                    .accessibilityValue(habit.total.caption)
                    .accessibilityAddTraits(selected == habit.id ? .isSelected : [])
            }
        }.dailyCard()
        if let habit = habits.first(where: { $0.id == selected }) {
            VStack(alignment: .leading, spacing: 10) {
                Text("Weekly · " + selected.label).font(.headline)
                if let last = habit.weeks.last {
                    let pick = week.flatMap { date in
                        habit.weeks.min { distance($0, date) < distance($1, date) }
                    } ?? last
                    chart(habit, pick: pick)
                    Text("Week of " + (DailyDate.date(pick.id)?.formatted(.dateTime.month(.abbreviated).day().year()) ?? pick.id))
                        .font(.subheadline.bold())
                    Text("\(pick.count.percent)% · \(pick.count.yes) done · \(pick.count.no) skipped")
                        .monospacedDigit().font(.subheadline)
                        .accessibilityIdentifier("habit-week-summary")
                    Text("Weeks start Monday. Only dates in the selected range count.").font(.footnote).foregroundStyle(.secondary)
                    DisclosureGroup("All weeks") {
                        LazyVStack(spacing: 10) {
                            ForEach(habit.weeks.reversed()) { item in
                                HStack {
                                    Text(item.id)
                                    Spacer()
                                    Text(item.count.caption)
                                }.font(.footnote).monospacedDigit()
                            }
                        }.padding(.top, 8)
                    }
                } else { Text("No Yes or No answers in this period.").foregroundStyle(.secondary) }
            }.dailyCard()
        }
    }

    private func name(_ habit: HabitTrend) -> some View {
        Label(habit.id.label, systemImage: selected == habit.id ? "checkmark.circle.fill" : "circle")
            .font(.subheadline.bold()).fixedSize(horizontal: true, vertical: false)
            .foregroundStyle(selected == habit.id ? AnyShapeStyle(.tint) : AnyShapeStyle(.primary))
    }

    private func rate(_ habit: HabitTrend) -> some View {
        Text(habit.total.caption).font(.footnote.weight(.medium)).monospacedDigit()
            .fixedSize(horizontal: true, vertical: false)
    }

    private func distance(_ item: HabitWeek, _ date: Date) -> TimeInterval {
        abs((DailyDate.date(item.id) ?? date).timeIntervalSince(date))
    }

    private func chart(_ habit: HabitTrend, pick: HabitWeek) -> some View {
        Chart {
            ForEach(habit.weeks) { item in
                if let date = DailyDate.date(item.id) {
                    BarMark(x: .value("Week starting", date), y: .value("Days", item.count.yes))
                        .foregroundStyle(by: .value("Answer", "Done"))
                    BarMark(x: .value("Week starting", date), y: .value("Days", item.count.no))
                        .foregroundStyle(by: .value("Answer", "Skipped"))
                }
            }
            if week != nil, let date = DailyDate.date(pick.id) {
                RuleMark(x: .value("Week", date)).foregroundStyle(.secondary.opacity(0.6))
            }
        }
        .chartForegroundStyleScale(["Done": Color.teal, "Skipped": Color.orange])
        .chartYScale(domain: 0...7)
        .chartXAxis {
            AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                AxisValueLabel(format: .dateTime.month(.abbreviated).day())
            }
        }
        .chartXSelection(value: $week)
        .frame(height: 166)
    }
}

struct MonthlyCompletionView: View {
    let history: CompletionHistory
    let open: (CheckInLink) -> Void
    @State private var month: Date
    @State private var selected: String?

    init(history: CompletionHistory, selectedDate: String?, open: @escaping (CheckInLink) -> Void) {
        self.history = history
        self.open = open
        _month = State(initialValue: selectedDate.flatMap { DailyDate.date($0) } ?? .now)
        _selected = State(initialValue: selectedDate)
    }

    private var monthKey: String { String(DailyDate.day(month).prefix(7)) }

    var body: some View {
        let days = history.month(month)
        let first = days.first.flatMap { DailyDate.date($0) } ?? month
        let offset = (DailyDate.calendar.component(.weekday, from: first) + 5) % 7
        let past = days.filter { $0 < history.today && history.days[$0] != nil }
        let pick = selected ?? past.last(where: { history.days[$0]?.complete == false }) ?? past.last ?? days.first
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Button { move(-1) } label: {
                    Image(systemName: "chevron.left").frame(width: 44, height: 44)
                }.disabled(monthKey <= String((history.days.keys.min() ?? history.today).prefix(7)))
                    .accessibilityLabel("Previous month")
                Spacer()
                Text(month.formatted(.dateTime.month(.wide).year())).font(.headline)
                Spacer()
                Button { move(1) } label: {
                    Image(systemName: "chevron.right").frame(width: 44, height: 44)
                }.disabled(monthKey >= String(history.today.prefix(7))).accessibilityLabel("Next month")
            }
            Text(history.summary(month: month)).font(.subheadline.weight(.medium)).monospacedDigit()
                .accessibilityIdentifier("completion-month")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(minimum: 0), spacing: 2), count: 7), spacing: 4) {
                ForEach(["Mo","Tu","We","Th","Fr","Sa","Su"], id: \.self) { day in
                    Text(day).font(.caption.bold()).foregroundStyle(.secondary)
                }
                ForEach(0..<offset, id: \.self) { _ in Color.clear.frame(height: 42) }
                ForEach(days, id: \.self) { date in
                    cell(date, picked: pick == date)
                }
            }
            ViewThatFits(in: .horizontal) {
                HStack { legend }
                VStack(alignment: .leading) { legend }
            }.font(.caption)
            Text("Tap a date to edit its check-in. Touch and hold for details.")
                .font(.footnote).foregroundStyle(.secondary)
            if let pick { details(pick) }
        }.dailyCard()
        VStack(alignment: .leading, spacing: 6) {
            Text("All tracked dates").font(.headline)
            Text(history.summary()).font(.subheadline.bold()).monospacedDigit()
                .accessibilityIdentifier("completion-all")
            Text("Totals include only past dates on the tracker. Today and future dates are excluded.")
                .font(.footnote).foregroundStyle(.secondary)
        }.dailyCard()
    }

    @ViewBuilder private var legend: some View {
        Label("Complete", systemImage: "checkmark").foregroundStyle(.teal)
        Label("Partial", systemImage: "circle.lefthalf.filled").foregroundStyle(Color.labFlag)
        Label("Empty", systemImage: "circle").foregroundStyle(.secondary)
    }

    private func move(_ step: Int) {
        guard let next = DailyDate.calendar.date(byAdding: .month, value: step, to: month) else { return }
        month = next
        selected = nil
    }

    private func cell(_ date: String, picked: Bool) -> some View {
        let state = history.days[date]
        let active = state != nil && date < history.today
        let complete = state?.complete == true
        let empty = state?.empty == true
        let symbol = complete ? "checkmark" : empty ? "circle" : "circle.lefthalf.filled"
        let tint: Color = !active || empty ? .secondary : complete ? .teal : .orange
        let label = date == history.today ? "Today" : !active ? "Uncounted" : complete ? "Complete" : empty ? "Empty" : "Partial"
        return Button {
            open(CheckInLink(date: date, source: .calendar))
        } label: {
            VStack(spacing: 2) {
                Text(String(Int(date.suffix(2)) ?? 0)).font(.subheadline.weight(.medium)).monospacedDigit()
                    .foregroundStyle(date > history.today || state == nil ? Color.secondary : .primary)
                Image(systemName: active ? symbol : "minus").font(.caption2.bold())
                    .foregroundStyle(tint).opacity(active || date == history.today ? 1 : 0)
            }
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(tint.opacity(active ? 0.13 : 0), in: .rect(cornerRadius: 9))
            .overlay { if picked { RoundedRectangle(cornerRadius: 9).stroke(.tint, lineWidth: 2) } }
            .contentShape(Rectangle())
        }.buttonStyle(.plain)
            .contextMenu {
                if date <= history.today {
                    Button {
                        selected = date
                    } label: {
                        Label("Show details", systemImage: "list.bullet")
                    }
                }
            }
            .disabled(date > history.today)
            .accessibilityLabel(date + ", " + label)
            .accessibilityHint(date <= history.today ? "Opens this day’s check-in" : "")
            .accessibilityIdentifier("completion-" + date)
            .accessibilityAddTraits(picked ? .isSelected : [])
    }

    @ViewBuilder private func details(_ date: String) -> some View {
        Divider()
        Text(DailyDate.date(date)?.formatted(.dateTime.weekday().month(.wide).day()) ?? date)
            .font(.headline)
        if let day = history.days[date] {
            if day.complete {
                Label("All required fields filled", systemImage: "checkmark.circle.fill").foregroundStyle(.teal)
            } else {
                Text("Missing " + day.missing.joined(separator: " · ")).font(.subheadline)
                    .accessibilityIdentifier("completion-missing")
            }
        } else { Text("Outside the tracked dates.").font(.subheadline) }
        if date <= history.today {
            Button {
                open(CheckInLink(date: date, source: .calendar))
            } label: {
                Label("Open in Daily", systemImage: "square.and.pencil")
                    .frame(maxWidth: .infinity, minHeight: 32)
            }.buttonStyle(.borderedProminent)
        }
    }
}
