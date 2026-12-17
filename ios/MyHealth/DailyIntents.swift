import AppIntents
import Foundation

@MainActor
enum HealthSession {
    static let model = HealthModel()

    static func log(_ kind: DailyKind, amount: Int, urgency: String = "", color: String = "") async throws -> String {
        guard (kind.minimum...5000).contains(amount) else { throw DailyError.rejected }
        let store = model.daily
        guard !model.locked, !model.demo, !model.loadFailed else { return "Open and unlock My Health first. Nothing was logged." }
        guard !store.busy, store.pending == nil else { return "Finish the pending Daily entry first." }
        await store.open(demo: false)
        guard !model.locked, !model.demo, !store.busy, store.pending == nil,
              store.local?.ready == true, store.draft != nil else {
            return "Check Daily in My Health before logging another entry."
        }
        let now = Date.now
        let event = kind.event(amount, at: now, color: color, urgency: urgency)
        await store.log(event)
        guard !model.locked, store.events.contains(where: { $0.sameDetails(as: event) }) else {
            return "I couldn’t confirm the save. Check Daily before trying again."
        }
        let fields = try? await store.local?.day(event.date)
        let day = DailyDraft(date: event.date, fields: fields ?? [:])
        let totals = DailyTotals(day: day, events: store.events, now: now)
        let total = kind == .water ? totals.waterMl : totals.urineMl
        return "Logged \(amount) milliliters of \(kind.rawValue.lowercased()) in My Health. Logged total is \(total) milliliters."
    }
}

struct LogLocalWater: AppIntent {
    static let title: LocalizedStringResource = "Log Water in My Health"
    static let openAppWhenRun = true
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication
    @Parameter(title: "Milliliters", inclusiveRange: (1, 5000), requestValueDialog: "How many milliliters of water?")
    var amount: Int

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ReturnsValue<String> {
        let dialog = try await HealthSession.log(.water, amount: amount)
        return .result(value: dialog, dialog: "\(dialog)")
    }
}

struct LogLocalUrine: AppIntent {
    static let title: LocalizedStringResource = "Log Urine in My Health"
    static let openAppWhenRun = true
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication
    @Parameter(title: "Milliliters", inclusiveRange: (5, 5000), requestValueDialog: "How many milliliters of urine?")
    var amount: Int

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ReturnsValue<String> {
        let dialog = try await HealthSession.log(.urine, amount: amount)
        return .result(value: dialog, dialog: "\(dialog)")
    }
}

/// The original Log urine shortcut collects all three values. Keep the quick
/// volume-only action available independently for existing app shortcuts.
struct LogUrineWithDetails: AppIntent {
    static let title: LocalizedStringResource = "Log Urine with Details"
    static let openAppWhenRun = true
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication
    @Parameter(title: "Milliliters", inclusiveRange: (5, 5000), requestValueDialog: "How many milliliters?")
    var amount: Int
    @Parameter(title: "Urgency", requestValueDialog: "What is the urgency, mild, moderate, or strong?")
    var urgency: String
    @Parameter(title: "Color", requestValueDialog: "What’s the color?")
    var color: String

    static var parameterSummary: some ParameterSummary {
        Summary("Log \(\.$amount) mL of urine, urgency \(\.$urgency), color \(\.$color)")
    }

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ReturnsValue<String> {
        let detail = try Self.clean(urgency)
        let shade = try Self.clean(color)
        let result = try await HealthSession.log(.urine, amount: amount, urgency: detail, color: shade)
        return .result(value: result, dialog: "\(result)")
    }

    private static func clean(_ text: String) throws -> String {
        let answer = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard answer.count <= 80, !answer.contains(where: { $0.isNewline }) else { throw DailyError.rejected }
        return answer
    }
}

struct DailyShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: LogLocalWater(), phrases: ["Log water in \(.applicationName)"],
                    shortTitle: "Log Water", systemImageName: "drop.fill")
        AppShortcut(intent: LogLocalUrine(), phrases: ["Log urine in \(.applicationName)"],
                    shortTitle: "Log Urine", systemImageName: "toilet.fill")
    }
}
