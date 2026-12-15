import SwiftUI

@main
struct TimeTrackerApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var store = TrackerStore()
    @State private var settings = false

    var body: some Scene {
        WindowGroup {
            Group {
                if store.connected {
                    TrackerView(store: store) { settings = true }
                        .sheet(isPresented: $settings) { TrackerSettings(store: store) }
                } else {
                    ConnectionView(store: store)
                }
            }
            .tint(.indigo)
            .task(id: phase) {
                #if DEBUG && targetEnvironment(simulator)
                if ProcessInfo.processInfo.arguments.contains("--demo"), !store.connected {
                    store.preview()
                    if ProcessInfo.processInfo.arguments.contains("--running"), let task = store.recents.first {
                        store.start(task)
                    }
                }
                #endif
                guard phase == .active else { return }
                while !Task.isCancelled {
                    await store.refresh()
                    try? await Task.sleep(for: .seconds(15))
                }
            }
        }
    }
}
