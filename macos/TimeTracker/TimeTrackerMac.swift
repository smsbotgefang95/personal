import AppKit
import OSLog
import SwiftUI
import Carbon.HIToolbox

@main
@MainActor
final class TimeTrackerMac: NSObject, NSApplicationDelegate {
    static func main() {
        let app = NSApplication.shared
        let delegate = TimeTrackerMac()
        app.delegate = delegate
        delegate.defaults.register(defaults: ["showInDock": true])
        app.setActivationPolicy(delegate.defaults.bool(forKey: "showInDock") ? .regular : .accessory)
        withExtendedLifetime(delegate) { app.run() }
    }

    private let panel = NSPopover()
    private var status: NSStatusItem!
    private var bell: NSStatusItem!
    private let clockKey = "breakClock.v1"
    private var lastCheckpoint = 0.0
    private var reminder = BreakClock() {
        didSet {
            let now = ProcessInfo.processInfo.systemUptime
            if reminder.deadline != oldValue.deadline || reminder.muted != oldValue.muted ||
                (reminder.deadline != nil && now - lastCheckpoint >= 15) {
                saveClock(now)
            }
        }
    }

    private func saveClock(_ now: Double) {
        defaults.set(reminder.snapshot(now: now, wall: Date().timeIntervalSince1970), forKey: clockKey)
        lastCheckpoint = now
    }

