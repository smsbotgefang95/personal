import AppIntents
import SwiftUI
import WidgetKit

private struct QuickTimerEntry: TimelineEntry {
    let date: Date
    let state: TrackerSurface?

    // The clock keeps ticking locally. Its last sync might predate a change on the web.
    static let freshness = TrackerSurface.freshness

    var stale: Bool {
        guard let state, !state.isDemo else { return false }
        return date.timeIntervalSince(state.updatedAt) >= Self.freshness
    }
}

private struct QuickTimerProvider: TimelineProvider {
    func placeholder(in context: Context) -> QuickTimerEntry {
        QuickTimerEntry(date: .now, state: .sample)
    }

    func getSnapshot(in context: Context, completion: @escaping (QuickTimerEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context)
                   : QuickTimerEntry(date: .now, state: TrackerSurfaceCache.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<QuickTimerEntry>) -> Void) {
        let current = QuickTimerEntry(date: .now, state: TrackerSurfaceCache.read())
        var entries = [current]
        if let state = current.state, !state.isDemo, !current.stale, state.notice == nil {
            entries.append(QuickTimerEntry(date: state.updatedAt.addingTimeInterval(QuickTimerEntry.freshness),
                                           state: state))
        }
        // The app reloads this timeline when it receives a snapshot or a favorite changes.
        completion(Timeline(entries: entries, policy: .never))
    }
}

struct QuickTimerWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: TrackerSurfaceCache.kind, provider: QuickTimerProvider()) { entry in
            QuickTimerView(entry: entry)
                .containerBackground(for: .widget) {
                    LinearGradient(colors: [Color(red: 0.16, green: 0.19, blue: 0.39),
                                            Color(red: 0.07, green: 0.10, blue: 0.20)],
                                   startPoint: .topLeading, endPoint: .bottomTrailing)
                }
                .widgetURL(TrackerLinks.switchTask)
        }
        .configurationDisplayName("Time Tracker")
        .description("Start a favorite or recent activity, switch timers, or stop tracking.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

private struct QuickTimerView: View {
    let entry: QuickTimerEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.showsWidgetContainerBackground) private var hasBackground

    private var ink: Color { hasBackground ? .white : .primary }
    private var accent: Color { hasBackground ? .mint : .primary }

    var body: some View {
        Group {
            if let state = entry.state {
                if let notice = state.notice {
                    prompt("Check timer", message: notice, icon: "exclamationmark.circle")
                } else if let task = state.active, let start = state.start {
                    HStack(spacing: 14) {
                        timer(state, task: task, start: start)
                        if family == .systemMedium, !state.shortcuts.isEmpty {
                            VStack(alignment: .leading, spacing: 6) {
                                heading("Switch to", icon: "arrow.triangle.swap")
                                shortcuts(state, from: 0)
                            }
                        }
                    }
                } else if !state.shortcuts.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        status(state)
                        HStack(spacing: 8) {
                            shortcuts(state, from: 0)
                            if family == .systemMedium, state.shortcuts.count > 2 {
                                shortcuts(state, from: 2)
                            }
                        }
                    }
                } else {
                    prompt("Quick start", message: "Star an activity in Time Tracker to pin it here.", icon: "star")
                }
            } else {
                prompt("Time Tracker", message: "Connect in the app to see your timer and favorites.", icon: "timer")
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .foregroundStyle(ink)
        .fontDesign(.rounded)
        .minimumScaleFactor(0.75)
        .padding(.horizontal, 14).padding(.vertical, 12)
        .privacySensitive()
    }

    private func heading(_ title: String, icon: String) -> some View {
        Label(title, systemImage: icon)
            .font(.caption.bold()).foregroundStyle(accent)
            .lineLimit(1).widgetAccentable()
    }

    @ViewBuilder private func status(_ state: TrackerSurface) -> some View {
        if entry.stale {
            Text("Synced \(state.updatedAt, style: .relative) ago")
                .font(.caption2.bold()).lineLimit(1)
                .foregroundStyle(hasBackground ? Color.yellow : .primary)
        } else if state.isDemo {
            heading("Demo", icon: "timer")
        } else if state.active != nil {
            heading("Tracking", icon: "waveform")
        } else {
            heading("Quick start", icon: "timer")
        }
    }

    private func timer(_ state: TrackerSurface, task: TrackerShortcut, start: Date) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            status(state)
            Spacer(minLength: 0)
            taskName(task)
            Text(start, style: .timer)
                .font(.system(.title2, design: .rounded, weight: .semibold))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
                .accessibilityLabel("Elapsed time").accessibilityValue(Text(start, style: .timer))
            Spacer(minLength: 0)
            Button(intent: TimerControlIntent(revision: state.revision, taskID: "")) {
                Label("Stop", systemImage: "stop.fill")
                    .font(.subheadline.bold()).lineLimit(1)
                    .frame(maxWidth: .infinity, minHeight: 36, idealHeight: 44, maxHeight: 44)
                    .background(Color(red: 0.79, green: 0.13, blue: 0.24), in: Capsule())
                    .foregroundStyle(.white)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Stop \(task.taskName), \(task.listName)")
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func taskName(_ task: TrackerShortcut) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(task.taskName).font(.subheadline.bold())
            Text(task.listName).font(.caption2).foregroundStyle(ink.opacity(0.8))
        }
        .lineLimit(1)
        .accessibilityElement(children: .combine)
    }

    private func shortcuts(_ state: TrackerSurface, from offset: Int) -> some View {
        VStack(spacing: 6) {
            ForEach(state.shortcuts.dropFirst(offset).prefix(2), id: \.id) { task in
                let action = state.active == nil ? "Start" : "Switch to"
                Button(intent: TimerControlIntent(revision: state.revision, taskID: task.id)) {
                    HStack(spacing: 6) {
                        Image(systemName: task.isFavorite ? "star.fill" : "play.fill")
                            .font(.caption2.bold())
                            .foregroundStyle(task.isFavorite && hasBackground ? .yellow : accent)
                            .widgetAccentable()
                        taskName(task)
                    }
                    .padding(.horizontal, 8)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                    .background(ink.opacity(0.12), in: RoundedRectangle(cornerRadius: 13))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(action) \(task.taskName), \(task.listName)")
            }
        }
        .frame(maxWidth: .infinity)
    }

    private func prompt(_ title: String, message: String, icon: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            heading(title, icon: icon)
            Text(message).font(.footnote).lineLimit(4)
            Spacer(minLength: 0)
            Label("Open app", systemImage: "arrow.up.right")
                .font(.caption.bold()).lineLimit(1)
        }
        .accessibilityElement(children: .combine)
    }
}
