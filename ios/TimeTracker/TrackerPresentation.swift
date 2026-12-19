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
            TimerPush.shared.sync()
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
        var sessions = Activity<TimerAttributes>.activities
        // Activities created by the previous app used pushType nil. Replace
        // those once so an already running timer can receive its first push.
        let defaults = UserDefaults.standard
        if state?.isDemo == false, state?.notice == nil, !defaults.bool(forKey: "tracker.pushMigrated") {
            for session in sessions where session.pushToken == nil {
                await session.end(nil, dismissalPolicy: .immediate)
                defaults.removeObject(forKey: Self.startKey)
            }
            sessions.removeAll { $0.pushToken == nil }
            defaults.set(true, forKey: "tracker.pushMigrated")
        }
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
                let timer = try Activity<TimerAttributes>.request(attributes: TimerAttributes(), content: content,
                                                                  pushType: state.isDemo ? nil : .token)
                TimerPush.shared.watch(timer)
            } catch {
                activityError = "Couldn’t show this timer on the Lock Screen. Tracking continues in the app."
                return
            }
        }
        UserDefaults.standard.set(start, forKey: Self.startKey)
    }
}

import CryptoKit
import UIKit

// A push-to-start can launch the process while the screen is locked. Subscribe
// at launch, independently of SwiftUI's active scene and the admin Keychain item.
final class TimerAppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        TimerPush.shared.observe()
        return true
    }
}

@MainActor @Observable
final class TimerPush {
    static let shared = TimerPush()
    private typealias Timer = Activity<TimerAttributes>
    private let credential = TrackerKeychain(pushOnly: true)
    private let client = TrackerTransport()
    // A Release build installed directly by Xcode can still use development APNs.
    // App Store builds have no embedded profile and use production.
    private static let pushEnvironment: String = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let begin = data.range(of: Data("<?xml".utf8)),
              let end = data.range(of: Data("</plist>".utf8), in: begin.lowerBound..<data.endIndex),
              let profile = try? PropertyListSerialization.propertyList(
                from: data.subdata(in: begin.lowerBound..<end.upperBound), format: nil) as? [String: Any],
              let entitlements = profile["Entitlements"] as? [String: Any],
              entitlements["aps-environment"] as? String == "development" else { return "production" }
        return "sandbox"
    }()

    private var watches: [String: Task<Void, Never>] = [:]
    private var startToken: Data?
    private var pending: Task<Void, Never>?
    private var sent: [String: String]?
    private var lastSent = Date.distantPast
    private(set) var status = "Waiting for Apple push registration."

    private func hex(_ data: Data) -> String {
        data.map { String(format: "%02x", $0) }.joined()
    }

    func connect(_ key: String) {
        let defaults = UserDefaults.standard
        defaults.removeObject(forKey: "tracker.pushDisconnected")
        let device = defaults.string(forKey: "tracker.pushDevice") ?? UUID().uuidString.lowercased()
        defaults.set(device, forKey: "tracker.pushDevice")
        let prefix = "push." + device
        let mac = HMAC<SHA256>.authenticationCode(for: Data(prefix.utf8), using: SymmetricKey(data: Data(key.utf8)))
        let value = prefix + "." + hex(Data(mac))
        do {
            if try credential.read() != value { try credential.write(value) }
            sync()
        } catch { status = "Unlock your phone to enable timer updates." }
    }

    func observe() {
        if #available(iOS 17.2, *) {
            startToken = Timer.pushToStartToken
            Task {
                for await token in Timer.pushToStartTokenUpdates {
                    startToken = token
                    sync()
                }
            }
        }
        for timer in Timer.activities { watch(timer) }
        Task {
            for await timer in Timer.activityUpdates { watch(timer) }
        }
        sync()
    }

    func watch(_ timer: Activity<TimerAttributes>) {
        guard !timer.content.state.isDemo, watches[timer.id] == nil else { return }
        let id = timer.id
        watches[id] = Task {
            for await token in timer.pushTokenUpdates {
                guard !Task.isCancelled else { break }
                sync(timer, token)
            }
        }
        Task {
            for await state in timer.activityStateUpdates {
                if state == .ended || state == .dismissed {
                    watches.removeValue(forKey: id)?.cancel()
                    break
                }
            }
        }
        sync(timer, timer.pushToken)
    }

    func sync(_ activity: Activity<TimerAttributes>? = nil, _ token: Data? = nil, disconnect: Bool = false) {
        guard let key = try? credential.read(),
              let device = UserDefaults.standard.string(forKey: "tracker.pushDevice") else { return }
        if disconnect { UserDefaults.standard.set(true, forKey: "tracker.pushDisconnected") }
        let disconnected = UserDefaults.standard.bool(forKey: "tracker.pushDisconnected")
        let remove = disconnected || !TrackerPresentation.shared.showLiveTimer ||
            !ActivityAuthorizationInfo().areActivitiesEnabled
        var fields = ["device": device, "action": remove ? "unregisterPush" : "registerPush"]
        if !remove {
            fields["environment"] = Self.pushEnvironment
            if let startToken { fields["startToken"] = hex(startToken) }
            let timer = activity ?? Timer.activities.first
            if let timer, !timer.content.state.isDemo {
                guard let data = token ?? timer.pushToken else { return }
                fields["activityToken"] = hex(data)
            }
            guard fields["activityToken"] != nil || fields["startToken"] != nil else { return }
        }
        let previous = pending
        pending = Task {
            await previous?.value
            if !disconnect, fields == sent, Date().timeIntervalSince(lastSent) < 3600 { return }
            do {
                try await client.registerPush(key: key, fields: fields)
                sent = fields
                lastSent = Date()
                status = remove ? "Remote timer updates are off." : "Registered for remote timer updates."
                if disconnected, UserDefaults.standard.bool(forKey: "tracker.pushDisconnected"),
                   try credential.read() == key { try credential.remove() }
            } catch {
                sent = nil
                status = "Push registration unavailable. Open Time Tracker to refresh."
            }
        }
    }
}
