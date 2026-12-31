import SwiftUI
import EventKit
import LocalAuthentication
import QuickLook
import PDFKit
import UniformTypeIdentifiers
import ImageIO
import AVFoundation

private enum JournalMedia {
    static var folder: URL { AttachmentStore.folder }

    static func store(_ data: Data, ext: String) throws -> String {
        guard ["jpeg","png","heic","gif","m4a","wav","mp3"].contains(ext),
              !data.isEmpty, data.count <= 12 * 1024 * 1024 else { throw JournalError.storage }
        let name = UUID().uuidString + "." + ext
        if ["jpeg","png","heic","gif"].contains(ext) { NearbyPhoto.shared.offer(data,name:name) }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try data.write(to: folder.appendingPathComponent(name), options: [.atomic, .completeFileProtection])
        return name
    }

    static func file(_ name: String) -> URL? {
        let parts = name.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 2, UUID(uuidString: String(parts[0])) != nil,
              ["jpeg","png","heic","gif","mov","mp4","m4a","wav","mp3"].contains(parts[1]) else { return nil }
        let url = folder.appendingPathComponent(name)
        guard url.resolvingSymlinksInPath().deletingLastPathComponent().path == folder.resolvingSymlinksInPath().path,
              (try? url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true else { return nil }
        return url
    }

    static func preview(_ url: URL, compact: Bool = false) async throws -> String {
        let image: CGImage
        if ["mov","mp4"].contains(url.pathExtension) {
            let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
            generator.appliesPreferredTrackTransform = true
            generator.maximumSize = CGSize(width: 720, height: 720)
            image = try await generator.image(at: .zero).image
        } else {
            guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
                  let thumb = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                    (compact ? kCGImageSourceCreateThumbnailFromImageIfAbsent : kCGImageSourceCreateThumbnailFromImageAlways): true,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceThumbnailMaxPixelSize: compact ? 240 : 720
                  ] as CFDictionary) else { throw JournalError.storage }
            image = thumb
        }
        return try encode(image, compact: compact)
    }

    #if os(macOS)
    // Initialize ImageIO once, without opening a user file before confirmation.
    static let warmEncoder = Task.detached(priority: .userInitiated) {
        if let pixel = CGContext(data:nil, width:1, height:1, bitsPerComponent:8,
            bytesPerRow:4, space:CGColorSpaceCreateDeviceRGB(),
            bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)?.makeImage() {
            _ = try? encode(pixel, compact:true)
        }
    }
    #endif

    private static func encode(_ image: CGImage, compact: Bool) throws -> String {
        let bytes = NSMutableData()
        guard let output = CGImageDestinationCreateWithData(bytes, "public.jpeg" as CFString, 1, nil) else { throw JournalError.storage }
        CGImageDestinationAddImage(output, image, compact ? [kCGImageDestinationLossyCompressionQuality:0.56] as CFDictionary : nil)
        guard CGImageDestinationFinalize(output) else { throw JournalError.storage }
        return bytes.base64EncodedString()
    }
}

import WebKit
import MapKit
import CoreLocation

@MainActor
private final class PlaceOrigin: NSObject, @preconcurrency CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var pending: ((CLLocationCoordinate2D?) -> Void)?
    private var timeout: Task<Void, Never>?

    override init() {
        super.init()
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
        manager.delegate = self
    }

    func resolve(_ completion: @escaping (CLLocationCoordinate2D?) -> Void) {
        finish(nil)
        pending = completion
        if manager.authorizationStatus == .notDetermined {
            manager.requestWhenInUseAuthorization()
            expire(after: 20)
        } else {
            locate()
        }
    }

    private func expire(after seconds: UInt64) {
        timeout?.cancel()
        timeout = Task { @MainActor [weak self] in
            do { try await Task.sleep(nanoseconds: seconds * 1_000_000_000) }
            catch { return }
            self?.finish(nil)
        }
    }

    private func recent(_ fix: CLLocation?) -> CLLocationCoordinate2D? {
        guard let fix, (0...10000).contains(fix.horizontalAccuracy),
              abs(fix.timestamp.timeIntervalSinceNow) < 300,
              CLLocationCoordinate2DIsValid(fix.coordinate) else { return nil }
        return fix.coordinate
    }

    private func locate() {
        guard pending != nil else { return }
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            if let point = recent(manager.location) { finish(point); return }
            expire(after: 3)
            manager.requestLocation()
        case .notDetermined: break
        default: finish(nil)
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { locate() }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        finish(recent(locations.last))
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { finish(nil) }

    func finish(_ point: CLLocationCoordinate2D?) {
        timeout?.cancel()
        timeout = nil
        manager.stopUpdatingLocation()
        let callback = pending
        pending = nil
        callback?(point)
    }
}


#if os(macOS)
private typealias MapContainer = NSView

private final class JournalWebView: WKWebView {
    // WebKit opens its menu from an internal view. Observe only the next
    // tracking notification after a Timeline context-click in this window.
    var timelineContext = false {
        didSet {
            NotificationCenter.default.removeObserver(self, name: NSMenu.didBeginTrackingNotification, object: nil)
            if timelineContext {
                NotificationCenter.default.addObserver(self, selector: #selector(appendFormatting(_:)),
                    name: NSMenu.didBeginTrackingNotification, object: nil)
            }
        }
    }

