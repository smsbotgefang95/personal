import AppKit

@main
struct MenuBarTimerTests {
    static func main() {
        func label(_ task: String?, _ elapsed: Double, show: Bool = true,
                   demo: Bool = false, stale: Bool = false) -> MenuBarTimer {
            MenuBarTimer(task: task, elapsed: elapsed, showActivity: show, demo: demo, stale: stale)
        }

        let active = label("✏️ Planning", 496.9)
        precondition(active.title == "✏️ Planning 08:16" && active.icon == nil)
        precondition(label("Read", -5).title == "Read 00:00")
        precondition(label("Read", 3599.99).title == "Read 59:59")
        precondition(label("Read", 3600).title == "Read 1:00:00")
        precondition(label("Read", 90061).title == "Read 25:01:01")
        precondition(label("  First \n draft  ", 0).title == "First draft 00:00")

        for long in ["Write meeting notes for tomorrow", "准备明天的团队会议记录", String(repeating: "👩🏽‍💻", count: 12)] {
            for (elapsed, time) in [(1.0, "00:01"), (3601.0, "1:00:01"), (86401.0, "24:00:01")] {
                let item = label(long, elapsed)
                let suffix = "… " + time
                precondition(item.title.hasSuffix(suffix) && item.help.contains(long))
                let prefix = item.title.dropLast(suffix.count)
                precondition(!prefix.isEmpty && long.hasPrefix(prefix))
                let width = (item.title as NSString).size(withAttributes: [.font: MenuBarTimer.font]).width
                precondition(width <= MenuBarTimer.maxTextWidth)
            }
        }

        let hidden = label("Private", 3675, show: false)
        precondition(hidden.title == "1:01:15" && !hidden.help.contains("Private"))
        precondition(hidden.icon == "timer.circle.fill")
        let warning = label("Read", 1, stale: true)
        precondition(warning.icon == "exclamationmark.triangle" && warning.help.contains("Check sync"))
        precondition(label("Read", 45, demo: true).title == "Demo Read 00:45")
        precondition(label(nil, 0).title.isEmpty && label(nil, 0).icon == "timer")
        precondition(label(nil, 0, stale: true).icon == "exclamationmark.triangle")
        print("Menu bar timer tests passed")
    }
}
