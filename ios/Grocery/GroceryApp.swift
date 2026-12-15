import SwiftUI

@main
struct GroceryApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var store = try? GroceryStore.open()

    var body: some Scene {
        WindowGroup {
            if let store {
                GroceryHome(store: store)
                    .tint(.market)
                    .task(id: phase) {
                        guard phase == .active else { return }
                        while !Task.isCancelled {
                            await store.sync()
                            try? await Task.sleep(for: .seconds(30))
                        }
                    }
            } else {
                ContentUnavailableView {
                    Label("Lists unavailable", systemImage: "basket")
                } description: {
                    Text(GroceryFailure.invalidLibrary.localizedDescription)
                } actions: {
                    Button("Retry") { store = try? GroceryStore.open() }
                }
            }
        }
    }
}

extension Color {
    static let market = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0.31, green: 0.86, blue: 0.66, alpha: 1)
            : UIColor(red: 0.005, green: 0.405, blue: 0.30, alpha: 1)
    })
    static let surface = Color(uiColor: .secondarySystemGroupedBackground)
    static let canvas = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .systemGroupedBackground
            : UIColor(red: 0.949, green: 0.966, blue: 0.948, alpha: 1)
    })
}

extension View {
    func groceryErrors(_ store: GroceryStore) -> some View {
        alert("Couldn’t save", isPresented: Binding(get: { store.saveError != nil },
                                                    set: { if !$0 { store.saveError = nil } })) {
            Button("OK") { store.saveError = nil }
        } message: { Text(store.saveError ?? "") }
    }
}

struct GrocerySyncView: View {
    let store: GroceryStore
    @Environment(\.dismiss) private var dismiss
    @State private var key = ""
    @State private var confirmDisconnect = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Status", value: store.busy ? "Syncing…" : store.connected ? "Connected" : "This iPhone only")
                    if let date = store.lastSync {
                        LabeledContent("Last synced") { Text(date, style: .relative) + Text(" ago") }
                    }
                    if store.hasChanges { Label("Changes waiting to sync", systemImage: "clock") }
                    if let error = store.syncError { Text(error).foregroundStyle(.red) }
                } footer: {
                    Text("Your lists work offline. When connected, Grocery checks for updates while the app is open.")
                }
                if store.needsReview {
                    Section {
                        ForEach(store.conflictNames, id: \.self) { name in Text(name) }
                        Button("Keep iPhone changes") { Task { await store.resolve(keepPhone: true) } }
                        Button("Keep website changes") { Task { await store.resolve(keepPhone: false) } }
                    } header: {
                        Text("Changed on both devices")
                    } footer: {
                        Text("Choose which version to keep for these conflicting changes. Other updates will be combined.")
                    }
                } else if !store.connected {
                    Section {
                        SecureField("Smart Shopping sync key", text: $key)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                        Button(store.hasChanges ? "Connect and sync changes" : "Connect and download") {
                            Task {
                                await store.sync(connecting: key)
                                if store.connected { key = "" }
                            }
                        }.disabled(key.trimmed.isEmpty || store.busy)
                    } header: {
                        Text("Connect to Personal")
                    } footer: {
                        Text("Use the same key as Sync devices on the Grocery website. The key stays in this iPhone’s Keychain. Connecting will sync your local changes with the website.")
                    }
                } else {
                    Button("Sync now", systemImage: "arrow.triangle.2.circlepath") {
                        Task { await store.sync() }
                    }.disabled(store.busy)
                }
                if store.connected {
                    Button("Disconnect", role: .destructive) { confirmDisconnect = true }
                        .disabled(store.busy)
                        .confirmationDialog("Remove the sync key? Your lists and any unsent changes will stay on this phone.",
                                            isPresented: $confirmDisconnect, titleVisibility: .visible) {
                            Button("Disconnect", role: .destructive) { store.disconnect() }
                        }
                }
                Link("Open Grocery website", destination: URL(string: "https://personal.homehomehooray.com/smart-shopping.html")!)
            }
            .navigationTitle("Sync devices")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }
    }
}