    @objc private func appendFormatting(_ notification: Notification) {
        timelineContext = false
        guard let menu = notification.object as? NSMenu, window?.isKeyWindow == true else { return }
        menu.insertItem(.separator(), at: 0)
        for (index, title) in ["Heading", "Bulleted List", "Numbered List", "Paragraph Break"].enumerated() {
            let item = menu.insertItem(withTitle: title, action: #selector(formatTimeline(_:)), keyEquivalent: "", at: index)
            item.tag = index
            item.target = self
        }
    }

    @objc private func formatTimeline(_ item: NSMenuItem) {
        evaluateJavaScript("window.lifeTimelineFormat?.(\(item.tag))", completionHandler: nil)
    }
}
#else
private typealias MapContainer = UIView

private final class JournalWebView: WKWebView {
    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        guard builder.system == .context else { return }
        // Resolve the focused editor when UIKit requests the menu, even on
        // the first selection after focus changes. Never cache a prior entry.
        let format = UIDeferredMenuElement.uncached { [weak self] complete in
            guard let self else { complete([]); return }
            self.evaluateJavaScript("window.lifeTimelineCanFormat?.()") { [weak self] result, _ in
                guard let self, result as? Bool == true else { complete([]); return }
                let titles = ["Heading", "Bulleted List", "Numbered List", "Paragraph Break"]
                let actions = titles.enumerated().map { index, title in
                    UIAction(title: title) { [weak self] _ in
                        self?.evaluateJavaScript("window.lifeTimelineFormat?.(\(index))", completionHandler: nil)
                    }
                }
                complete(actions)
            }
        }
        let group = UIMenu(options: .displayInline, children: [format])
        if builder.menu(for: .standardEdit) != nil {
            builder.insertSibling(group, afterMenu: .standardEdit)
        } else {
            builder.insertChild(group, atEndOfMenu: .root)
        }
    }
}
#endif

@MainActor
private final class MemoryMap: NSObject, MKMapViewDelegate {
    let clip = MapContainer(frame: .zero)
    let map = MKMapView(frame: .zero)
    private var locations: NSArray = []
    private var pins: [MKPointAnnotation] = []

    override init() {
        super.init()
        #if os(macOS)
        clip.wantsLayer = true
        clip.layer?.masksToBounds = true
        map.showsZoomControls = true
        #else
        clip.clipsToBounds = true
        #endif
        clip.addSubview(map)
        map.delegate = self
    }

    func update(_ input: [String:Any], in web: WKWebView) {
        guard let values = input["frame"] as? [Double], values.count == 6,
              values.allSatisfy({ $0.isFinite && abs($0) < 100000 }),
              let rows = input["pins"] as? [[String:Any]] else { clip.isHidden = true; return }
        let rect = CGRect(x: values[0], y: values[1], width: values[2], height: values[3])
        let visible = rect.intersection(CGRect(x: 0, y: values[4], width: web.bounds.width,
                                              height: max(0,values[5]-values[4]))).intersection(web.bounds)
        let viewport = visible.isEmpty ? rect : visible
        if clip.superview == nil { web.addSubview(clip) }
        var outer = viewport
        var inner = rect.offsetBy(dx: -viewport.minX, dy: -viewport.minY)
        #if os(macOS)
        if !web.isFlipped { outer.origin.y = web.bounds.height - viewport.maxY }
        inner.origin.y = viewport.maxY - rect.maxY
        #endif
        let needsFit = clip.isHidden || map.bounds.size != inner.size || input["recenter"] as? Bool == true
        clip.frame = outer
        map.frame = inner
        clip.isHidden = visible.isEmpty
        // Wait for a visible, sized viewport before fitting. Keep manual pans during scrolling.
        guard !visible.isEmpty, inner.width > 0, inner.height > 0 else { return }
        if !locations.isEqual(to: rows) {
            replacePins(rows)
        } else if !needsFit { return }
        #if os(macOS)
        map.layoutSubtreeIfNeeded()
        #else
        map.layoutIfNeeded()
        #endif
        if let first = pins.first, pins.count == 1 {
            map.setRegion(MKCoordinateRegion(center: first.coordinate, latitudinalMeters: 500, longitudinalMeters: 500), animated: false)
        } else if !pins.isEmpty { map.showAnnotations(pins, animated: false) }
    }

    private func replacePins(_ rows: [[String:Any]]) {
        locations = rows as NSArray
        map.removeAnnotations(pins)
        pins = rows.compactMap { row in
            guard let lat = row["latitude"] as? Double, let lon = row["longitude"] as? Double else { return nil }
            let point = MKPointAnnotation()
            point.coordinate = CLLocationCoordinate2D(latitude: lat, longitude: lon)
            guard CLLocationCoordinate2DIsValid(point.coordinate) else { return nil }
            point.title = row["name"] as? String
            return point
        }
        map.addAnnotations(pins)
    }

