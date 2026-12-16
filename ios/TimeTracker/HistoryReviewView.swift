import SwiftUI

func durationLabel(_ duration: TimeInterval) -> String {
    if duration > 0 && duration < 1 { return "<1 sec" }
    return Duration.seconds(max(0, duration).rounded())
        .formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated))
}

struct HistoryReviewView: View {
    let day: HistoryDay
    let review: HistoryReview
    let edit: (HistoryDraft) -> Void
    @State private var showAllGaps = false
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let completed = day.entries.filter { !review.overlappingIDs.contains($0.id) }
        ReviewSummary(review: review)
        if !review.overlappingIDs.isEmpty {
            Section {
                if review.runningOverlaps, let start = day.activeStart {
                    Label("Running timer since \(time(start))", systemImage: "timer")
                        .font(.subheadline.weight(.medium))
                }
                ForEach(day.entries.filter { review.overlappingIDs.contains($0.id) }) { entry in
                    entryButton(entry, overlap: true)
                }
            } header: {
                Label("Overlapping entries", systemImage: "exclamationmark.triangle.fill")
                    .font(.headline).foregroundStyle(.red).textCase(nil)
            } footer: {
                Text("Shared time counts once. Select a completed entry to adjust its times.")
            }
        }
        if !review.gaps.isEmpty {
            Section {
                let limit = showAllGaps ? review.gaps.count : 3
                ForEach(Array(review.gaps.reversed().prefix(limit)), id: \.start) { gap in
                    gapButton(gap)
                }
                if review.gaps.count > 3 {
                    Button(showAllGaps ? "Show fewer gaps" : "Show all \(review.gaps.count) gaps") {
                        showAllGaps.toggle()
                    }
                }
            } header: {
                Text("Untracked · \(review.gaps.count)")
                    .font(.headline).foregroundStyle(.primary).textCase(nil)
            } footer: {
                Text("Select a gap to add an activity. You can adjust both times before saving.")
            }
        }
        if !completed.isEmpty {
            Section {
                ForEach(completed) { entry in entryButton(entry, overlap: false) }
            } header: {
                Text(review.overlappingIDs.isEmpty ? "Completed" : "Other completed entries")
                    .font(.headline).foregroundStyle(.primary).textCase(nil)
            } footer: {
                Text("Times are Eastern. Durations count only the part of each entry on this day.")
            }
        }
    }

    private func gapButton(_ gap: DateInterval) -> some View {
        let precise = gap.duration < 60
        let start = time(gap.start, seconds: precise)
        let end = gap.end == day.bounds.end ? "midnight" : time(gap.end, seconds: precise)
        let range = gap == day.bounds ? "Full day" : "\(start) – \(end)"
        return Button {
            edit(HistoryDraft(gap: gap))
        } label: {
            HStack(spacing: 12) {
                Image(systemName: "plus.circle.fill").font(.title2).foregroundStyle(.indigo)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    Text(range).font(.headline)
                    Text(durationLabel(gap.duration)).font(.subheadline).foregroundStyle(.secondary)
                }
                .monospacedDigit()
                Spacer(minLength: 0)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Add an activity during this gap")
        .accessibilityIdentifier("history.gap.\(gap.start.timeIntervalSince1970)")
    }

    private func entryButton(_ entry: HistoryEntry, overlap: Bool) -> some View {
        let duration = min(entry.stop, day.bounds.end).timeIntervalSince(max(entry.start, day.bounds.start))
        return Button {
            edit(HistoryDraft(entry: entry))
        } label: {
            VStack(alignment: .leading, spacing: 5) {
                let layout = size.isAccessibilitySize
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                    : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8))
                layout {
                    Text(entry.task.taskName).font(.headline)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Text(durationLabel(duration))
                        .font(.subheadline.weight(.semibold)).monospacedDigit()
                        .foregroundStyle(.indigo).layoutPriority(1)
                }
                Text(entry.task.listName).font(.subheadline).foregroundStyle(.secondary)
                let precise = overlap || duration < 60
                Text("\(time(entry.start, seconds: precise)) – \(time(entry.stop, seconds: precise))")
                    .font(.footnote).monospacedDigit().foregroundStyle(.secondary)
            }
            .padding(.vertical, 3)
            .contentShape(Rectangle())
            .accessibilityElement(children: .combine)
        }
        .buttonStyle(.plain)
        .accessibilityHint(overlap ? "Overlapping activity. Edit this entry" : "Edit this entry")
        .accessibilityIdentifier("history.edit.\(entry.id)")
    }

    private func time(_ value: Date, seconds: Bool = false) -> String {
        var format = Date.FormatStyle.dateTime.hour().minute()
        format.timeZone = HistoryClock.calendar.timeZone
        if seconds { format = format.second() }
        if value < day.bounds.start || value >= day.bounds.end {
            format = format.month(.abbreviated).day()
        }
        // Disambiguate the repeated 1 AM on the autumn clock change.
        if day.bounds.duration > 86400 { format = format.timeZone(.specificName(.short)) }
        return value.formatted(format)
    }
}

private struct ReviewSummary: View {
    let review: HistoryReview
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            let layout = size.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
                : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
            layout {
                metric("Tracked", seconds: review.tracked, color: .mint)
                metric("Untracked", seconds: review.untracked, color: .yellow)
            }
            if review.bounds.duration > 0 {
                timeline
                HStack(alignment: .firstTextBaseline) {
                    Text("Midnight")
                    Spacer()
                    if review.isToday {
                        Text("\(review.bounds.end, format: .dateTime.hour().minute()) ET")
                    } else {
                        Text("\(Int(review.bounds.duration / 3600)) hours · Eastern")
                    }
                }
                .font(.caption).foregroundStyle(.white.opacity(0.85))
            }
            if review.runningIncluded {
                Label("Includes running timer", systemImage: "timer").font(.footnote)
            }
            if !review.overlaps.isEmpty {
                Label("Overlap · \(durationLabel(review.overlap))", systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(Color(red: 1, green: 0.58, blue: 0.60)).font(.footnote.bold())
            } else if review.gaps.isEmpty && review.bounds.duration > 0 {
                Label(review.isToday ? "All time tracked so far" : "All time tracked", systemImage: "checkmark.circle.fill")
                    .foregroundStyle(.mint).font(.footnote.bold())
            }
        }
        .foregroundStyle(.white)
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("history.review")
        .listRowBackground(Color(red: 0.09, green: 0.12, blue: 0.23))
    }

    private func metric(_ title: String, seconds: TimeInterval, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Circle().fill(color).frame(width: 8, height: 8)
                Text(title).font(.subheadline.weight(.semibold))
            }
            .foregroundStyle(color)
            let clock = Duration.seconds(seconds.rounded()).formatted(.time(pattern: .hourMinuteSecond(padHourToLength: 2)))
            Text(seconds > 0 && seconds < 1 ? durationLabel(seconds) : clock)
                .font(.system(.title2, design: .rounded, weight: .bold))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
                .accessibilityLabel(durationLabel(seconds))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var timeline: some View {
        Canvas { context, size in
            let scale = size.width / review.bounds.duration
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(.mint))
            for (intervals, color) in [(review.gaps, Color.yellow), (review.overlaps, Color.red)] {
                for interval in intervals {
                    let x = interval.start.timeIntervalSince(review.bounds.start) * scale
                    let rect = CGRect(x: x, y: 0, width: interval.duration * scale, height: size.height)
                    context.fill(Path(rect), with: .color(color))
                }
            }
        }
        .frame(height: 10)
        .clipShape(Capsule())
        .accessibilityHidden(true)
    }
}
