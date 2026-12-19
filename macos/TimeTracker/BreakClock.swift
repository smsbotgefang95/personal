import Foundation

// Monotonic seconds, independent of the task and server clocks.
struct BreakClock {
    private(set) var deadline: Double?
    private(set) var muted = false
    private(set) var quiet = true
    private var lastInput: Double?

    mutating func reset() {
        self = BreakClock()
    }

    private mutating func schedule(from now: Double, minutes: Int = 30) {
        deadline = now + Double(minutes * 60)
    }

    mutating func sample(now: Double, idle: Double) {
        guard idle.isFinite, idle >= 0, idle < 300 else { reset(); return }
        let input = now - idle
        // Also detect an idle interval crossed between samples.
        let gap = input - (lastInput ?? input)
        if gap >= 300 { reset() }
        let wasQuiet = quiet
        quiet = idle >= 15
        lastInput = input
        // A break counts anywhere in the countdown. Wait for activity to
        // resume, even if the original deadline passes while the Mac is idle.
        if deadline == nil {
            if idle < 2 { schedule(from: now) }
        } else if !muted && !quiet && (wasQuiet || gap >= 15) {
            schedule(from: now)
        }
    }

    func ringing(_ now: Double) -> Bool {
        !quiet && !muted && deadline.map { now >= $0 } == true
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
