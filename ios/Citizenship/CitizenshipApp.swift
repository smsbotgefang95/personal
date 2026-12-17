import SwiftUI

@main
struct CitizenshipApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var content = try? StudyContent.load()
    @State private var progress: StudyProgress
    @State private var player = StudyPlayer()
    @State private var tab = Tab.study
    private let preferences: UserDefaults

    init() {
        #if DEBUG
        if CommandLine.arguments.contains("-offlineUITest") {
            let name = "CitizenshipUITests"
            let store = UserDefaults(suiteName: name)!
            store.removePersistentDomain(forName: name)
            preferences = store
            _progress = State(initialValue: StudyProgress(url: URL.temporaryDirectory.appending(path: UUID().uuidString)))
            return
        }
        #endif
        preferences = .standard
        _progress = State(initialValue: StudyProgress())
    }

    private enum Tab { case study, words, listen, practice }

    var body: some Scene {
        WindowGroup {
            if let content, !content.questions.isEmpty {
                TabView(selection: $tab) {
                    QuestionsView(content: content) { tab = .listen }
                        .tabItem { Label("Study", systemImage: "book.fill") }.tag(Tab.study)
                    WordsView(content: content)
                        .tabItem { Label("Words", systemImage: "character.book.closed.fill") }.tag(Tab.words)
                    ListeningView(content: content)
                        .tabItem { Label("Listen", systemImage: "headphones") }.tag(Tab.listen)
                    PracticeView(content: content)
                        .tabItem { Label("Practice", systemImage: "checkmark.seal.fill") }.tag(Tab.practice)
                }
                .defaultAppStorage(preferences)
                .environment(progress).environment(player)
                .tint(.ocean)
                .onAppear {
                    progress.configure(defaultWords: content.defaultWordStatuses)
                    if player.list.items.isEmpty { player.select(content.questions) }
                }
                .sheet(item: Bindable(player).recording, onDismiss: player.recordingDismissed) { request in
                    RecordingSheet(request: request).environment(player)
                }
                .onChange(of: tab) { player.stopPreview() }
                .task(id: phase) {
                    guard phase == .active else { return }
                    while !Task.isCancelled {
                        await progress.sync()
                        try? await Task.sleep(for: .seconds(30))
                    }
                }
                .alert("Playback unavailable", isPresented: Binding(
                    get: { player.error != nil }, set: { if !$0 { player.error = nil } }
                )) { Button("OK") { player.error = nil } } message: { Text(player.error ?? "") }
            } else {
                ContentUnavailableView("Study set unavailable", systemImage: "book.closed",
                                       description: Text("The app is missing its question bank. Rebuild with citizenship.json."))
            }
        }
    }
}
