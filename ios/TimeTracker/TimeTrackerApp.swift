import SwiftUI

@main
struct TimeTrackerApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var store = TrackerStore.shared
    @State private var settings = false
    @State private var pickerID = UUID()

    var body: some Scene {
        WindowGroup {
            Group {
                if store.connected {
                    TrackerView(store: store) { settings = true }
                        .id(pickerID)
                        .sheet(isPresented: $settings) { TrackerSettings(store: store) }
                } else {
                    ConnectionView(store: store)
                }
            }
            .tint(.indigo)
            .onOpenURL { url in
                guard url == TrackerLinks.switchTask else { return }
                settings = false
                pickerID = UUID() // Show favorites and recents, even after a previous search.
            }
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
                if !store.connected, store.message == nil {
                    TrackerPresentation.shared.publish(nil)
                }
                while !Task.isCancelled {
                    await store.refresh()
                    if store.connected, store.display == nil, store.message != nil {
                        TrackerPresentation.shared.markUnconfirmed()
                    }
                    try? await Task.sleep(for: .seconds(15))
                }
            }
        }
    }
}
