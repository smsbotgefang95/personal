import SwiftUI
import WebKit
import LocalAuthentication
import Network
#if os(iOS)
import BackgroundTasks
#endif

// The push contains no journal data. Register through the native transport only.
// Both signed desktop/device development builds use the sandbox APNs entitlement.
#if os(iOS)
@MainActor
private final class PushDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        application.registerForRemoteNotifications()
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        JournalHost.shared.registerPush(token)
    }

    func applicationProtectedDataDidBecomeAvailable(_ application: UIApplication) {
        JournalHost.shared.retryPushRegistration()
        JournalHost.shared.refresh("protectedData")
    }

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable:Any],
                     fetchCompletionHandler completion: @escaping (UIBackgroundFetchResult) -> Void) {
        guard (userInfo["aps"] as? [String:Any])?["content-available"] as? Int == 1,
              application.isProtectedDataAvailable else { completion(.noData); return }
        let background = application.applicationState == .background
        let work = Task {
            do {
                let changed = try await JournalHost.shared.receivePush(background: background)
                completion(changed ? .newData : .noData)
            } catch { completion(.failed) }
        }
        Task {
            try? await Task.sleep(for: .seconds(23))
            work.cancel()
        }
    }
}
#else
@MainActor
private final class PushDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApplication.shared.registerForRemoteNotifications()
    }

    func application(_ application: NSApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        JournalHost.shared.registerPush(token)
    }

    func application(_ application: NSApplication, didReceiveRemoteNotification userInfo: [String:Any]) {
        guard (userInfo["aps"] as? [String:Any])?["content-available"] as? Int == 1 else { return }
        Task { _ = try? await JournalHost.shared.receivePush(background: !application.isActive) }
    }
}
#endif

@main
struct LifeEventsApp: App {
    #if os(iOS)
    @UIApplicationDelegateAdaptor(PushDelegate.self) private var pushDelegate
    #else
    @NSApplicationDelegateAdaptor(PushDelegate.self) private var pushDelegate
    #endif
    @StateObject private var host = JournalHost.shared

    var body: some Scene {
#if os(macOS)
        // A single journal window keeps one writer for this Mac's pending edits.
        Window("Life Events", id: "journal") {
            JournalWindow(host: host)
                .frame(minWidth: 760, minHeight: 560)
        }
        .defaultSize(width: 1120, height: 840)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("New Entry") { host.command("new") }.keyboardShortcut("n")
                Button("Sync Now") { host.command("sync") }.keyboardShortcut("r")
            }
            CommandGroup(after: .pasteboard) {
                Button("Search Journal") { host.command("search") }.keyboardShortcut("f")
            }
        }
#else
        WindowGroup {
            JournalWindow(host: host)
        }
        .backgroundTask(.appRefresh(JournalHost.refreshID)) {
            await host.scheduledRefresh()
        }
#endif
    }
}

private struct JournalWindow: View {
    @ObservedObject var host: JournalHost
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ZStack {
            JournalPage(host: host)
#if os(iOS)
                // WebKit exposes the physical safe area to the journal's CSS.
                // Keep SwiftUI's keyboard avoidance for editing lower fields.
                .ignoresSafeArea(.container)
#endif
            .allowsHitTesting(!host.locked && phase == .active)
            .accessibilityHidden(host.locked || phase != .active)
            if host.loadFailed {
                ContentUnavailableView {
                    Label("Couldn’t open Life Events", systemImage: "book.closed")
                } description: {
                    Text("The journal screen didn’t load. Your saved entries are unchanged.")
                } actions: {
                    Button("Try Again") { host.load() }
                }
            }
            if host.locked || phase != .active {
                Rectangle().fill(.background).ignoresSafeArea()
                VStack(spacing: 16) {
                    Image(systemName: "lock.fill").font(.largeTitle).foregroundStyle(.tint)
                    Text("Life Events").font(.title.bold())
                    if phase == .active && host.locked {
                        if let message = host.authError {
                            Text(message).multilineTextAlignment(.center)
                        }
                        Button("Unlock journal") { host.unlock() }
                            .buttonStyle(.borderedProminent)
                            .keyboardShortcut(.defaultAction)
                            .disabled(host.authenticating)
                    }
                }.padding()
            }
        }
        .onChange(of: phase, initial: true) { _, newValue in
            host.sceneChanged(newValue)
        }
#if os(macOS)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.willResignActiveNotification)) { _ in
            host.sceneChanged(.inactive)
        }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            host.sceneChanged(.active)
        }
