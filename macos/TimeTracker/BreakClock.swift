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

    mutating func sample(now: Double, idle: Double) {
        guard idle.isFinite, idle >= 0, idle < 300 else { reset(); return }
        let input = now - idle
        // Also detect an idle interval crossed between samples.
        if let lastInput, input - lastInput >= 300 { reset() }
        quiet = idle >= 15
        lastInput = input
        if deadline == nil && idle < 2 { deadline = now + 1800 }
    }

    func ringing(_ now: Double) -> Bool {
        !quiet && !muted && deadline.map { now >= $0 } == true
    }

    mutating func toggle(_ now: Double) {
        muted.toggle()
        if deadline == nil || (!muted && now >= deadline!) { deadline = now + 1800 }
    }

    mutating func snooze(_ minutes: Int, now: Double) {
        muted = false
        deadline = now + Double(minutes * 60)
    }
}
