import ServiceManagement
import SwiftUI

struct TrackerPanel: View {
    let store: TrackerStore
    let showHistory: () -> Void
    let showSettings: () -> Void
    let openAnalysis: () -> Void

    var body: some View {
        Group {
            if store.connected {
                MacTrackerView(store: store, showHistory: showHistory, showSettings: showSettings, openAnalysis: openAnalysis)
            } else {
                ConnectView(store: store, settings: showSettings)
            }
        }
        .frame(width: 390, height: 580)
        .tint(.indigo)
    }
}

private struct ConnectView: View {
    let store: TrackerStore
    let settings: () -> Void
    @State private var key = ""
    @State private var connecting = false

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Label("Time Tracker", systemImage: "timer").font(.headline)
                Spacer()
                Button("Settings", systemImage: "gearshape", action: settings)
                    .labelStyle(.iconOnly).buttonStyle(.plain).help("Settings")
            }.padding(18)
            Spacer()
            VStack(spacing: 12) {
                Image(nsImage: NSApp.applicationIconImage).resizable().scaledToFit()
                    .frame(width: 74, height: 74).clipShape(RoundedRectangle(cornerRadius: 17))
                Text("One timer across devices").font(.title2.bold())
                Text("Start on your iPhone and pick up the same activity on your Mac or in Time Analysis.")
                    .font(.body).foregroundStyle(.secondary).multilineTextAlignment(.center)
            }
            .padding(.horizontal, 28)
            Spacer()
            VStack(alignment: .leading, spacing: 11) {
                Text("Time Analysis admin key").font(.headline)
                SecureField("Enter your private key", text: $key)
                    .textFieldStyle(.roundedBorder).controlSize(.large)
                    .disabled(connecting).onSubmit(connect)
                    .accessibilityIdentifier("connect.key")
                if let message = store.message {
                    Text(message).font(.callout).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
                }
                Button(action: connect) {
                    Text(connecting ? "Connecting…" : "Connect").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent).controlSize(.large)
                .disabled(!ready).accessibilityIdentifier("connect.submit")
                Label("Saved in Keychain on this Mac.", systemImage: "lock.fill")
                    .font(.callout).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 26)
            Spacer()
            Button("Try with sample activities") {
                key = ""
                store.preview()
            }
            .disabled(connecting).accessibilityIdentifier("connect.demo")
            Text("Demo changes stay separate from your records.")
                .font(.caption).foregroundStyle(.secondary).padding(.top, 6)
            Spacer()
            Divider()
            HStack {
                Text("⌃⌥T  ·  Open tracker").foregroundStyle(.secondary)
                    .opacity(UserDefaults.standard.bool(forKey: "useShortcut") && !UserDefaults.standard.bool(forKey: "shortcutUnavailable") ? 1 : 0)
                Spacer()
                Button("Quit") { NSApp.terminate(nil) }.buttonStyle(.plain)
            }.padding(.horizontal, 18).padding(.vertical, 13)
        }
    }

    private var ready: Bool {
        !connecting && !store.isRefreshing && !key.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func connect() {
        guard ready else { return }
        connecting = true
        Task {
            await store.connect(key)
            key = ""
            connecting = false
        }
    }
}

struct MacPreferences: View {
    let store: TrackerStore
    let shortcutChanged: () -> Bool
    let done: () -> Void
    @AppStorage("showInDock") private var showInDock = true
    @AppStorage("showActivity") private var showActivity = true
    @AppStorage("useShortcut") private var useShortcut = true
    @AppStorage("shortcutUnavailable") private var unavailable = false
    @State private var login = SMAppService.mainApp.status
    @State private var failure: String?
    @State private var confirm = false

    var body: some View {
        VStack(spacing: 0) {
            Form {
                Section("Dock and menu bar") {
                    Toggle("Show in Dock", isOn: Binding(get: { showInDock }, set: changeDock))
                        .accessibilityIdentifier("settings.showInDock")
                    Toggle("Show activity name next to elapsed time", isOn: $showActivity)
                    Toggle("Open Time Tracker with ⌃⌥T", isOn: $useShortcut)
                        .onChange(of: useShortcut) { unavailable = !shortcutChanged() }
                    if useShortcut && unavailable {
                        Text("Shortcut unavailable. Check other apps using Control–Option–T.")
                            .foregroundStyle(.orange)
                    }
                    Toggle("Launch at login", isOn: Binding(get: {
                        login == .enabled || login == .requiresApproval
                    }, set: changeLogin))
                    if login == .requiresApproval {
                        Button("Approve in Login Items…") { SMAppService.openSystemSettingsLoginItems() }
                    }
                }
                Section("Time Analysis") {
                    LabeledContent("Connection", value: store.isDemo ? "Demo" : store.connected ? "Connected" : "Disconnected")
                    if let date = store.lastSync {
                        LabeledContent("Last sync") { Text(date, format: .dateTime.hour().minute().second()) }
                    }
                    if let message = store.message { Text(message).foregroundStyle(.secondary) }
                    if store.connected {
                        HStack {
                            Text(store.isDemo ? "Demo changes are temporary." : "Favorites are saved on this Mac.")
                                .font(.callout).foregroundStyle(.secondary)
                            Spacer()
                            Button(store.isDemo ? "Exit demo" : "Disconnect…") {
                                if store.isDemo { disconnect() } else { confirm = true }
                            }
                            .disabled(store.isSaving)
                        }
                    }
                }
            }.formStyle(.grouped)
            HStack {
                Text("Time Tracker for Mac").foregroundStyle(.secondary)
                Spacer()
                Button("Done", action: done).keyboardShortcut(.defaultAction)
            }.padding(.horizontal, 22).padding(.bottom, 16)
        }
        .frame(width: 440, height: 470)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            login = SMAppService.mainApp.status
        }
        .alert("Disconnect this Mac?", isPresented: $confirm) {
            Button("Disconnect", role: .destructive, action: disconnect)
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Removes the key and favorites on this Mac. Your records and any running timer remain in Time Analysis.")
        }
        .alert("Couldn’t update settings", isPresented: Binding(get: { failure != nil }, set: { if !$0 { failure = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(failure ?? "") }
    }

    private func changeDock(_ enabled: Bool) {
        guard NSApp.setActivationPolicy(enabled ? .regular : .accessory) else {
            failure = "macOS could not update Dock visibility. Please try again."
            return
        }
        showInDock = enabled
        NSApp.activate()
    }

    private func changeLogin(_ enabled: Bool) {
        do {
            if enabled { try SMAppService.mainApp.register() }
            else { try SMAppService.mainApp.unregister() }
        } catch { failure = error.localizedDescription }
        login = SMAppService.mainApp.status
    }

    private func disconnect() {
        guard !store.isSaving else { return }
        do { try store.disconnect(); done() }
        catch { failure = error.localizedDescription }
    }
}