    func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
        let marker = MKMarkerAnnotationView(annotation: annotation, reuseIdentifier: nil)
        marker.displayPriority = .required
        marker.markerTintColor = .systemRed
        marker.canShowCallout = true
        return marker
    }

    func open() {
        guard let pin = (map.selectedAnnotations.first as? MKPointAnnotation) ?? pins.first else { return }
        let item = MKMapItem(placemark: MKPlacemark(coordinate: pin.coordinate))
        item.name = pin.title
        item.openInMaps()
    }
}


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
        // The Dock can retain the previous release's artwork after an in-place update.
        if let name = Bundle.main.object(forInfoDictionaryKey: "CFBundleIconFile") as? String,
           let url = Bundle.main.url(forResource: name, withExtension: "icns"),
           let icon = NSImage(contentsOf: url) {
            NSApplication.shared.applicationIconImage = icon
        }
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
        Window("Life Compass", id: "journal") {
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
            .allowsHitTesting(phase == .active)
            .accessibilityHidden(phase != .active)
            if host.loadFailed {
                ContentUnavailableView {
                    Label("Couldn’t open Life Compass", systemImage: "book.closed")
                } description: {
                    Text("The journal screen didn’t load. Your saved entries are unchanged.")
                } actions: {
                    Button("Try Again") { host.load() }
                }
            }
            if phase != .active && !(phase == .inactive && host.timelineVisible) {
                Rectangle().fill(.background).ignoresSafeArea()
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
        .quickLookPreview($host.mediaURL)
        .fileImporter(isPresented:$host.importingHealth,allowedContentTypes:[.pdf,.image]) { host.importHealth($0) }
        .sheet(item:$host.healthPreview) { item in
            VStack {
                Button("Close") { host.healthPreview = nil }
                BookCanvas(document:item.document)
            }.padding().frame(minWidth:280,minHeight:320)
        }
        .alert("Private health records",isPresented:Binding(get:{host.healthMessage != nil},set:{if !$0 {host.healthMessage = nil}})){
            Button("OK"){ host.healthMessage = nil }
        } message: { Text(host.healthMessage ?? "") }
        .sheet(item: $host.archiveCopy) { copy in ArchiveProof(copy:copy) }
        .sheet(item: $host.printCopy) { copy in BookProof(copy: copy) }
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
            Text("Connect Life Compass").font(.title2.bold())
            Text("Paste the private device key from your Life Compass setup. It will be stored in this device’s Keychain.")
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
private final class JournalHost: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    static let shared = JournalHost()
    private lazy var reminders = CompassReminders()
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
        if active {
            command("push")
            return false
        }
        if let job { await job.value }
        try Task.checkCancellation()
        let changed = try await bridge.refresh(trigger: background ? "silentPushBackground" : "silentPush")
        if active { command("active") }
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
        guard UIApplication.shared.isProtectedDataAvailable, !active else { return }
        _ = try? await bridge.refresh(trigger: "scheduled")
    }
    #endif

    func refresh(_ trigger: String) {
        retryPushRegistration()
        if active {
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
            guard let self, !active else { return }
            _ = try? await bridge.refresh(trigger: trigger)
            if active { command("active") }
        }
    }

    private let vault = LocalHealthVault()
    private var healthOpen = false
    private var healthParent: String?
    @Published var importingHealth = false
    @Published var healthPreview: HealthPreview?
    @Published var healthMessage: String?
    private let healthLockKey = "LifeCompassPrivateHealthLock"
    func importHealth(_ result:Result<URL,Error>) {
        defer { healthParent = nil }
        guard let parent = healthParent, case .success(let url) = result else { return }
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        do {
            let size = try url.resourceValues(forKeys:[.fileSizeKey]).fileSize
            guard let size, size <= 12000000 else { throw JournalError.invalid }
            let bytes = try Data(contentsOf:url)
            guard bytes.count <= 12000000, HealthPreview(bytes) != nil else { throw JournalError.invalid }
            var all = try vault.records()
            guard var entry = all[parent] as? [String:Any] else { throw JournalError.invalid }
            let id = UUID().uuidString
            entry["files"] = (entry["files"] as? [String] ?? []) + [id]
            all[parent] = entry
            try vault.write(bytes,name:id)
            do { try vault.save(all) }
            catch { try? FileManager.default.removeItem(at:vault.root.appendingPathComponent(id)); throw error }
            healthOpen = false
            command("healthLock")
            healthMessage = "Attachment saved on this device. Reveal your records again to see it."
        } catch { healthMessage = "Could not attach this file. Choose a readable photo or unlocked PDF up to 12 MB." }
    }
    @Published var timelineVisible = false
    private var active = false
    func sceneChanged(_ phase: ScenePhase) {
        if active && phase != .active { healthOpen = false; healthPreview = nil; command("healthLock"); command("financeLock") }
        active = phase == .active
        if active { webView?.evaluateJavaScript("window.refreshCompassReminders?.(); void 0", completionHandler: nil) }
        NearbyPhoto.shared.visible(timelineVisible && phase != .background)
        if active { retryPushRegistration() }
        #if os(iOS)
        // The SwiftUI privacy cover already shields inactive scenes. Do not
        // detach the WebKit surface for transient picker or Mirroring changes.
        webView?.isHidden = phase == .background
        if active {
            webView?.isUserInteractionEnabled = true
            webView?.setNeedsLayout()
            webView?.setNeedsDisplay()
        }
        #else
        // Hiding an NSView can resign WebKit's text input client while
        // Character Viewer is delivering the selected emoji. Keep the view
        // attached beneath the privacy cover during transient inactivity.
        webView?.isHidden = phase == .background
        webView?.alphaValue = active || (phase == .inactive && timelineVisible) ? 1 : 0
        #endif
        if active { command("active") }
        #if os(iOS)
        if phase == .background {
            schedule()
            refresh("background")
        }
        #endif
    }

    @Published var loadFailed = false
    @Published var mediaURL: URL?
    @Published var archiveCopy: ArchiveCopy?
    @Published var printCopy: BookCopy?
    private var makingCopy = false
    @Published var pairing = false
    private var pairingReply: ((Any?, String?) -> Void)?
    private lazy var placeOrigin = PlaceOrigin()
    private var placeGeneration = 0
    private var placeSearch: MKLocalSearch?
    private var memoryMap: MemoryMap?
    private weak var webView: WKWebView?
    private let entry = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")
    let bridge = JournalBridge()

    #if os(macOS)
    private weak var attachmentPanel: NSOpenPanel?

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard frame.isMainFrame, trusted(frame.request.url), active || timelineVisible,
              let window = webView.window, window.attachedSheet == nil else {
            completionHandler(nil)
            return
        }
        let panel = NSOpenPanel()
        panel.title = "Choose a profile photo"
        panel.allowedContentTypes = [.jpeg, .png, .webP]
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    // Keep the selection in AppKit. Return only the stored name and selection time.
    private func pickAttachment(audio: Bool, reply: @escaping (Any?, String?) -> Void) {
        guard active || timelineVisible, attachmentPanel?.isVisible != true, let window = webView?.window, window.attachedSheet == nil else {
            reply(nil, "Picker unavailable")
            return
        }
        let extensions = audio ? ["m4a", "wav", "mp3"] : ["jpeg", "jpg", "png", "heic", "gif"]
        let panel = NSOpenPanel()
        panel.title = audio ? "Choose audio" : "Choose photos"
        panel.allowedContentTypes = extensions.compactMap { UTType(filenameExtension: $0) }
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = !audio
        if !audio { _ = JournalMedia.warmEncoder }
        attachmentPanel = panel
        panel.animationBehavior = .none
        // Keep the asynchronous picker attached when switching to Mirroring.
        // A standalone panel can end up behind the editor with its reply pending.
        NSApp.activate(ignoringOtherApps:true)
        panel.beginSheetModal(for: window) { [weak self] result in
            panel.orderOut(nil)
            if self?.attachmentPanel === panel { self?.attachmentPanel = nil }
            guard result == .OK else { reply(["cancelled":true], nil); return }
            let selected = String(Int(Date().timeIntervalSince1970 * 1000))
            let urls = panel.urls
            let loading = Task.detached(priority:.userInitiated) {
                urls.map { url -> [String:String] in
                    let ext = url.pathExtension.lowercased()
                    guard extensions.contains(ext) else { return ["error":"format"] }
                    do {
                        let access = url.startAccessingSecurityScopedResource()
                        defer { if access { url.stopAccessingSecurityScopedResource() } }
                        let info = try url.resourceValues(forKeys:[.isRegularFileKey, .fileSizeKey])
                        guard info.isRegularFile == true, let size = info.fileSize,
                              (1...JournalTransport.maxBytes).contains(size) else { return ["error":"size"] }
                        let data = try Data(contentsOf:url)
                        guard data.count == size else { throw JournalError.storage }
                        let name = try JournalMedia.store(data, ext:ext == "jpg" ? "jpeg" : ext)
                        // Let the editor persist the change while preparePhoto requests
                        // the compact preview. The original is already on disk.
                        return ["selected":selected,"name":name]
                    } catch { return ["error":"read"] }
                }
            }
            Task(priority:.userInitiated) {
                reply(["items":await loading.value], nil)
            }
        }
    }
    #endif

    func makeView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        #if os(macOS)
        config.userContentController.addUserScript(WKUserScript(
            source: "window.lifeMacPicker = true; window.lifeDoubleClickMs = \(NSEvent.doubleClickInterval * 1000)", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        for key in ["dailyLayout", "homeLayout"] {
            let layout = UserDefaults.standard.stringArray(forKey: key) ?? []
            if let bytes = try? JSONEncoder().encode(layout), let json = String(data: bytes, encoding: .utf8) {
                config.userContentController.addUserScript(WKUserScript(
                    source: "window." + key + " = " + json, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            }
        }
        config.userContentController.addUserScript(WKUserScript(
            source: "window.lifeFastCache = true", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "journal")
        let view = JournalWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsLinkPreview = false
#if os(iOS)
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.keyboardDismissMode = .interactive
        view.scrollView.alwaysBounceVertical = false
        view.isOpaque = false
        view.backgroundColor = .clear
#endif
        view.isHidden = !active
        webView = view
        load()
        return view
    }

    func load() {
        #if os(macOS)
        attachmentPanel?.cancel(nil)
        #endif
        memoryMap?.clip.removeFromSuperview()
        memoryMap = nil
        guard let entry else { loadFailed = true; return }
        if loadFailed { loadFailed = false }
        webView?.loadFileURL(entry, allowingReadAccessTo: entry.deletingLastPathComponent())
    }

    func command(_ name: String) {
        guard active, !pairing, let webView, trusted(webView.url) else { return }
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
        if op == "reminders" {
            guard active else { replyHandler(nil, "Open Life Compass to use Reminders."); return }
            Task { await reminders.handle(input, replyHandler) }
            return
        }
        #if os(macOS)
        if op == "timelineContext" {
            (webView as? JournalWebView)?.timelineContext = input["editable"] as? Bool == true
            replyHandler(true, nil)
            return
        }
        #endif
        if op == "timelineVisible" {
            timelineVisible = input["visible"] as? Bool == true
            NearbyPhoto.shared.visible(timelineVisible)
            #if os(macOS)
            if !active && !timelineVisible { webView?.alphaValue = 0 }
            #endif
            replyHandler(true,nil)
            return
        }
        if op == "dailyLayout" || op == "homeLayout" {
            guard let layout = input["layout"] as? [String], layout.count <= 20,
                  layout.allSatisfy({ $0.count <= 32 }) else { replyHandler(nil, "invalid layout"); return }
            UserDefaults.standard.set(layout, forKey: op)
            replyHandler(true, nil)
            return
        }
        if op == "openItinerary" {
            guard active, let value = input["url"] as? String,
                  let url = URL(string: value), url.scheme?.lowercased() == "https",
                  url.host != nil, url.user == nil, url.password == nil else {
                replyHandler(nil, "invalid itinerary")
                return
            }
            #if os(macOS)
            replyHandler(NSWorkspace.shared.open(url), nil)
            #else
            UIApplication.shared.open(url)
            replyHandler(true, nil)
            #endif
            return
        }
        if op == "searchPlace" {
            guard active, let query = input["query"] as? String, (2...200).contains(query.count)
            else { replyHandler(nil, "invalid search"); return }
            placeGeneration += 1
            let generation = placeGeneration
            placeSearch?.cancel()
            placeSearch = nil
            let run: (CLLocationCoordinate2D?) -> Void = { [self] point in
                guard generation == placeGeneration else { replyHandler(nil, "superseded"); return }
                let request = MKLocalSearch.Request()
                request.naturalLanguageQuery = query
                request.resultTypes = [.address, .pointOfInterest]
                // MapKit treats the region as a hint, so distant matches remain eligible.
                if let point {
                    request.region = MKCoordinateRegion(center: point, latitudinalMeters: 80000, longitudinalMeters: 80000)
                }
                let search = MKLocalSearch(request: request)
                placeSearch = search
                Task { @MainActor in
                    defer { if placeSearch === search { placeSearch = nil } }
                    do {
                        let response = try await search.start()
                        guard active, placeSearch === search else { replyHandler(nil, "inactive"); return }
                        let rows = response.mapItems.prefix(6).map { item -> [String:Any] in
                            let point = item.placemark.coordinate
                            let address = item.placemark.title ?? ""
                            let title = item.name ?? ""
                            let label = address.hasPrefix(title) ? address : [title,address].filter { !$0.isEmpty }.joined(separator: ", ")
                            return ["placeName":label, "latitude":point.latitude, "longitude":point.longitude]
                        }
                        replyHandler(rows, nil)
                    } catch let error as MKError where error.code == .placemarkNotFound {
                        replyHandler([], nil)
                    } catch { replyHandler(nil, "search unavailable") }
                }
            }
            if input["worldwide"] as? Bool == true {
                placeOrigin.finish(nil)
                run(nil)
            } else {
                placeOrigin.resolve(run)
            }
            return
        }
        if op == "memoryMap", let webView {
            if input["clear"] as? Bool == true {
                memoryMap?.clip.removeFromSuperview()
                memoryMap = nil
            } else if input["open"] as? Bool == true {
                if active { memoryMap?.open() }
            } else {
                if memoryMap == nil { memoryMap = MemoryMap() }
                memoryMap?.update(input, in: webView)
            }
            replyHandler(true, nil)
            return
        }
        if op == "bookPDF" || op == "bookArchive" {
            guard active, !makingCopy, printCopy == nil, archiveCopy == nil,
                  let payload = input["payload"] as? [String: Any],
                  let bytes = try? JSONSerialization.data(withJSONObject: payload),
                  let book = try? JSONDecoder().decode(BookPDF.self, from: bytes),
                  let font = Bundle.main.url(forResource:"SourceHanSerifCN-Bold", withExtension:"otf", subdirectory:"Web/fonts")
            else { replyHandler(nil,"unavailable"); return }
            makingCopy = true
            Task {
                defer { makingCopy = false }
                do {
                    if op == "bookArchive" {
                        do {
                            let zip = try await Task.detached(priority:.userInitiated) {
                                try book.archive(resolve:JournalMedia.file)
                            }.value
                            guard active else { replyHandler(nil,"inactive"); return }
                            archiveCopy = ArchiveCopy(bytes:zip, book:book)
                            replyHandler(true,nil)
                        } catch {
                            replyHandler(["problem":"Check that all originals are available and select less than 100 MB per archive."],nil)
                        }
                        return
                    }
                    let pdf = try await Task.detached(priority:.userInitiated) {
                        try book.render(fontURL:font,resolve:JournalMedia.file)
                    }.value
                    guard active, let document = PDFDocument(data:pdf), document.pageCount > 0 else {
                        replyHandler(nil,"inactive"); return
                    }
                    printCopy = BookCopy(bytes:pdf, document:document, format:book.format)
                    replyHandler(["ok":true],nil)
                } catch BookPDF.Failure.unavailablePhoto {
                    replyHandler(["problem":"A photo is missing on this device. Review the selection and try again."],nil)
                } catch BookPDF.Failure.oversizedTitle {
                    replyHandler(["problem":"Shorten the title or subtitle to fit this cover."],nil)
                } catch { replyHandler(nil,"pdf") }
            }
            return
        }
        #if os(macOS)
        if op == "pickAttachment" {
            guard let audio = input["audio"] as? Bool else { replyHandler(nil,"invalid"); return }
            DispatchQueue.main.async { [weak self] in
                guard let self else { replyHandler(nil,"Picker unavailable"); return }
                self.pickAttachment(audio:audio,reply:replyHandler)
            }
            return
        }
        #endif
        if op == "journalAttachment" {
            guard let encoded = input["data"] as? String, encoded.utf8.count <= 16 * 1024 * 1024,
                  let ext = input["ext"] as? String else { replyHandler(nil, "invalid file"); return }
            Task {
                do {
                    let name = try await Task.detached {
                        guard let bytes = Data(base64Encoded: encoded) else { throw JournalError.storage }
                        return try JournalMedia.store(bytes, ext: ext)
                    }.value
                    replyHandler(name, nil)
                } catch { replyHandler(nil, "Cannot store file") }
            }
            return
        }
        if op == "mediaPreview" || op == "mediaOpen" {
            guard let name = input["name"] as? String else { replyHandler(nil,"missing"); return }
            Task {
                if JournalMedia.file(name) == nil { try? await bridge.fetchFile(name) }
                guard let url = JournalMedia.file(name) else { replyHandler(nil,"missing"); return }
                if op == "mediaOpen" {
                    if active { mediaURL = url }
                    replyHandler(true,nil)
                } else {
                    do { replyHandler(try await JournalMedia.preview(url, compact: input["compact"] as? Bool == true), nil) }
                    catch { replyHandler(nil, "preview") }
                }
            }
            return
        }
        if op == "localHealth" {
            guard active, let mode = input["mode"] as? String else { replyHandler(nil,"inactive"); return }
            let locked = UserDefaults.standard.bool(forKey:healthLockKey)
            if mode == "close" { healthOpen = false; replyHandler(true,nil); return }
            if mode == "status" { replyHandler(["locked":locked],nil); return }
            if mode == "open" || mode == "toggle" {
                Task { @MainActor in
                    do {
                        if locked || mode == "toggle" {
                            let ok = try await LAContext().evaluatePolicy(.deviceOwnerAuthentication,
                                localizedReason:"Verify access to private Life Compass health records.")
                            guard ok else { throw JournalError.unauthorized }
                            for _ in 0..<20 where !active { try await Task.sleep(nanoseconds:50_000_000) }
                        }
                        guard active else { throw JournalError.unauthorized }
                        if mode == "toggle" {
                            UserDefaults.standard.set(!locked,forKey:healthLockKey)
                            healthOpen = false
                            replyHandler(["locked":!locked],nil)
                        } else {
                            let all = try vault.records()
                            healthOpen = true
                            replyHandler(["records":all],nil)
                        }
                    } catch { replyHandler(nil,"unavailable") }
                }
                return
            }
            guard healthOpen, let id = input["id"] as? String else { replyHandler(nil,"locked"); return }
            do {
                var all = try vault.records()
                if mode == "remove", UUID(uuidString:id) != nil, let record = all[id] as? [String:Any] {
                    all[id] = nil
                    try vault.save(all)
                    for name in (record["files"] as? [String] ?? []) where UUID(uuidString:name) != nil {
                        try? FileManager.default.removeItem(at:vault.root.appendingPathComponent(name))
                    }
                } else if mode == "attach", all[id] != nil, !importingHealth {
                    healthParent = id
                    importingHealth = true
                } else if mode == "preview", let bytes = try vault.read(id), let preview = HealthPreview(bytes) {
                    healthPreview = preview
                } else if ["draft","save","discard"].contains(mode), ["vision","metrics","history","fitness","nutrition","habits","care","experience","longevity"].contains(id) {
                    let draft = "draft:"+id
                    if mode == "discard" { all[draft] = nil }
                    else {
                        guard var entry = input["value"] as? [String:String], entry["kind"] == id else { throw JournalError.invalid }
                        if mode == "draft" { all[draft] = entry }
                        else {
                            let key = UUID().uuidString
                            entry["id"] = key
                            entry["created"] = ISO8601DateFormatter().string(from:Date())
                            all[key] = entry
                            all[draft] = nil
                        }
                    }
                    try vault.save(all)
                } else { throw JournalError.invalid }
                replyHandler(["ok":true],nil)
            } catch { replyHandler(nil,"storage") }
            return
        }
        if op == "financeAccess" {
            guard active, let mode = input["mode"] as? String,
                  ["open","status","enable","disable"].contains(mode) else {
                replyHandler(nil,"inactive")
                return
            }
            let key = "LifeCompassFinancialScreenLock"
            let locked = UserDefaults.standard.bool(forKey: key)
            if mode == "status" || (mode == "open" && !locked) {
                replyHandler(["ok":true,"locked":locked],nil)
                return
            }
            Task { @MainActor in
                let context = LAContext()
                let ok = (try? await context.evaluatePolicy(.deviceOwnerAuthentication,
                    localizedReason:"Verify access to Life Compass financial planning.")) == true
                if ok && mode != "open" { UserDefaults.standard.set(mode == "enable", forKey:key) }
                replyHandler(["ok":ok,"locked":UserDefaults.standard.bool(forKey:key)],nil)
            }
            return
        }
        if ["joyActivities","businessTotals","timeTotals","healthActivities","shoppingPreferences"].contains(op) && !active { replyHandler(nil,"inactive"); return }
        if op == "pair" {
            guard !pairing else { replyHandler(nil, "busy"); return }
            pairingReply = replyHandler
            pairing = true
            return
        }
        Task {
            do {
                let result = try await bridge.handle(op, input: input)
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

private struct HealthPreview: Identifiable {
    let id = UUID()
    let document: PDFDocument
    init?(_ bytes:Data) {
        if let pdf = PDFDocument(data:bytes), !pdf.isLocked, pdf.pageCount > 0 {
            document = pdf
            return
        }
        guard let source = CGImageSourceCreateWithData(bytes as CFData,nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source,0,[
                  kCGImageSourceCreateThumbnailFromImageAlways:true,
                  kCGImageSourceCreateThumbnailWithTransform:true,
                  kCGImageSourceThumbnailMaxPixelSize:3000] as CFDictionary) else { return nil }
        #if os(macOS)
        let photo = NSImage(cgImage:image,size:.zero)
        #else
        let photo = UIImage(cgImage:image)
        #endif
        guard let page = PDFPage(image:photo) else { return nil }
        document = PDFDocument()
        document.insert(page,at:0)
    }
}
private struct BookCopy: Identifiable {
    let id = UUID()
    let bytes: Data
    let document: PDFDocument
    let format: String
}

private struct BookFile: FileDocument {
    static let readableContentTypes: [UTType] = [.pdf]
    let data: Data
    init(_ data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws {
        guard let bytes = configuration.file.regularFileContents else { throw CocoaError(.fileReadCorruptFile) }
        data = bytes
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents:data)
    }
}

private struct BookProof: View {
    let copy: BookCopy
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var saving = false
    @State private var problem = false
    var body: some View {
        VStack(spacing:10) {
            HStack {
                Button("Close") { dismiss() }
                Spacer()
                Text("PDF Preview").font(.headline)
                Spacer()
                Button("Save PDF") { saving = true }
            }.padding(.horizontal)
            HStack {
                Text("\(copy.format) · \(copy.document.pageCount) pages").font(.subheadline)
                Spacer()
                Button("Print…") { printBook() }
            }.padding(.horizontal)
            BookCanvas(document:copy.document)
        }
        .padding(.vertical)
        #if os(macOS)
        .frame(minWidth:540,minHeight:560)
        #endif
        .overlay { if phase != .active { Rectangle().fill(.background).ignoresSafeArea() } }
        .fileExporter(isPresented:$saving, document:BookFile(copy.bytes), contentType:.pdf, defaultFilename:"Life Compass Book") { result in
            if case .failure = result { problem = true }
        }
        .alert("Unable to save or print this PDF", isPresented:$problem) { Button("OK") {} }
    }
    private func printBook() {
        #if os(iOS)
        let controller = UIPrintInteractionController.shared
        controller.printingItem = copy.bytes
        controller.present(animated:true) { _,_,error in if error != nil { problem = true } }
        #else
        guard let operation = copy.document.printOperation(for:.shared,scalingMode:.pageScaleDownToFit,autoRotate:true)
        else { problem = true; return }
        operation.showsPrintPanel = true
        operation.run()
        #endif
    }
}

#if os(iOS)
private struct BookCanvas: UIViewRepresentable {
    let document: PDFDocument
    func makeUIView(context:Context) -> PDFView { makeBookCanvas(document) }
    func updateUIView(_ view:PDFView,context:Context) {}
}
#else
private struct BookCanvas: NSViewRepresentable {
    let document: PDFDocument
    func makeNSView(context:Context) -> PDFView { makeBookCanvas(document) }
    func updateNSView(_ view:PDFView,context:Context) {}
}
#endif
@MainActor private func makeBookCanvas(_ document: PDFDocument) -> PDFView {
    let view = PDFView()
    view.document = document
    view.displayMode = .singlePageContinuous
    view.autoScales = true
    return view
}

private struct ArchiveCopy: Identifiable {
    let id = UUID()
    let bytes: Data
    let book: BookPDF
}
private struct ArchiveFile: FileDocument {
    static let readableContentTypes: [UTType] = [.zip]
    let bytes: Data
    init(_ bytes:Data) { self.bytes = bytes }
    init(configuration:ReadConfiguration) throws { throw CocoaError(.fileReadUnsupportedScheme) }
    func fileWrapper(configuration:WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents:bytes) }
}
private struct ArchiveProof: View {
    let copy: ArchiveCopy
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var saving = false
    @State private var failed = false
    @State private var search = ""
    var body: some View {
        VStack(spacing:14) {
            HStack {
                Button("Close") { dismiss() }
                Spacer()
                Text("Digital Archive").font(.headline)
                Spacer()
                Button("Save ZIP") { saving = true }
            }
            ScrollView {
                VStack(alignment:.leading,spacing:14) {
                    Text(copy.book.title).font(.title.bold())
                    Text(copy.book.subtitle)
                    Text("Long-term Preservation").font(.title2.bold())
                    Text("Extract the ZIP and open index.html offline. Use the contents links and Find to navigate. book.txt and book.json preserve the text independently.")
                    Text("Keep two secure copies. Follow README.txt to verify SHA-256 checksums yearly. Original media may include private metadata.")
                    Text("Unencrypted ZIP · \(copy.bytes.count) bytes").font(.caption)
                    TextField("Search selected pages",text:$search).textFieldStyle(.roundedBorder)
                    ForEach(copy.book.parts.indices,id:\.self) { i in
                        let page = copy.book.parts[i]
                        if search.isEmpty || (page.title+" "+page.body).localizedCaseInsensitiveContains(search) {
                            Divider()
                            Text(page.title).font(.headline)
                            Text(page.body)
                            if page.photo != nil { Text("Original included").font(.caption) }
                        }
                    }
                }.frame(maxWidth:.infinity,alignment:.leading)
            }
        }.padding()
        #if os(macOS)
        .frame(minWidth:520,minHeight:530)
        #endif
        .overlay { if phase != .active { Rectangle().fill(.background).ignoresSafeArea() } }
        .fileExporter(isPresented:$saving,document:ArchiveFile(copy.bytes),contentType:.zip,defaultFilename:"Life Compass Archive") {
            if case .failure = $0 { failed = true }
        }
        .alert("Unable to save this archive",isPresented:$failed) { Button("OK") {} }
    }
}

@MainActor
private final class CompassReminders {
    private let store = EKEventStore()
    private let prefix = "lifecompass://source/"
    private func dateString(_ reminder: EKReminder) -> String {
        guard let c = reminder.dueDateComponents, let y = c.year, let m = c.month, let d = c.day else { return "" }
        return String(format: "%04d-%02d-%02d", y, m, d)
    }

    func handle(_ input: [String: Any], _ reply: @escaping (Any?, String?) -> Void) async {
        let action = input["action"] as? String
        do {
            if action == "connect", EKEventStore.authorizationStatus(for: .reminder) == .notDetermined {
                _ = try await store.requestFullAccessToReminders()
            }
            let status = EKEventStore.authorizationStatus(for: .reminder)
            guard status == .fullAccess else {
                reply(["access": status == .notDetermined ? "ask" : "denied"], nil)
                return
            }
            if action == "list" || action == "connect" {
                let predicate = store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: nil)
                let items: [EKReminder]? = await withCheckedContinuation { continuation in
                    store.fetchReminders(matching: predicate) { continuation.resume(returning: $0) }
                }
                guard let items else { reply(nil, "Couldn’t load Reminders. Try again."); return }
                let rows: [[String: Any]] = items.map { item in
                    let url = item.url?.absoluteString ?? ""
                    return ["id": item.calendarItemIdentifier, "title": item.title ?? "",
                            "list": item.calendar.title, "due": dateString(item),
                            "editable": item.calendar.allowsContentModifications,
                            "source": url.hasPrefix(prefix) ? String(url.dropFirst(prefix.count)) : "",
                            "hasURL": !url.isEmpty && !url.hasPrefix(prefix),
                            "recurring": item.hasRecurrenceRules,
                            "version": Int64((item.lastModifiedDate?.timeIntervalSince1970 ?? 0) * 1000)]
                }
                reply(["access":"ok", "rows":rows], nil)
                return
            }
            guard action == "save" || action == "complete", let id = input["id"] as? String else {
                reply(nil, "Invalid reminder request."); return
            }
            let item: EKReminder
            if id.isEmpty && action == "save" {
                guard let list = store.defaultCalendarForNewReminders(), list.allowsContentModifications else {
                    reply(nil, "Choose a writable default list in Apple Reminders."); return
                }
                item = EKReminder(eventStore: store)
                item.calendar = list
            } else {
                guard let found = store.calendarItem(withIdentifier: id) as? EKReminder,
                      found.calendar.allowsContentModifications, !found.isCompleted,
                      Int64((found.lastModifiedDate?.timeIntervalSince1970 ?? 0) * 1000) == (input["version"] as? NSNumber)?.int64Value else {
                    reply(nil, "Reminder changed or unavailable. Refresh and try again."); return
                }
                item = found
            }
            if action == "complete" {
                item.isCompleted = true
            } else {
                guard let title = (input["title"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
                      !title.isEmpty, let due = input["due"] as? String else { reply(nil, "Enter a title."); return }
                if due != dateString(item) {
                    guard !item.hasRecurrenceRules else { reply(nil, "Change repeating dates in Reminders."); return }
                    if due.isEmpty {
                        item.dueDateComponents = nil
                    } else {
                        let parts = due.split(separator: "-").compactMap { Int($0) }
                        guard parts.count == 3 else { reply(nil, "Invalid date."); return }
                        var c = item.dueDateComponents ?? DateComponents()
                        c.year = parts[0]; c.month = parts[1]; c.day = parts[2]
                        guard c.isValidDate(in: Calendar(identifier: .gregorian)) else { reply(nil, "Invalid date."); return }
                        item.dueDateComponents = c
                    }
                }
                if let source = input["source"] as? String, item.url == nil || item.url!.absoluteString.hasPrefix(prefix) {
                    item.url = source.isEmpty ? nil : URL(string: prefix + source)
                }
                item.title = title
            }
            try store.save(item, commit: true)
            reply(["access":"ok"], nil)
        } catch {
            store.reset()
            reply(nil, error.localizedDescription)
        }
    }
}
