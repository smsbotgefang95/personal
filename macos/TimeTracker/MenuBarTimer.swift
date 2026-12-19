import AppKit

struct MenuBarTimer {
    static let font = NSFont.monospacedDigitSystemFont(ofSize: 12, weight: .medium)
    static let maxTextWidth: CGFloat = 124

    let title: String
    let icon: String?
    let help: String

    init(task: String?, elapsed: TimeInterval, showActivity: Bool, demo: Bool, stale: Bool) {
        let prefix = demo ? "Demo " : ""
        let warning = stale ? " · Check sync before switching" : ""
        guard let task else {
            icon = stale ? "exclamationmark.triangle" : "timer"
            title = demo ? "Demo" : ""
            help = "Time Tracker" + (demo ? " · Demo" : "") + warning
            return
        }

        let duration = Duration.seconds(max(0, elapsed).rounded(.down))
        let clock = duration.formatted(.time(pattern: duration < .seconds(3600)
            ? .minuteSecond(padMinuteToLength: 2) : .hourMinuteSecond))
        let name = showActivity ? task.split(whereSeparator: \.isWhitespace).joined(separator: " ") : ""
        icon = stale ? "exclamationmark.triangle" : (name.isEmpty ? "timer.circle.fill" : nil)
        help = "Time Tracker · " + prefix + (name.isEmpty ? "" : name + " · ") + clock + warning

        // Reserve the entire clock first. Trim only the task, at a Character boundary.
        guard !name.isEmpty else { title = prefix + clock; return }
        let available = Self.maxTextWidth - Self.width(prefix + " " + clock)
        title = prefix + Self.fittingName(name, width: available) + " " + clock
    }

    private static func width(_ value: String) -> CGFloat {
        (value as NSString).size(withAttributes: [.font: font]).width
    }

    private static func fittingName(_ name: String, width available: CGFloat) -> String {
        if width(name) <= available { return name }
        var result = ""
        for character in name {
            if width(result + String(character) + "…") > available { break }
            result.append(character)
        }
        return result.trimmingCharacters(in: .whitespaces) + "…"
    }
}