#endif
        .onDisappear { host.lock() }
        .onReceive(Timer.publish(every: 1, on: .main, in: .common).autoconnect()) { _ in
            host.checkTimeout()
        }
        .sheet(isPresented: $host.pairing, onDismiss: { host.endPairing(false) }) {
            PairDevice(host: host)
        }
    }
}

private struct PairDevice: View {
    @ObservedObject var host: JournalHost
    @State private var secret = ""
    @State private var feedback: String?
    @State private var checking = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Connect Life Events").font(.title2.bold())
            Text("Paste the private device key from your Life Events setup. It will be stored in this device’s Keychain.")
            SecureField("Device key", text: $secret)
                .autocorrectionDisabled()
                .textFieldStyle(.roundedBorder)
                .focused($focused)
                .disabled(checking)
#if os(iOS)
                .textInputAutocapitalization(.never)
#endif
                .onSubmit { connect() }
            if let feedback { Text(feedback).foregroundStyle(.red) }
            HStack {
                Button("Cancel") {
                    secret = ""
                    host.endPairing(false)
                }
                .disabled(checking)
                .keyboardShortcut(.cancelAction)
                Spacer()
                if checking { ProgressView().controlSize(.small) }
                Button("Connect") { connect() }
                    .buttonStyle(.borderedProminent)
                    .keyboardShortcut(.defaultAction)
                    .disabled(checking || secret.isEmpty)
            }
        }
        .padding(24)
        .interactiveDismissDisabled(checking)
        .onAppear { focused = true }
#if os(macOS)
        .frame(width: 420)
#else
        .presentationDetents([.medium, .large])
#endif
    }

    private func connect() {
        guard !checking, !secret.isEmpty else { return }
        checking = true
        feedback = nil
        Task {
            do {
                try await host.bridge.pair(secret)
                secret = ""
                host.endPairing(true)
            } catch let problem as JournalError {
                feedback = problem.message
            } catch {
                feedback = "Unable to connect. Please try again."
            }
            checking = false
        }
    }
}

