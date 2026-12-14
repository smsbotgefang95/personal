import BackgroundTasks
import Combine
import UIKit

// Register before launch completes, including when iOS launches Traveling
// without a window. All windows and refresh tasks use this same sync object.
@MainActor
final class TravelBackground: NSObject, UIApplicationDelegate, ObservableObject {
    private static let identifier = "com.homehomehooray.personal.Traveling.refresh"
    private static let lastSuccessKey = "traveling.lastBackgroundSync"
    private var registered = false
    private var requested = false
    lazy var sync = TripSync(protectedDataAvailable: { UIApplication.shared.isProtectedDataAvailable })

    @Published private(set) var status = "Waiting for iOS"
    @Published private(set) var lastSuccess = UserDefaults.standard.object(forKey: lastSuccessKey) as? Date

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        registered = BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.identifier,
                                                     using: .main) { [weak self] task in
            MainActor.assumeIsolated {
                guard let self, let refresh = task as? BGAppRefreshTask else {
                    task.setTaskCompleted(success: false)
                    return
                }
                self.run(refresh)
            }
        }
        updateSchedule()
        return true
    }

    func updateSchedule() {
        let scheduler = BGTaskScheduler.shared
        // A locked cold launch may not know the pairing state yet. Keep
        // the next opportunity until the Keychain can answer definitively.
        if sync.storageReady && (!sync.paired || sync.needsCode) {
            scheduler.cancel(taskRequestWithIdentifier: Self.identifier)
            requested = false
            status = sync.needsCode ? "Update access" : "Disconnected"
            if !sync.paired {
                lastSuccess = nil
                UserDefaults.standard.removeObject(forKey: Self.lastSuccessKey)
            }
            return
        }
        guard registered else { status = "Registration failed"; return }
        switch UIApplication.shared.backgroundRefreshStatus {
        case .available: break
        case .restricted: status = "Restricted by iOS"; return
        case .denied: status = "Off in iOS"; return
        @unknown default: status = "Unavailable"; return
        }
        // Keep an existing request's earliest date when the scene changes.
        if !requested {
            let request = BGAppRefreshTaskRequest(identifier: Self.identifier)
            request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
            do {
                try scheduler.submit(request)
                requested = true
            } catch {
                status = "Couldn’t schedule"
                return
            }
        }
        status = "Scheduled"
    }

    private func run(_ task: BGAppRefreshTask) {
        requested = false
        updateSchedule()
        let work = Task { @MainActor in
            let refreshed = await sync.backgroundRefresh()
            let success = refreshed && !Task.isCancelled
            if success {
                let now = Date()
                lastSuccess = now
                UserDefaults.standard.set(now, forKey: Self.lastSuccessKey)
            }
            updateSchedule()
            task.expirationHandler = nil
            task.setTaskCompleted(success: success)
        }
        // URLSession cooperates with Task cancellation. Only the work task
        // completes the system task, after any pending write is accounted for.
        task.expirationHandler = { work.cancel() }
    }
}
