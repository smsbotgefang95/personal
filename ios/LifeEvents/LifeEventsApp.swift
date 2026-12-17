import SwiftUI
import WebKit

@main
struct LifeEventsApp: App {
    @StateObject private var host = JournalHost()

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
                Button("New Event") { host.command("new") }.keyboardShortcut("n")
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
#if os(iOS)
            if phase == .background {
                Color(uiColor: .systemBackground).ignoresSafeArea()
                Label("Life Events", systemImage: "book.closed").font(.title2)
            }
#endif
            if host.loadFailed {
                ContentUnavailableView {
                    Label("Couldn’t open Life Events", systemImage: "book.closed")
                } description: {
                    Text("The journal screen didn’t load. Your saved entries are unchanged.")
                } actions: {
                    Button("Try Again") { host.load() }
                }
            }
        }
        .onChange(of: phase) { _, newValue in
            if newValue == .active { host.command("active") }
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
        webView = view
        load()
        return view
    }

    func load() {
        guard let entry else { loadFailed = true; return }
        if loadFailed { loadFailed = false }
        webView?.loadFileURL(entry, allowingReadAccessTo: entry.deletingLastPathComponent())
    }

    func command(_ name: String) {
        guard !pairing, let webView, trusted(webView.url) else { return }
        webView.callAsyncJavaScript(
            "window.dispatchEvent(new CustomEvent('journal-command', {detail: command}))",
            arguments: ["command": name], in: nil, in: .page, completionHandler: nil
        )
    }

    func endPairing(_ paired: Bool) {
        let reply = pairingReply
        pairingReply = nil
        pairing = false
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
        if op == "pair" {
            guard !pairing else { replyHandler(nil, "busy"); return }
            pairingReply = replyHandler
            pairing = true
            return
        }
        Task {
            do {
                replyHandler(try await bridge.handle(op, input: input), nil)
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
