import Foundation

// Monotonic seconds, independent of the task and server clocks.
struct BreakClock {
    private(set) var deadline: Double?
    private(set) var muted = false
    private(set) var quiet = true
    private var lastInput: Double?
    private var lastDueKeyCount: UInt32?

    mutating func reset() {
        self = BreakClock()
    }

    private mutating func schedule(from now: Double, minutes: Int = 30) {
        deadline = now + Double(minutes * 60)
        lastDueKeyCount = nil
    }

    mutating func sample(now: Double, idle: Double, keyDowns: UInt32) {
        guard idle.isFinite, idle >= 0, idle < 300 else { reset(); return }
        let input = now - idle
        // Also detect an idle interval crossed between samples.
        let gap = input - (lastInput ?? input)
        if gap >= 300 { reset() }
        let wasQuiet = quiet
        quiet = idle >= 15
        lastInput = input
        if deadline == nil && idle < 2 { schedule(from: now) }

        guard !muted, let deadline, now >= deadline else { return }
        // Once the break qualifies, stay silent through mouse movement until a keypress.
        // The returning input may cross 15 seconds between two one-second samples.
        if let lastDueKeyCount {
            quiet = quiet || wasQuiet || gap >= 15
            if quiet && keyDowns != lastDueKeyCount {
                schedule(from: now)
                quiet = false
                return
            }
        }
        lastDueKeyCount = keyDowns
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
