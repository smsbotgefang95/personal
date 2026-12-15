import AppIntents

// LiveActivityIntent runs in the host app, even for a Home Screen button.
// The widget extension cannot access the network client or the Keychain item.
struct TimerControlIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Change Time Tracker timer"
    static var isDiscoverable: Bool = false
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static var openAppWhenRun = false

    @Parameter(title: "Displayed revision") var revision: String
    @Parameter(title: "Activity") var target: String

    init() {}

    init(revision: String, taskID: String) {
        self.revision = revision
        self.target = taskID.isEmpty ? "stop" : taskID
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        #if TRACKER_WIDGET
        // iOS routes LiveActivityIntent to the app. Fail closed if it cannot.
        try requireHost()
        #else
        await TrackerStore.shared.performControl(revision: revision, taskID: target == "stop" ? nil : target)
        if TrackerStore.shared.display == nil, TrackerStore.shared.message != nil {
            TrackerPresentation.shared.markUnconfirmed()
        }
        await TrackerPresentation.shared.flush()
        #endif
        return .result()
    }

    #if TRACKER_WIDGET
    private func requireHost() throws {
        throw CocoaError(.featureUnsupported)
    }
    #endif
}