@MainActor
private final class JournalHost: NSObject, ObservableObject, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    @Published private(set) var locked = true
    @Published private(set) var authenticating = false
    @Published private(set) var authError: String?
    static let shared = JournalHost()
    private var tokenToRegister: Data?
    private var registering = false

    func registerPush(_ token: Data) {
        tokenToRegister = token
        retryPushRegistration()
    }

    func retryPushRegistration() {
        guard !registering, let token = tokenToRegister else { return }
        registering = true
        Task {
            let registered = (try? await bridge.registerPush(token)) == true
            registering = false
            if tokenToRegister != token { retryPushRegistration() }
            else if registered { tokenToRegister = nil }
        }
    }

    func receivePush(background: Bool) async throws -> Bool {
        UserDefaults.standard.set(Int(Date().timeIntervalSince1970), forKey:"lastSilentReceipt")
        checkTimeout()
        if active && !locked {
            command("sync")
            return false
        }
        if let job { await job.value }
        try Task.checkCancellation()
        let changed = try await bridge.refresh(locked: locked, trigger: background ? "silentPushBackground" : "silentPush")
        if active && !locked { command("active") }
        return changed
    }

    private let network = NWPathMonitor()
    private var offline = false
    private var ticker: Task<Void,Never>?
    private var job: Task<Void,Never>?

    override init() {
        super.init()
        network.pathUpdateHandler = { [weak self] path in
            Task { @MainActor in
                guard let self else { return }
                let reconnect = self.offline && path.status == .satisfied
                self.offline = path.status != .satisfied
                if reconnect { self.refresh("reconnected") }
            }
        }
        network.start(queue: DispatchQueue(label:"LifeEvents.reachability"))
        ticker = Task { [weak self] in
            while !Task.isCancelled {
                #if os(macOS)
                try? await Task.sleep(for: .seconds(300))
                #else
                try? await Task.sleep(for: .seconds(60))
                #endif
                self?.refresh("timer")
            }
        }
    }

    #if os(iOS)
    static let refreshID = "com.homehomehooray.personal.LifeEvents.refresh"
    func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: Self.refreshID)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }
    func scheduledRefresh() async {
        schedule()
        guard UIApplication.shared.isProtectedDataAvailable, locked || !active else { return }
        _ = try? await bridge.refresh(locked: locked, trigger: "scheduled")
    }
    #endif

    func refresh(_ trigger: String) {
        retryPushRegistration()
        if active && !locked {
            if trigger == "reconnected" { command("sync") }
            return
        }
        guard job == nil else { return }
        #if os(iOS)
        guard UIApplication.shared.isProtectedDataAvailable else { return }
        let lease = UIApplication.shared.beginBackgroundTask(withName: "Journal sync") { [weak self] in
            self?.job?.cancel()
        }
        #endif
        job = Task { [weak self] in
            defer {
                #if os(iOS)
                if lease != .invalid { UIApplication.shared.endBackgroundTask(lease) }
                #endif
                self?.job = nil
            }
            guard let self, locked || !active else { return }
            _ = try? await bridge.refresh(locked: locked, trigger: trigger)
            if active && !locked { command("active") }
        }
    }

    private var active = false
    private var context: LAContext?
    private var hasLoaded = false
    private var lastInput = ContinuousClock.now
    private var minutes: Int {
        let value = UserDefaults.standard.integer(forKey: "journalIdleMinutes")
        return [1, 5, 15, 30].contains(value) ? value : 5
    }

    func checkTimeout() {
        if !locked && lastInput.duration(to: .now) >= .seconds(minutes * 60) { lock() }
    }

    func lock() {
        context?.invalidate()
        context = nil
        authenticating = false
        webView?.isHidden = true
        let newlyLocked = !locked
        locked = true
        if newlyLocked {
            if let running = job {
                Task { await running.value; if locked { refresh("lock") } }
            } else { refresh("lock") }
        }
        if pairing { endPairing(false) }
    }

    func sceneChanged(_ phase: ScenePhase) {
        active = phase == .active
        if active { retryPushRegistration() }
        if phase == .background && authenticating { lock() }
        checkTimeout()
        webView?.isHidden = locked || !active
        if active && !locked { command("active") }
        else if active { refresh("activation") }
        #if os(iOS)
        if phase == .background {
            schedule()
            refresh("background")
        }
        #endif
    }

    func unlock() {
        guard active, locked, !authenticating else { return }
        authError = nil
        let challenge = LAContext()
        guard challenge.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else {
            authError = "Set up a device passcode or login password to unlock Life Events."
            return
        }
        context = challenge
        authenticating = true
        Task {
            let allowed = (try? await challenge.evaluatePolicy(.deviceOwnerAuthentication,
                localizedReason: "Unlock your private Life Events journal")) == true
            guard context === challenge else { return }
            guard allowed else {
                authenticating = false
                context = nil
                authError = "Journal locked. Try again when ready."
                return
            }
            await bridge.journalOpened()
            guard context === challenge else { return }
            authenticating = false
            context = nil
            lastInput = .now
            locked = false
            webView?.isHidden = !active
            if !hasLoaded { load() } else if active { command("active") }
        }
    }

    @Published var loadFailed = false
    @Published var pairing = false
    private var pairingReply: ((Any?, String?) -> Void)?
    private weak var webView: WKWebView?
    private let entry = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")
    let bridge = JournalBridge()

    func makeView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "journal")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.allowsLinkPreview = false
