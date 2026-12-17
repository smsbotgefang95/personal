import SwiftUI

@main @MainActor
struct MyHealthApp: App {
    @State private var model = HealthSession.model
    @State private var backups = AutomaticBackups()
    @Environment(\.scenePhase) private var phase
    @Environment(\.colorScheme) private var scheme

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .environment(backups)
                .onReceive(NotificationCenter.default.publisher(for: .init("MyHealth.recordsSaved"))) { _ in
                    backups.schedule(model)
                }
                .onChange(of: model.locked) { _, _ in backups.schedule(model) }
                .onChange(of: model.loadFailed) { _, _ in backups.schedule(model) }
                .onChange(of: model.demo) { _, _ in backups.schedule(model) }
                .tint(scheme == .dark ? Color.seaGlass : Color.lagoon)
                .onChange(of: phase, initial: true) { _, state in
                    if state == .background {
                        if backups.pending { backups.schedule(model, immediate: true) }
                        model.background()
                    }
                    if state == .active {
                        backups.schedule(model)
                        Task { await model.refresh() }
                    }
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
    private enum Tab { case today, daily, labs, journal, profile }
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
                    DailyView(store: model.daily)
                        .tabItem { Label("Daily", systemImage: "checklist") }.tag(Tab.daily)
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

// Serialize disk work away from the main actor. A burst of saves replaces the
// pending request, and foregrounding catches changes made before suspension.
private actor BackupWriter {
    func update(_ vault: BackupVault) throws -> [AutomaticCopy] {
        try Task.checkCancellation()
        let key = try RecoveryKey.device(create: true)
        return try vault.updateAutomatic(key: key)
    }
}

@MainActor @Observable
final class AutomaticBackups {
    private let writer = BackupWriter()
    private var job: Task<Void, Never>?
    private var generation = 0
    private(set) var items = [AutomaticCopy]()
    private(set) var status = ""
    var pending: Bool { status == "Checking saved changes…" }
    var enabled = !UserDefaults.standard.bool(forKey: "automaticBackupsDisabled") {
        didSet { UserDefaults.standard.set(!enabled, forKey: "automaticBackupsDisabled") }
    }

    func schedule(_ model: HealthModel, immediate: Bool = false) {
        generation += 1
        let token = generation
        job?.cancel()
        job = nil
        let vault = BackupVault(root: model.backupDirectory)
        if items.isEmpty { items = (try? vault.copies()) ?? [] }
        guard enabled, !model.demo, !model.loadFailed, !model.locked else { status = ""; return }
        status = "Checking saved changes…"
        job = Task {
            for attempt in 0...2 {
                do {
                    if !immediate || attempt > 0 { try await Task.sleep(for: .seconds(attempt == 0 ? 1.5 : 4)) }
                    try Task.checkCancellation()
                    let list = try await writer.update(vault)
                    guard generation == token else { return }
                    items = list
                    status = list.isEmpty ? "Waiting for your first record" : "Up to date"
                    return
                } catch BackupIssue.empty {
                    if generation == token { status = "Waiting for your first record" }
                    return
                } catch {
                    guard generation == token, !Task.isCancelled else { return }
                    if attempt == 2 {
                        status = (error as? BackupIssue)?.rawValue ?? "Backup failed. Check free space and try again."
                    }
                }
            }
        }
    }
}
