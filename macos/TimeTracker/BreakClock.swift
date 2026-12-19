import Foundation

// Monotonic seconds, independent of the task and server clocks.
struct BreakClock {
    private(set) var deadline: Double?
    private(set) var muted = false
    private(set) var quiet = true
    private var lastInput: Double?
    private var keyDownsWhenDue: UInt32?

    mutating func reset() {
        self = BreakClock()
    }

    private mutating func schedule(from now: Double, minutes: Int = 30) {
        deadline = now + Double(minutes * 60)
        keyDownsWhenDue = nil
    }

    mutating func sample(now: Double, idle: Double, keyDowns: UInt32) {
        guard idle.isFinite, idle >= 0, idle < 300 else { reset(); return }
        let input = now - idle
        // Also detect an idle interval crossed between samples.
        if let lastInput, input - lastInput >= 300 { reset() }
        quiet = idle >= 15
        lastInput = input
        if deadline == nil && idle < 2 { schedule(from: now) }

        // Only a new keypress after the reminder is due starts another interval.
        // Keep the count while quiet so returning from a break won't replay the bell.
        guard !muted, let deadline, now >= deadline else { return }
        if let keyDownsWhenDue, keyDowns != keyDownsWhenDue {
            schedule(from: now)
        } else {
            keyDownsWhenDue = keyDowns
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
