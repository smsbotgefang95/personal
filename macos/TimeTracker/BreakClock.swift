import Foundation

// Monotonic seconds, independent of the task and server clocks.
struct BreakClock: Codable {
    private struct Snapshot: Codable {
        let clock: BreakClock
        let uptime: Double
        let wall: Double
    }

    func snapshot(now: Double, wall: Double) -> Data? {
        guard deadline != nil else { return nil }
        return try? JSONEncoder().encode(Snapshot(clock: self, uptime: now, wall: wall))
    }

    static func restore(_ data: Data?, now: Double, wall: Double) -> BreakClock {
        // Uptime pauses during sleep. Discard deadlines across sleep, reboot
        // or a significant wall-clock adjustment while the app was closed.
        guard let data, let saved = try? JSONDecoder().decode(Snapshot.self, from: data),
              now >= saved.uptime, abs((wall - saved.wall) - (now - saved.uptime)) < 2,
              let deadline = saved.clock.deadline, deadline <= saved.uptime + 1800
        else { return BreakClock() }
        return saved.clock
    }

    private(set) var deadline: Double?
    private(set) var muted = false
    private static let resetInterval: Double = 5 * 60
    private var lastInput: Double?

    mutating func reset() {
        self = BreakClock()
    }

    private mutating func schedule(from now: Double, minutes: Int = 30) {
        deadline = now + Double(minutes * 60)
    }

    private(set) var onBreak = false

    mutating func sample(now: Double, idle: Double, task: String? = nil) {
        let name = (task ?? "").lowercased().split { !$0.isLetter && !$0.isNumber }.joined(separator: " ")
        if name == "break" || name == "take a break" {
            reset()
            onBreak = true
            return
        }
        if onBreak {
            reset()
            schedule(from: now)
        }
        guard idle.isFinite, idle >= 0, idle < Self.resetInterval else { reset(); return }
        let input = now - idle
        // Also detect an idle interval crossed between samples.
        let gap = input - (lastInput ?? input)
        if gap >= Self.resetInterval { reset() }
        lastInput = input
        // A break counts anywhere in the countdown. Wait for activity to
        // resume, even if the original deadline passes while the Mac is idle.
        if deadline == nil {
            if idle < 2 { schedule(from: now) }
        }
    }

    func ringing(_ now: Double) -> Bool {
        !muted && deadline.map { now >= $0 } == true
    }

    mutating func toggle(_ now: Double) {
        muted.toggle()
        if deadline == nil || (!muted && now >= deadline!) { schedule(from: now) }
    }

    mutating func snooze(_ minutes: Int, now: Double) {
        muted = false
        schedule(from: now, minutes: minutes)
    }
}
