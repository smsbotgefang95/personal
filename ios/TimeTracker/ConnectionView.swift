import SwiftUI

struct ConnectionView: View {
    let store: TrackerStore
    @State private var key = ""
    @FocusState private var editing: Bool

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                if !editing {
                    Image(systemName: "timer")
                        .font(.system(size: 48, weight: .medium))
                        .foregroundStyle(.white)
                        .frame(width: 96, height: 96)
                        .background(.indigo.gradient, in: RoundedRectangle(cornerRadius: 25))
                        .padding(.top, 70).padding(.bottom, 24)
                }
                Text("Time Tracker")
                    .font(.system(.largeTitle, design: .rounded, weight: .bold))
                    .padding(.top, editing ? 24 : 0)
                Text("Start on your iPhone. Pick up the same timer in Time Analysis.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .padding(.top, 10).padding(.bottom, 36)

                SecureField("Time Analysis admin key", text: $key)
                    .textInputAutocapitalization(.never).autocorrectionDisabled()
                    .focused($editing).submitLabel(.go)
                    .onSubmit { connect() }
                    .padding().frame(minHeight: 54)
                    .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 16))
                    .accessibilityIdentifier("tracker.key")
                if let error = store.message {
                    Text(error).font(.footnote).foregroundStyle(.red).padding(.top, 12)
                }
                Button(action: connect) {
                    HStack {
                        if store.isRefreshing { ProgressView().tint(.white) }
                        Text(store.isRefreshing ? "Connecting…" : "Connect").bold()
                    }.frame(maxWidth: .infinity, minHeight: 36)
                }
                .buttonStyle(.borderedProminent).controlSize(.large)
                .disabled(!ready)
                .padding(.vertical, 14)
                Label("Your key is stored in Keychain on this iPhone.", systemImage: "lock.fill")
                    .font(.footnote).foregroundStyle(.secondary)

                Button("Try with sample activities") {
                    editing = false
                    key = ""
                    store.preview()
                }
                .font(.headline).frame(minHeight: 48).padding(.top, 32)
                .accessibilityIdentifier("tracker.demo")
                .disabled(store.isRefreshing)
                Text("Demo timers won’t change your records.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, 26).padding(.bottom, 32)
            .frame(maxWidth: 480)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color(uiColor: .systemGroupedBackground))
    }

    private var ready: Bool {
        !key.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !store.isRefreshing
    }

    private func connect() {
        guard ready else { return }
        editing = false
        Task { await store.connect(key) }
    }
}

struct TrackerSettings: View {
    let store: TrackerStore
    @Environment(\.dismiss) private var dismiss
    @State private var confirm = false
    @State private var error: String?

    var body: some View {
        @Bindable var presentation = TrackerPresentation.shared
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Source", value: store.isDemo ? "Sample activities" : "Time Analysis")
                    if let date = store.lastSync {
                        LabeledContent("Last synced") { Text(date, format: .dateTime.hour().minute().second()) }
                    }
                    if let message = store.message { Text(message).foregroundStyle(.secondary) }
                    if !store.isDemo {
                        Button("Refresh now") { Task { await store.refresh() } }
                            .disabled(store.isSaving || store.isRefreshing)
                    }
                } footer: {
                    Text(store.isDemo
                         ? "Demo changes disappear when you leave. Your Time Analysis data stays untouched."
                         : "Tracking requires an internet connection. Time Tracker checks for changes every 15 seconds while open.")
                }
                Section {
                    Toggle("Show timer on Lock Screen", isOn: $presentation.showLiveTimer)
                    if !store.isDemo { Text(TimerPush.shared.status).foregroundStyle(.secondary) }
                    if let error = presentation.activityError { Text(error).foregroundStyle(.secondary) }
                    if let error = presentation.widgetError { Text(error).foregroundStyle(.secondary) }
                } header: {
                    Text("Live Activity and widget")
                } footer: {
                    Text("The Lock Screen and Dynamic Island can show activity names. Add the Time Tracker widget from your Home Screen for quick access to favorites. Live Activity updates send timer labels through Apple. Open the app to refresh if delayed.")
                }
                Section("Using the tracker") {
                    Label("Tap an activity to start it. Switching saves the previous timer.", systemImage: "play.fill")
                    Label("Tap a star to keep an activity at the top on this iPhone.", systemImage: "star")
                }
                Section {
                    if store.isDemo {
                        Button("Exit demo", action: leave).accessibilityIdentifier("tracker.exitDemo")
                    } else {
                        Button("Disconnect", role: .destructive) { confirm = true }
                            .disabled(store.isSaving)
                            .confirmationDialog("Disconnect Time Tracker?", isPresented: $confirm, titleVisibility: .visible) {
                                Button("Disconnect", role: .destructive, action: leave)
                            } message: {
                                Text("This removes your key and favorites from this iPhone. Your records and any running timer stay on the server.")
                            }
                    }
                    if let error { Text(error).foregroundStyle(.red) }
                }
            }
            .navigationTitle("Settings").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }
    }

    private func leave() {
        do {
            try store.disconnect()
            dismiss()
        } catch { self.error = error.localizedDescription }
    }
}