#if os(iOS)
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.keyboardDismissMode = .interactive
        view.scrollView.alwaysBounceVertical = false
        view.isOpaque = false
        view.backgroundColor = .clear
#endif
        view.isHidden = locked || !active
        webView = view
        hasLoaded = false
        if !locked { load() }
        return view
    }

    func load() {
        guard !locked else { hasLoaded = false; return }
        hasLoaded = true
        guard let entry else { loadFailed = true; return }
        if loadFailed { loadFailed = false }
        webView?.loadFileURL(entry, allowingReadAccessTo: entry.deletingLastPathComponent())
    }

    func command(_ name: String) {
        checkTimeout()
        guard !locked, active, !pairing, let webView, trusted(webView.url) else { return }
        webView.callAsyncJavaScript(
            "window.dispatchEvent(new CustomEvent('journal-command', {detail: command}))",
            arguments: ["command": name], in: nil, in: .page, completionHandler: nil
        )
    }

    func endPairing(_ paired: Bool) {
        let reply = pairingReply
        pairingReply = nil
        pairing = false
        if paired { retryPushRegistration() }
        reply?(["paired": paired], nil)
    }

    private func trusted(_ url: URL?) -> Bool {
        guard let url, let entry, url.isFileURL, (url.host ?? "") == (entry.host ?? "") else { return false }
        return url.resolvingSymlinksInPath().path == entry.resolvingSymlinksInPath().path
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let permitted = action.targetFrame?.isMainFrame == true && trusted(action.request.url)
        decisionHandler(permitted ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        endPairing(false)
        load()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as? URLError)?.code != .cancelled { loadFailed = true }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as? URLError)?.code != .cancelled { loadFailed = true }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.name == "journal", message.webView === webView,
              message.frameInfo.isMainFrame, trusted(message.frameInfo.request.url),
              let input = message.body as? [String: Any], let op = input["op"] as? String else {
            replyHandler(nil, "invalid")
            return
        }
        checkTimeout()
        // Commits already in flight may finish while shielded. Never return
        // credentials or journal content to a locked view.
        guard !locked || op == "write" || op == "drafts" else {
            replyHandler(nil, "locked")
            return
        }
        if op == "privacy" {
            if let action = input["action"] as? String {
                if action == "lock" { lock() }
                if action == "activity" && active { lastInput = .now }
                if action == "delay", active, let value = input["minutes"] as? Int,
                   [1, 5, 15, 30].contains(value) {
                    UserDefaults.standard.set(value, forKey: "journalIdleMinutes")
                    lastInput = .now
                }
            }
            replyHandler(["minutes": minutes], nil)
            return
        }
        if op == "pair" {
            guard !pairing else { replyHandler(nil, "busy"); return }
            pairingReply = replyHandler
            pairing = true
            return
        }
        Task {
            do {
                let result = try await bridge.handle(op, input: input)
                if locked && op != "write" && op != "drafts" { replyHandler(nil, "locked"); return }
                replyHandler(result, nil)
            } catch let error as JournalError {
                replyHandler(nil, error.rawValue)
            } catch {
                // Do not expose paths, credentials, transport or payload details.
                replyHandler(nil, "storage")
            }
        }
    }
}

#if os(iOS)
private struct JournalPage: UIViewRepresentable {
    let host: JournalHost
    func makeUIView(context: Context) -> WKWebView { host.makeView() }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#else
private struct JournalPage: NSViewRepresentable {
    let host: JournalHost
    func makeNSView(context: Context) -> WKWebView { host.makeView() }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#endif
