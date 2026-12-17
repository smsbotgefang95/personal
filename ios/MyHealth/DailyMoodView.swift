import SwiftUI
import Charts

struct MoodTrendView: View {
    let mood: MoodTrend
    let open: (CheckInLink) -> Void
    @State private var picked: String?
    @State private var showNotes = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Bad mood days", systemImage: "face.dashed").font(.headline)
            Text(mood.summary).font(.title2.bold()).monospacedDigit()
                .accessibilityIdentifier("mood-summary")
            Text(mood.website
                 ? "Overview counts all tracker dates. You answered the mood question on \(mood.answers.total) days."
                 : "Only days with a Yes or No answer are counted.")
                .font(.footnote).foregroundStyle(.secondary)
            if let last = mood.periods.last {
                Divider()
                Text(mood.interval.rawValue + " counts").font(.subheadline.bold())
                graph
                let period = mood.periods.first(where: { $0.id == picked }) ?? last
                Text(periodLabel(period.id) + " · \(period.count.yes) of \(period.count.total) answers")
                    .font(.subheadline.weight(.medium)).monospacedDigit()
                    .accessibilityIdentifier("mood-period")
                Text("Tap a period to see the count. A dot at zero means no bad mood was reported. Dates without answers are excluded.")
                    .font(.caption).foregroundStyle(.secondary)
                DisclosureGroup("All periods") {
                    ForEach(mood.periods.reversed()) { item in
                        HStack {
                            Text(periodLabel(item.id))
                            Spacer()
                            Text(item.count.caption).monospacedDigit()
                        }.font(.footnote).padding(.vertical, 4)
                    }
                }.font(.subheadline)
            } else if mood.website {
                Text("No mood answers recorded.").foregroundStyle(.secondary)
            }
        }.dailyCard()
        VStack(alignment: .leading, spacing: 10) {
            let total = mood.notes.entries.count
            Button {
                showNotes.toggle()
            } label: {
                HStack {
                    Label("Mood notes", systemImage: "note.text")
                    Spacer()
                    Text("\(total)").monospacedDigit()
                    Image(systemName: showNotes ? "chevron.up" : "chevron.down").font(.caption.bold())
                }.font(.headline).frame(minHeight: 44).contentShape(Rectangle())
            }
            .disabled(total == 0)
            .accessibilityIdentifier("mood-notes")
            .accessibilityLabel("Mood notes")
            .accessibilityValue(String(total))
            .accessibilityHint(showNotes ? "Hide notes" : "Show notes by date")
            let missing = mood.answers.yes - total
            if missing > 0 {
                Text(missing == 1 ? "1 bad mood day has no note." : "\(missing) bad mood days have no note.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            if showNotes {
                ForEach(mood.notes.entries.reversed()) { item in
                    Divider()
                    TrendDateButton(target: CheckInLink(date: item.id, source: .mood),
                                    note: item.reason, open: open)
                }
            }
        }.dailyCard().privacySensitive()
    }

    private func periodLabel(_ key: String) -> String {
        guard let date = DailyDate.date(key) else { return key }
        switch mood.interval {
        case .month: return date.formatted(.dateTime.month(.abbreviated).year())
        case .week: return "Week of " + displayDate(key)
        case .day: return displayDate(key)
        }
    }

    private var graph: some View {
        let step = max(1, (mood.periods.count + 3) / 4)
        let labels = stride(from: 0, to: mood.periods.count, by: step).map { mood.periods[$0].id }
        let highest = mood.periods.map(\.count.yes).max() ?? 0
        return Chart(mood.periods) { period in
            BarMark(x: .value("Period", period.id), y: .value("Bad mood days", period.count.yes))
                .foregroundStyle(Color.indigo.opacity(picked == nil || period.id == picked ? 0.92 : 0.45))
                .cornerRadius(4)
                .accessibilityLabel(periodLabel(period.id))
                .accessibilityValue(period.count.caption)
            if period.count.yes == 0 {
                PointMark(x: .value("Period", period.id), y: .value("Bad mood days", 0))
                    .symbolSize(26).foregroundStyle(Color.indigo)
            }
        }
        .chartYScale(domain: 0...max(1, highest))
        .chartYAxis { AxisMarks(values: .stride(by: Double(max(1, (highest + 3) / 4)))) }
        .chartXAxis {
            AxisMarks(values: labels) { value in
                if let key = value.as(String.self), let date = DailyDate.date(key) {
                    AxisValueLabel {
                        if mood.interval == .month { Text(date, format: .dateTime.month(.abbreviated)) }
                        else { Text(date, format: .dateTime.month(.abbreviated).day()) }
                    }
                }
            }
        }
        .chartXSelection(value: $picked)
        .frame(height: 160)
    }
}