    private var locked = false, inactive = false, dark = false, sleeping = false
    private var nextChime = 0.0
    private let chime = NSSound(named: "Glass")
    private var history: NSWindow?
    private var settings: NSWindow?
    private var tick: Timer?
    private var poll: Task<Void, Never>?
    private let shortcutItem = NSMenuItem(title: "Show Time Tracker", action: #selector(toggleTracker), keyEquivalent: "")
    private var shortcut: EventHotKeyRef?
    private var handler: EventHandlerRef?
    private let defaults = UserDefaults.standard
    private let store = TrackerStore()
    private var lastIcon: String?
    private var hasLaunched = false
    private let layoutLog = Logger(subsystem: "com.homehomehooray.personal.TimeTrackerMac", category: "MenuBar")

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Suggest a spot near the clock on crowded menu bars. Registration is
        // a fallback only. AppKit's saved positions from Command-drag win.
        defaults.register(defaults: [
            "showActivity": true, "useShortcut": true,
            "NSStatusItem Preferred Position ActivityTimer": 165,
            "NSStatusItem Preferred Position BreakBell": 245
        ])
        makeMenus()
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        status.autosaveName = "ActivityTimer"
        let button = status.button!
        button.font = MenuBarTimer.font
        button.target = self
        button.action = #selector(toggle)
        button.sendAction(on: [.leftMouseUp, .rightMouseUp])
        reminder = BreakClock.restore(defaults.data(forKey: clockKey),
            now: ProcessInfo.processInfo.systemUptime, wall: Date().timeIntervalSince1970)
        setupBell()
        defaults.set(!registerShortcut(), forKey: "shortcutUnavailable")
        panel.behavior = .transient
        panel.animates = false
        store.onDisplayChange = { [weak self] _ in
            guard let self else { return }
            updateButton()
            sampleBreak()
            if !store.connected {
                history?.close()
                history = nil
            }
        }
        updateButton()
        let clock = Timer(timeInterval: 1, target: self, selector: #selector(tickClock), userInfo: nil, repeats: true)
        clock.tolerance = 0.1
        RunLoop.main.add(clock, forMode: .common)
        tick = clock
        let notifications = NSWorkspace.shared.notificationCenter
        for event in [NSWorkspace.didWakeNotification, NSWorkspace.sessionDidBecomeActiveNotification] {
            notifications.addObserver(self, selector: #selector(wake), name: event, object: nil)
        }
        // Keep the server state current even with the popover closed.
        poll = Task {
            while !Task.isCancelled {
                await store.refresh()
                do { try await Task.sleep(for: .seconds(15)) } catch { break }
            }
        }
        hasLaunched = true
        // An explicit launch should open the tracker, while a login launch stays quiet.
        let event = NSAppleEventManager.shared().currentAppleEvent
        let login = event?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == OSType(keyAELaunchedAsLogInItem)
        if !login && (!store.connected || NSApp.activationPolicy() == .regular) { showTracker() }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        guard hasLaunched else { return true }
        showTracker()
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if store.isSaving { NSSound.beep(); return .terminateCancel }
        return .terminateNow
    }

    func applicationWillTerminate(_ notification: Notification) {
        saveClock(ProcessInfo.processInfo.systemUptime)
        tick?.invalidate()
        DistributedNotificationCenter.default().removeObserver(self)
        poll?.cancel()
        NSWorkspace.shared.notificationCenter.removeObserver(self)
        if let shortcut { UnregisterEventHotKey(shortcut) }
        if let handler { RemoveEventHandler(handler) }
    }

    @objc private func wake() {
        updateButton()
        Task { await store.refresh() }
    }

    @objc private func tickClock() {
        sampleBreak()
        if store.active != nil { updateButton() }
    }

    private func updateButton() {
        guard let button = status?.button else { return }
        let now = Date()
        let delayed = store.lastSync.map { now.timeIntervalSince($0) > 60 } ?? false
        let stale = store.connected && !store.isDemo && (delayed || (!store.canTrack && !store.isSaving && store.message != nil))
        let label = MenuBarTimer(
            task: store.active?.taskName,
            elapsed: store.active.map { now.timeIntervalSince($0.start) } ?? 0,
            showActivity: defaults.bool(forKey: "showActivity"), demo: store.isDemo, stale: stale
        )
        if lastIcon != label.icon {
            lastIcon = label.icon
            button.image = label.icon.flatMap { NSImage(systemSymbolName: $0, accessibilityDescription: "Time Tracker") }
            button.imagePosition = label.icon == nil ? .noImage : .imageLeading
            // A status item may be enabled but obscured. Check after AppKit
            // lays out the new title, without logging task names or times.
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
                guard let self, let button = status.button, let window = button.window else { return }
                let visible = window.occlusionState.contains(.visible)
                let fits = button.intrinsicContentSize.width <= button.bounds.width
                let named = store.active != nil && lastIcon == nil && !button.title.isEmpty
                layoutLog.debug("Timer visible=\(visible) named=\(named) fits=\(fits) width=\(Int(window.frame.width))")
            }
        }
        if button.title != label.title { button.title = label.title }
        button.toolTip = label.help
        button.setAccessibilityLabel(label.help)
    }

    @objc private func toggle() {
        if NSApp.currentEvent?.type == .rightMouseUp {
            panel.close()
            let menu = NSMenu()
            menu.addItem(withTitle: "Open Time Tracker", action: #selector(showTracker), keyEquivalent: "").target = self
            if store.connected { menu.addItem(withTitle: "History", action: #selector(showHistory), keyEquivalent: "").target = self }
            menu.addItem(withTitle: "Settings…", action: #selector(showSettings), keyEquivalent: ",").target = self
            menu.addItem(.separator())
            menu.addItem(withTitle: "Quit Time Tracker", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
            if let button = status.button {
                menu.popUp(positioning: nil, at: NSPoint(x: 0, y: button.bounds.maxY), in: button)
            }
        } else {
            toggleTracker()
        }
    }

    @objc fileprivate func toggleTracker() {
        if panel.isShown { panel.close() } else { showTracker() }
    }

    @objc private func showTracker() {
        guard let button = status.button else { return }
        if panel.isShown {
            NSApp.activate()
            panel.contentViewController?.view.window?.makeKeyAndOrderFront(nil)
            return
        }
        if let sheet = history?.attachedSheet {
            NSApp.activate()
            sheet.makeKeyAndOrderFront(nil)
            return
        }
        settings?.close()
        let content = TrackerPanel(store: store, showHistory: showHistory, showSettings: showSettings, openAnalysis: openAnalysis)
        panel.contentViewController = NSHostingController(rootView: content)
        panel.contentSize = NSSize(width: 390, height: 580)
        NSApp.activate()
        panel.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        panel.contentViewController?.view.window?.makeKey()
        Task { await store.refresh() }
    }

    @objc private func showHistory() {
        guard store.connected else { return }
        panel.close()
        settings?.close()
        if history == nil {
            let content = MacHistoryView(store: store).tint(.indigo)
            history = window("History", size: NSSize(width: 710, height: 650), view: content, resizable: true)
        }
        NSApp.activate()
        history?.makeKeyAndOrderFront(nil)
    }

    @objc private func showSettings() {
        if let sheet = history?.attachedSheet {
            NSApp.activate()
            sheet.makeKeyAndOrderFront(nil)
            return
        }
        panel.close()
        if settings == nil {
            let content = MacPreferences(store: store, shortcutChanged: registerShortcut, done: { [weak self] in
                self?.settings?.close()
                self?.showTracker()
            }).tint(.indigo)
            settings = window("Settings", size: NSSize(width: 440, height: 470), view: content, resizable: false)
        }
        NSApp.activate()
        settings?.makeKeyAndOrderFront(nil)
    }

    private func window<V: View>(_ title: String, size: NSSize, view: V, resizable: Bool) -> NSWindow {
        let host = NSHostingController(rootView: view)
        host.sizingOptions = [.minSize]
        let window = NSWindow(contentViewController: host)
        window.title = "Time Tracker · " + title
        window.isReleasedWhenClosed = false
        if !resizable { window.styleMask.remove(.resizable) }
        window.setContentSize(size)
        window.center()
        if resizable { window.setFrameAutosaveName("TrackerHistory") }
        return window
    }

    private func openAnalysis() {
        panel.close()
        NSWorkspace.shared.open(URL(string: "https://personal.homehomehooray.com/time-analysis.html")!)
    }

    private func makeMenus() {
        let menu = NSMenu()
        func add(_ title: String) -> NSMenu {
            let sub = NSMenu(title: title)
            menu.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = sub
            return sub
        }
        let app = add("Time Tracker")
        shortcutItem.target = self
        shortcutItem.keyEquivalentModifierMask = [.control, .option]
        app.addItem(shortcutItem)
        app.addItem(withTitle: "Settings…", action: #selector(showSettings), keyEquivalent: ",").target = self
        app.addItem(withTitle: "Quit Time Tracker", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = add("Edit")
        for (name, action, key) in [("Undo","undo:","z"), ("Cut","cut:","x"), ("Copy","copy:","c"),
                                    ("Paste","paste:","v"), ("Select All","selectAll:","a")] {
            edit.addItem(withTitle: name, action: Selector(action), keyEquivalent: key)
        }
        let windows = add("Window")
        windows.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = menu
    }

    // Carbon registers just this shortcut. No event tap or accessibility permission.
    @discardableResult private func registerShortcut() -> Bool {
        if let shortcut { UnregisterEventHotKey(shortcut); self.shortcut = nil }
        // Direct key events in an app window can bypass the system hotkey handler.
        shortcutItem.keyEquivalent = defaults.bool(forKey: "useShortcut") ? "t" : ""
        guard !shortcutItem.keyEquivalent.isEmpty else { return true }
        let target = GetApplicationEventTarget()
        if handler == nil {
            var type = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
            let installed = InstallEventHandler(target, { _, event, _ in
                var id = EventHotKeyID()
                guard let event, GetEventParameter(event, EventParamName(kEventParamDirectObject),
                      EventParamType(typeEventHotKeyID), nil, MemoryLayout<EventHotKeyID>.size, nil, &id) == noErr,
                      id.signature == 0x4854544D, id.id == 1 else { return OSStatus(eventNotHandledErr) }
                Task { @MainActor in (NSApp.delegate as? TimeTrackerMac)?.toggleTracker() }
                return noErr
            }, 1, &type, nil, &handler)
            guard installed == noErr else { return false }
        }
        return RegisterEventHotKey(UInt32(kVK_ANSI_T), UInt32(controlKey | optionKey),
                                   EventHotKeyID(signature: 0x4854544D, id: 1), target, 0, &shortcut) == noErr
    }
}

extension TimeTrackerMac {
    private func setupBell() {
        bell = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        bell.autosaveName = "BreakBell"
        let button = bell.button!
        button.target = self
        button.action = #selector(clickBell)
        button.sendAction(on: [.leftMouseUp, .rightMouseUp])
        let workspace = NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.willSleepNotification, NSWorkspace.didWakeNotification,
                     NSWorkspace.screensDidSleepNotification, NSWorkspace.screensDidWakeNotification,
                     NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.sessionDidBecomeActiveNotification] {
            workspace.addObserver(self, selector: #selector(sessionChanged(_:)), name: name, object: nil)
        }
        for name in ["com.apple.screenIsLocked", "com.apple.screenIsUnlocked"] {
            DistributedNotificationCenter.default().addObserver(self, selector: #selector(sessionChanged(_:)),
                name: Notification.Name(name), object: nil, suspensionBehavior: .deliverImmediately)
        }
        sampleBreak()
    }

    @objc private func sessionChanged(_ event: Notification) {
        switch event.name {
        case Notification.Name("com.apple.screenIsLocked"): locked = true
        case Notification.Name("com.apple.screenIsUnlocked"): locked = false
        case NSWorkspace.sessionDidResignActiveNotification: inactive = true
        case NSWorkspace.sessionDidBecomeActiveNotification: inactive = false
        case NSWorkspace.screensDidSleepNotification: dark = true
        case NSWorkspace.screensDidWakeNotification: dark = false
        case NSWorkspace.willSleepNotification: sleeping = true
        case NSWorkspace.didWakeNotification: sleeping = false
        default: break
        }
        reminder.reset()
        drawBell()
    }

    private func sampleBreak() {
        guard !locked && !inactive && !dark && !sleeping else { return }
        // Ignore unrelated system events while the user is away.
        let inputs: [CGEventType] = [.keyDown, .keyUp, .flagsChanged, .mouseMoved, .scrollWheel,
            .leftMouseDown, .rightMouseDown, .otherMouseDown, .leftMouseDragged,
            .rightMouseDragged, .otherMouseDragged]
        let idle = inputs.map {
            CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: $0)
        }.min() ?? .infinity
        let now = ProcessInfo.processInfo.systemUptime
        reminder.sample(now: now, idle: idle, task: store.active?.taskName)
        drawBell(now: now)
    }

    private func drawBell(now: Double = ProcessInfo.processInfo.systemUptime) {
        guard let button = bell.button else { return }
        let due = reminder.ringing(now)
        let symbol = reminder.muted ? "bell.slash.fill" : due ? "bell.badge.fill" : "bell"
        let remaining = max(0, Int(ceil((reminder.deadline ?? now) - now)))
        let title = reminder.onBreak ? "On break" : reminder.muted ? "Break reminders muted" : due ? "Time for a break" :
            reminder.deadline == nil ? "Waiting for Mac activity" :
            String(format: "Break in %d:%02d", remaining / 60, remaining % 60)
        button.image = NSImage(systemSymbolName: symbol, accessibilityDescription: title)
        button.contentTintColor = reminder.muted ? .systemOrange : due && Int(now).isMultiple(of: 2) ? .systemRed : nil
        button.toolTip = title + (reminder.muted ? " · Click to unmute" : " · Click to mute") + " · Right-click to snooze"
        button.setAccessibilityLabel(title)
        if due {
            if now >= nextChime {
                if chime?.play() != true { NSSound.beep() }
                nextChime = now + 15
            }
        } else {
            if nextChime > 0 { chime?.stop() }
            nextChime = 0
        }
    }

    @objc private func clickBell() {
        if NSApp.currentEvent?.type == .rightMouseUp, let button = bell.button {
            let menu = NSMenu()
            for minutes in [5, 10, 15] {
                let item = menu.addItem(withTitle: "Remind me in \(minutes) minutes", action: #selector(snooze(_:)), keyEquivalent: "")
                item.tag = minutes
                item.target = self
            }
            menu.popUp(positioning: nil, at: .zero, in: button)
        } else {
            reminder.toggle(ProcessInfo.processInfo.systemUptime)
            drawBell()
        }
    }

    @objc private func snooze(_ item: NSMenuItem) {
        reminder.snooze(item.tag, now: ProcessInfo.processInfo.systemUptime)
        drawBell()
    }
}
