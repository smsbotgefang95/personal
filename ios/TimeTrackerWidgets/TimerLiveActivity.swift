import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

private typealias TimerContext = ActivityViewContext<TimerAttributes>

struct TimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TimerAttributes.self) { context in
            VStack(spacing: 12) {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 4) {
                        TimerStatus(context: context)
                        TimerTitle(task: context.state.task)
                    }
                    Elapsed(start: context.state.start)
                        .font(.system(.title, design: .rounded, weight: .semibold))
                        .frame(width: 116)
                }
                TimerControls(state: context.state)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .dynamicTypeSize(...DynamicTypeSize.xLarge)
            .activityBackgroundTint(Color(red: 0.09, green: 0.12, blue: 0.23))
            .activitySystemActionForegroundColor(.white)
            .widgetURL(TrackerLinks.switchTask)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    TimerStatus(context: context)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Elapsed(start: context.state.start)
                        .font(.system(.title3, design: .rounded, weight: .semibold))
                        .frame(width: 88)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 8) {
                        TimerTitle(task: context.state.task)
                        TimerControls(state: context.state)
                    }
                    .dynamicTypeSize(...DynamicTypeSize.xLarge)
                }
            } compactLeading: {
                IslandTaskTitle(context: context)
            } compactTrailing: {
                Elapsed(start: context.state.start)
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                    .frame(maxWidth: 52)
            } minimal: {
                TimerSignal(context: context)
            }
            .keylineTint(.mint)
            .widgetURL(TrackerLinks.switchTask)
        }
    }
}

private struct IslandTaskTitle: View {
    let context: TimerContext

    var body: some View {
        let label = IslandTaskLabel(context.state.task.taskName)
        let warning = context.isStale || context.state.notice != nil
        HStack(spacing: 2) {
            if warning {
                TimerSignal(context: context).font(.system(size: 10))
            }
            ViewThatFits(in: .horizontal) {
                Text(verbatim: label.full)
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                    .lineLimit(1)
                    .fixedSize()
                Text(verbatim: label.short)
                    .font(.system(size: 12, weight: .semibold, design: .rounded))
                    .lineLimit(2)
                    .minimumScaleFactor(0.85)
                    .multilineTextAlignment(.center)
            }
            .foregroundStyle(.white)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: label.full))
            .privacySensitive()
        }
        .frame(maxWidth: 52)
    }
}

private struct TimerSignal: View {
    let context: TimerContext

    var body: some View {
        let warning = context.isStale || context.state.notice != nil
        Image(systemName: warning ? "exclamationmark.triangle.fill" : "waveform")
            .foregroundStyle(warning ? Color.orange : .mint)
            .accessibilityLabel(warning ? "Check timer in Time Tracker" : "Tracking time")
    }
}

private struct TimerStatus: View {
    let context: TimerContext

    var body: some View {
        HStack(spacing: 5) {
            TimerSignal(context: context).accessibilityHidden(true)
            if context.state.isDemo { Text("Demo") }
            if context.state.notice != nil {
                Text("Check timer")
            } else if context.isStale {
                Text("Last known")
            } else {
                Text(context.state.task.listName).privacySensitive()
            }
        }
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(context.isStale || context.state.notice != nil ? Color.orange : .mint)
        .lineLimit(1)
        .minimumScaleFactor(0.75)
    }
}

private struct TimerTitle: View {
    let task: TrackerShortcut

    var body: some View {
        Text(task.taskName)
            .font(.headline)
            .foregroundStyle(.white)
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityLabel("\(task.taskName), \(task.listName)")
            .privacySensitive()
    }
}

private struct Elapsed: View {
    let start: Date

    var body: some View {
        // iOS advances this text even when the host app is suspended.
        Text(timerInterval: start...Date.distantFuture, countsDown: false)
            .monospacedDigit()
            .foregroundStyle(.mint)
            .lineLimit(1)
            .minimumScaleFactor(0.65)
            .multilineTextAlignment(.trailing)
            .privacySensitive()
    }
}

private struct TimerControls: View {
    let state: TimerAttributes.ContentState

    var body: some View {
        HStack(spacing: 8) {
            if let notice = state.notice {
                Link(destination: TrackerLinks.switchTask) {
                    HStack {
                        Text(notice).font(.footnote).lineLimit(2).privacySensitive()
                        Spacer(minLength: 4)
                        Label("Open", systemImage: "arrow.up.forward").font(.subheadline.bold())
                    }
                    .foregroundStyle(.orange)
                    .padding(.horizontal, 16)
                    .frame(minHeight: 44)
                    .background(.orange.opacity(0.14), in: Capsule())
                }
            } else {
                if let next = state.next {
                    Button(intent: TimerControlIntent(revision: state.revision, taskID: next.id)) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Switch to · \(next.listName)").font(.caption2).foregroundStyle(.mint)
                            Text(next.taskName).font(.subheadline.bold())
                        }
                        .lineLimit(1)
                        .padding(.horizontal, 16)
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .background(.mint.opacity(0.16), in: Capsule())
                    }
                    .accessibilityLabel("Switch to \(next.taskName), \(next.listName)")
                    .privacySensitive()
                }
                Link(destination: TrackerLinks.switchTask) {
                    HStack(spacing: 6) {
                        Image(systemName: "list.bullet")
                        if state.next == nil { Text("Switch") }
                    }
                    .frame(minWidth: 44, maxWidth: state.next == nil ? .infinity : 44, minHeight: 44)
                    .background(.white.opacity(0.14), in: Capsule())
                }
                .accessibilityLabel("Choose another activity")
                Button(intent: TimerControlIntent(revision: state.revision, taskID: "")) {
                    HStack(spacing: 5) {
                        Image(systemName: "stop.fill")
                        Text("Stop")
                    }
                    .padding(.horizontal, 15)
                    .frame(minHeight: 44)
                    .background(Color(red: 0.79, green: 0.13, blue: 0.24), in: Capsule())
                }
                .accessibilityLabel("Stop timer")
            }
        }
        .buttonStyle(.plain)
        .font(.subheadline.bold())
        .foregroundStyle(.white)
    }
}
