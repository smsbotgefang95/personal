import SwiftUI

@main
struct TimeTrackerApp: App {
    @UIApplicationDelegateAdaptor(TimerAppDelegate.self) private var delegate
    private enum Screen { case track, history }
    @Environment(\.scenePhase) private var phase
    @State private var store = TrackerStore.shared
    @State private var settings = false
    @State private var pickerID = UUID()
    @State private var screen: Screen = .track

    var body: some Scene {
        WindowGroup {
            Group {
                if store.connected {
                    TabView(selection: $screen) {
                        TrackerView(store: store) { settings = true }
                            .id(pickerID)
                            .tabItem { Label("Track", systemImage: "timer") }
                            .tag(Screen.track)
                        HistoryView(store: store)
                            .tabItem { Label("History", systemImage: "clock.arrow.circlepath") }
                            .tag(Screen.history)
                    }
                    .sheet(isPresented: $settings) { TrackerSettings(store: store) }
                } else {
                    ConnectionView(store: store)
                }
            }
            .tint(.indigo)
            .onOpenURL { url in
                guard url == TrackerLinks.switchTask else { return }
                settings = false
                screen = .track
                pickerID = UUID() // Show favorites and recents, even after a previous search.
            }
            .task(id: phase) {
                #if DEBUG && targetEnvironment(simulator)
                if ProcessInfo.processInfo.arguments.contains("--demo"), !store.connected {
                    store.preview()
                    if ProcessInfo.processInfo.arguments.contains("--history") { screen = .history }
                    if ProcessInfo.processInfo.arguments.contains("--running"), let task = store.recents.first {
                        store.start(task)
                    }
                }
                #endif
                guard phase == .active else { return }
                store.restoreAfterUnlock()
                if !store.connected, store.message == nil {
                    screen = .track
                    TrackerPresentation.shared.publish(nil)
                }
                while !Task.isCancelled {
                    await store.refresh()
                    store.syncPush()
                    if store.connected, store.display == nil, store.message != nil {
                        TrackerPresentation.shared.markUnconfirmed()
                    }
                    try? await Task.sleep(for: .seconds(15))
                }
            }
        }
    }
}
