import ActivityKit
import Observation
import WidgetKit

extension TrackerStore {
    static let shared: TrackerStore = {
        let store = TrackerStore()
        store.onDisplayChange = { state in TrackerPresentation.shared.publish(state) }
        return store
    }()
}

@MainActor @Observable
final class TrackerPresentation {
    static let shared = TrackerPresentation()
    private static let enabledKey = "tracker.showLiveTimer"
    private static let startKey = "tracker.lastPresentedStart"
    private var previous: TrackerSurface?
    private var pending: Task<Void, Never>?
    private(set) var widgetError: String?
    private(set) var activityError: String?
    var showLiveTimer = UserDefaults.standard.object(forKey: enabledKey) as? Bool ?? true {
        didSet {
            UserDefaults.standard.set(showLiveTimer, forKey: Self.enabledKey)
            enqueue(previous)
        }
    }

    func publish(_ state: TrackerSurface?) {
        // Conditional GETs arrive every 15 seconds. Reload only for a meaningful
        // change or to extend freshness. The system advances the clocks locally.
        if let state, !state.needsUpdate(from: previous), widgetError == nil { return }
        previous = state
        do {
            try TrackerSurfaceCache.write(state)
            widgetError = nil
        } catch {
            widgetError = "Couldn't update the Home Screen widget. Open Time Tracker to check the timer."
        }
        WidgetCenter.shared.reloadTimelines(ofKind: TrackerSurfaceCache.kind)
        enqueue(state)
    }

    // A cold launch offline has no confirmed in-memory snapshot. Keep the last
    // display visibly unconfirmed until a fresh read succeeds.
    func markUnconfirmed() {
        guard let old = TrackerSurfaceCache.read() else { return }
        publish(TrackerSurface(updatedAt: old.updatedAt, revision: old.revision,
                               active: old.active, start: old.start, shortcuts: [],
                               notice: "Sync failed. Open the app to refresh.", isDemo: old.isDemo))
    }

    private func enqueue(_ state: TrackerSurface?) {
        let enabled = showLiveTimer
        let prior = pending
        pending = Task {
            await prior?.value
            await reconcile(enabled ? state : nil)
        }
    }

    func flush() async {
        await pending?.value
    }

    private func reconcile(_ state: TrackerSurface?) async {
        let sessions = Activity<TimerAttributes>.activities
        activityError = nil
        guard let state, let active = state.active, let start = state.start else {
            for session in sessions { await session.end(nil, dismissalPolicy: .immediate) }
            UserDefaults.standard.removeObject(forKey: Self.startKey)
            return
        }
        let content = ActivityContent(
            state: TimerAttributes.ContentState(task: active, start: start, revision: state.revision,
                                                next: state.shortcuts.first, isDemo: state.isDemo, notice: state.notice),
            staleDate: state.isDemo ? nil : state.updatedAt.addingTimeInterval(TrackerSurface.freshness))
        if let current = sessions.first {
            await current.update(content)
            for extra in sessions.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
        } else {
            // Respect a swipe to dismiss. Switching to another interval can
            // start a new Live Activity, refreshing the same timer cannot.
            guard state.notice == nil,
                  UserDefaults.standard.object(forKey: Self.startKey) as? Date != start else { return }
            guard ActivityAuthorizationInfo().areActivitiesEnabled else {
                activityError = "Allow Live Activities for Time Tracker in iPhone Settings."
                return
            }
            do {
                _ = try Activity<TimerAttributes>.request(attributes: TimerAttributes(), content: content)
            } catch {
                activityError = "Couldn’t show this timer on the Lock Screen. Tracking continues in the app."
                return
            }
        }
        UserDefaults.standard.set(start, forKey: Self.startKey)
    }
}
