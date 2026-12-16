import SwiftUI

@main @MainActor
struct MyHealthApp: App {
    @State private var model = HealthModel()
    @Environment(\.scenePhase) private var phase
    @Environment(\.colorScheme) private var scheme

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(scheme == .dark ? Color.seaGlass : Color.lagoon)
                .onChange(of: phase, initial: true) { _, state in
                    if state == .background { model.background() }
                    if state == .active { Task { await model.refresh() } }
                }
                .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
                    if phase == .active { Task { await model.refresh() } }
                }
        }
    }
}

private struct RootView: View {
    @Environment(HealthModel.self) private var model
    @Environment(\.scenePhase) private var phase
    private enum Tab { case today, labs, journal, profile }
    @State private var selected = Tab.today
    @State private var flagRequest: UUID?

    var body: some View {
        @Bindable var model = model
        Group {
            if model.loadFailed {
                ContentUnavailableView {
                    Label("Profile unavailable", systemImage: "lock.doc")
                } description: {
                    Text("Unlock your iPhone and retry. Your saved file has been left untouched.")
                } actions: {
                    Button("Try again") { model.load() }.buttonStyle(.borderedProminent)
                }
            } else if model.locked {
                ContentUnavailableView {
                    Label("My Health is locked", systemImage: "lock.fill")
                } actions: {
                    Button("Unlock") { Task { await model.unlock() } }
                        .buttonStyle(.borderedProminent).disabled(model.authenticating)
                }
            } else {
                TabView(selection: $selected) {
                    Dashboard {
                        flagRequest = UUID()
                        selected = .labs
                    }.tabItem { Label("Today", systemImage: "square.grid.2x2.fill") }.tag(Tab.today)
                    LabsView(flagRequest: $flagRequest)
                        .tabItem { Label("Labs", systemImage: "testtube.2") }.tag(Tab.labs)
                    Journal().tabItem { Label("Journal", systemImage: "book.closed.fill") }.tag(Tab.journal)
                    ProfileView().tabItem { Label("Profile", systemImage: "person.crop.circle") }.tag(Tab.profile)
                }
                .id(model.demo)
                .onChange(of: model.demo) { selected = .today; flagRequest = nil }
                .safeAreaInset(edge: .top, spacing: 0) {
                    if model.demo {
                        HStack {
                            Text("Sample data · Not saved").font(.caption.bold())
                            Spacer()
                            Button("Exit demo") { model.reset() }.font(.subheadline.bold())
                        }
                        .padding(.horizontal).padding(.vertical, 10)
                        .background(.thinMaterial)
                    }
                }
                .sheet(item: $model.sheet, onDismiss: {
                    // HealthKit must not present while SwiftUI is still dismissing our sheet.
                    Task { await model.sheetDidDismiss() }
                }) { sheet in
                    Group {
                        switch sheet {
                        case .profile:
                            ProfileEditor(profile: model.profile, snapshot: model.snapshot, onSave: model.updateProfile)
                        case .access:
                            HealthAccessView()
                        case .entry(let metric, let reading):
                            LogEditor(metric: metric, item: reading, pounds: model.profile.usePounds)
                        }
                    }.overlay { cover }
                }
            }
        }
        .privacySensitive()
        .overlay { cover }
        .alert("My Health", isPresented: Binding(get: { model.errorMessage != nil },
                                                set: { if !$0 { model.errorMessage = nil } })) {
            Button("OK") { model.errorMessage = nil }
        } message: { Text(model.errorMessage ?? "") }
    }

    @ViewBuilder private var cover: some View {
        if phase != .active {
            Rectangle().fill(.tide).ignoresSafeArea().overlay {
                HealthMark().frame(width: 76, height: 76)
            }
        }
    }
}
