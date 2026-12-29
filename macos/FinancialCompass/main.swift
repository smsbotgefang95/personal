import AppKit
import WebKit

// Keep financial data out of URLs, browser storage, the console and the app bundle.
private func readSnapshot(at script: URL, saving review: Data?) -> Data? {
    let process = Process()
    let pipe = Pipe()
    process.executableURL = URL(fileURLWithPath: "/opt/homebrew/bin/python3")
    process.arguments = ["-I", "-B", script.path] + (review == nil ? [] : ["save-review"])
    process.environment = ["PATH": "/usr/bin:/bin", "HOME": NSHomeDirectory()]
    let input = review == nil ? nil : Pipe()
    if let input {
        // A failed reader must not terminate the app with SIGPIPE.
        guard fcntl(input.fileHandleForWriting.fileDescriptor, F_SETNOSIGPIPE, 1) == 0 else { return nil }
        process.standardInput = input
    } else {
        process.standardInput = FileHandle.nullDevice
    }
    process.standardOutput = pipe
    process.standardError = FileHandle.nullDevice
    do {
        try process.run()
        if let review, let writer = input?.fileHandleForWriting {
            // Drain output concurrently and always send EOF to the reader.
            DispatchQueue.global(qos: .userInitiated).async {
                defer { try? writer.close() }
                try? writer.write(contentsOf: review)
            }
        }
        let data = try pipe.fileHandleForReading.readToEnd()
        process.waitUntilExit()
        return process.terminationStatus == 0 ? data : nil
    } catch {
        return nil
    }
}

@main
@MainActor
final class FinancialCompass: NSObject, NSApplicationDelegate, NSWindowDelegate,
                              WKScriptMessageHandler, WKNavigationDelegate {
    private let webRoot = Bundle.main.resourceURL!.appendingPathComponent("Web", isDirectory: true)
    private var page: URL { webRoot.appendingPathComponent("index.html") }
    private var window: NSWindow?
    private var busy = false
    private var pageGeneration = 0

    static func main() {
        let app = NSApplication.shared
        let delegate = FinancialCompass()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let child = NSMenu(title: title)
            bar.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = child
            return child
        }
        let app = menu("Financial Compass")
        app.addItem(withTitle: "About Financial Compass", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Hide Financial Compass", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "Quit Financial Compass", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("Edit")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        menu("View").addItem(withTitle: "Reload", action: #selector(reload), keyEquivalent: "r").target = self
        let windows = menu("Window")
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = bar
        showWindow()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showWindow()
        return true
    }

    private func showWindow() {
        if window == nil {
            let configuration = WKWebViewConfiguration()
            configuration.websiteDataStore = .nonPersistent()
            configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
            configuration.userContentController.add(self, name: "compass")
            let size = NSRect(x: 0, y: 0, width: 1180, height: 785)
            let view = WKWebView(frame: size, configuration: configuration)
            view.navigationDelegate = self
            view.allowsMagnification = true
            view.setAccessibilityLabel("Accounts and Transactions")
            let frame = NSWindow(contentRect: size, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                                 backing: .buffered, defer: false)
            frame.title = "Financial Compass"
            frame.isRestorable = false
            frame.isReleasedWhenClosed = false
            frame.contentMinSize = NSSize(width: 390, height: 550)
            frame.contentView = view
            frame.delegate = self
            frame.center()
            window = frame
            view.loadFileURL(page, allowingReadAccessTo: webRoot)
        }
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    func windowWillClose(_ notification: Notification) {
        let view = window?.contentView as? WKWebView
        view?.configuration.userContentController.removeScriptMessageHandler(forName: "compass")
        window?.contentView = nil
        window = nil
        pageGeneration += 1
    }

    private func localPage(_ url: URL?) -> Bool {
        guard let url, url.isFileURL else { return false }
        return url.resolvingSymlinksInPath().path == page.resolvingSymlinksInPath().path
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let allowed = action.targetFrame?.isMainFrame == true && localPage(action.request.url)
        decisionHandler(allowed ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard webView === window?.contentView else { return }
        pageGeneration += 1
        webView.loadFileURL(page, allowingReadAccessTo: webRoot)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "compass", let view = message.webView,
              view === window?.contentView, message.frameInfo.isMainFrame,
              localPage(view.url), localPage(message.frameInfo.request.url) else { return }
        if message.body as? String == "refresh" {
            if !busy { requestSnapshot(for: view) }
            return
        }
        if let order = (message.body as? [String: String])?["amazonOrder"],
           order.count == 19,
           order.range(of: "^[0-9]{3}-[0-9]{7}-[0-9]{7}$", options: .regularExpression) != nil,
           let url = URL(string: "https://www.amazon.com/gp/your-account/order-details?orderID=" + order) {
            NSWorkspace.shared.open(url)
            return
        }
        guard var request = message.body as? [String: Any],
              request.removeValue(forKey: "action") as? String == "saveReview" else { return }
        guard !busy else { return reviewFailed("busy", in: view) }
        guard request.count == 3, request["id"] is String, request["revision"] is String,
              request["review"] is [String: Any], JSONSerialization.isValidJSONObject(request),
              let data = try? JSONSerialization.data(withJSONObject: request), data.count <= 65536 else {
            return reviewFailed("invalid", in: view)
        }
        requestSnapshot(for: view, saving: data)
    }

    @objc private func reload() {
        guard !busy, let view = window?.contentView as? WKWebView, localPage(view.url) else { return }
        view.callAsyncJavaScript("window.requestCompassRefresh()", arguments: [:],
                                 in: nil, in: .page, completionHandler: nil)
    }

    private func reviewFailed(_ error: String?, in view: WKWebView) {
        let code = error.flatMap { ["stale", "invalid", "busy"].contains($0) ? $0 : nil } ?? "unavailable"
        view.callAsyncJavaScript("window.reviewFailed(code)", arguments: ["code": code],
                                 in: nil, in: .page, completionHandler: nil)
    }

    private func requestSnapshot(for view: WKWebView, saving review: Data? = nil) {
        busy = true
        let generation = pageGeneration
        let script = Bundle.main.resourceURL!.appendingPathComponent("financial_compass/viewer.py")
        Task { [weak view] in
            let data = await Task.detached(priority: .userInitiated) {
                readSnapshot(at: script, saving: review)
            }.value
            busy = false
            guard let active = window?.contentView as? WKWebView, localPage(active.url) else { return }
            // A replacement page may have requested data while a save was running.
            if generation != pageGeneration {
                requestSnapshot(for: active)
                return
            }
            guard let view, view === active else { return }
            let response = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
            guard let object = response, object["error"] == nil,
                  object["accounts"] is [Any], object["transactions"] is [Any] else {
                if review != nil {
                    reviewFailed(response?["error"] as? String, in: view)
                } else {
                    view.callAsyncJavaScript("window.compassFailed()", arguments: [:],
                                             in: nil, in: .page, completionHandler: nil)
                }
                return
            }
            view.callAsyncJavaScript("window.receiveCompass(snapshot)", arguments: ["snapshot": object],
                                     in: nil, in: .page, completionHandler: nil)
        }
    }
}