private func displayDate(_ key: String) -> String {
    DailyDate.date(key)?.formatted(.dateTime.month(.abbreviated).day().year()) ?? key
}

struct ReasonBreakdown: View {
    let history: ReasonHistory
    let late: Bool
    let open: (CheckInLink) -> Void
    @State private var expanded = false
    @State private var selected: String?
    private var prefix: String { late ? "late" : "skip" }
    private var title: String { late ? "Late bedtimes" : "Skipped workouts" }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { expanded.toggle() } label: {
                HStack(spacing: 10) {
                    Image(systemName: late ? "moon.zzz.fill" : "figure.run")
                    VStack(alignment: .leading, spacing: 4) {
                        Text(title).font(.headline)
                        Text("\(history.entries.count) " + (late ? "nights" : "days") + " · \(history.groups.count) reasons")
                            .font(.footnote).foregroundStyle(.secondary).monospacedDigit()
                    }
                    Spacer()
                    Image(systemName: expanded ? "chevron.up" : "chevron.down").font(.caption.bold())
                }.frame(minHeight: 44).contentShape(Rectangle())
            }
            .accessibilityIdentifier(prefix + "-reasons")
            .accessibilityLabel(title)
            .accessibilityValue("\(history.entries.count) · \(history.groups.count)")
            .accessibilityHint(expanded ? "Hide reasons" : "Show reasons")
            .disabled(history.groups.isEmpty)
            if expanded {
                Text(late ? "Includes tracked nights marked late. Tap a reason to see dates." :
                        "Only workouts marked No are included. Tap a reason to see dates.")
                    .font(.footnote).foregroundStyle(.secondary)
                ForEach(Array(history.groups.enumerated()), id: \.element.id) { index, group in
                    Divider()
                    Button {
                        selected = selected == group.id ? nil : group.id
                    } label: {
                        VStack(alignment: .leading, spacing: 7) {
                            HStack(alignment: .firstTextBaseline) {
                                Text(verbatim: group.id).font(.subheadline.weight(.medium))
                                    .fixedSize(horizontal: false, vertical: true)
                                Spacer()
                                Text("\(group.dates.count) · \(group.percent)%")
                                    .font(.footnote.bold()).monospacedDigit()
                                Image(systemName: selected == group.id ? "chevron.up" : "chevron.down").font(.caption2)
                            }
                            ProgressView(value: Double(group.dates.count), total: Double(history.entries.count))
                                .tint(late ? Color.indigo : .teal).accessibilityHidden(true)
                        }.frame(minHeight: 44).contentShape(Rectangle())
                    }.buttonStyle(.plain)
                        .accessibilityLabel(group.id)
                        .accessibilityValue("\(group.dates.count) · \(group.percent)%")
                        .accessibilityIdentifier(prefix + "-reason-\(index)")
                    if selected == group.id {
                        ForEach(group.dates.reversed(), id: \.self) { date in
                            TrendDateButton(target: CheckInLink(date: date, source: late ? .late : .skip),
                                            open: open)
                        }
                    }
                }
            }
        }.dailyCard().privacySensitive()
    }
}

private struct TrendDateButton: View {
    let target: CheckInLink
    var note: String?
    let open: (CheckInLink) -> Void

    var body: some View {
        Button { open(target) } label: {
            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    Text(displayDate(target.date)).font(.subheadline.bold())
                    Spacer()
                    Image(systemName: "square.and.pencil").accessibilityHidden(true)
                }.foregroundStyle(.tint)
                if let note {
                    Text(verbatim: note).foregroundStyle(.primary).fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 7)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(.tint.opacity(0.08), in: .rect(cornerRadius: 12))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(target.source.rawValue + "-date-" + target.date)
        .accessibilityHint("Edit this check-in in Daily")
        .disabled(target.date > DailyDate.day())
    }
}
