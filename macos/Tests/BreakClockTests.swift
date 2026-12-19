@main
struct BreakClockTests {
    static func main() {
        var clock = BreakClock()
        clock.sample(now: 100, idle: 40, keyDowns: 0)
        precondition(clock.deadline == nil)
        clock.sample(now: 110, idle: 0, keyDowns: 1)
        precondition(!clock.ringing(1909) && clock.ringing(1910))
        clock.toggle(1910)
        precondition(!clock.ringing(1911))
        clock.toggle(1912)
        precondition(clock.deadline == 3712)
        clock.snooze(5, now: 3712)
        precondition(clock.ringing(4012))
        clock.toggle(4013)
        clock.sample(now: 4313, idle: 300, keyDowns: 1)
        precondition(!clock.muted && clock.deadline == nil)
        clock.sample(now: 5000, idle: 0, keyDowns: 2)
        precondition(clock.deadline == 6800)
        clock.toggle(5001)
        clock.sample(now: 5301, idle: 0, keyDowns: 3)
        precondition(!clock.muted && clock.deadline == 7101)
        clock.reset()
        precondition(clock.deadline == nil && !clock.muted)

        // Typing through the deadline must still allow the first chime.
        for second in 0...1800 {
            clock.sample(now: Double(second), idle: 0, keyDowns: UInt32(second))
        }
        precondition(clock.ringing(1800))
        let due = clock

        // No minimum pause. Mouse movement alone doesn't acknowledge the bell.
        clock.sample(now: 1801, idle: 0, keyDowns: 1800)
        precondition(clock.ringing(1801))
        clock.sample(now: 1802, idle: 0, keyDowns: 1801)
        precondition(!clock.ringing(1802) && clock.deadline == 3602)
        for second in 1803...3602 {
            clock.sample(now: Double(second), idle: 0, keyDowns: UInt32(second))
        }
        precondition(clock.deadline == 3602 && clock.ringing(3602))
        clock.sample(now: 3603, idle: 0, keyDowns: 3605)
        precondition(clock.deadline == 5403 && !clock.ringing(3603))

        // Return after a short break, including before the 15-second quiet point.
        for pause in [1.0, 10, 15, 15.5, 20, 60, 120, 299] {
            clock = due
            let back = 1800 + pause
            clock.sample(now: back - 0.5, idle: pause - 0.5, keyDowns: 1800)
            precondition(clock.ringing(back - 0.5) == (pause - 0.5 < 15))
            clock.sample(now: back, idle: 0, keyDowns: 1801)
            precondition(!clock.ringing(back) && clock.deadline == back + 1800)
        }

        // A reminder that came due while away should also clear on return.
        clock = BreakClock()
        clock.sample(now: 0, idle: 0, keyDowns: 0)
        for second in stride(from: 100, through: 1700, by: 100) {
            clock.sample(now: Double(second), idle: 0, keyDowns: 0)
        }
        clock.sample(now: 1800, idle: 100, keyDowns: 0)
        precondition(!clock.ringing(1800))
        clock.sample(now: 1820, idle: 0, keyDowns: 1)
        precondition(clock.deadline == 3620 && !clock.ringing(1820))
        clock.sample(now: 2120, idle: 300, keyDowns: 1)
        precondition(!clock.ringing(2120) && clock.deadline == nil)
        clock.sample(now: 2200, idle: 0, keyDowns: 2)
        precondition(clock.deadline == 4000)

        // Keys during a mute or snooze can't dismiss a future reminder.
        clock = due
        clock.toggle(1801)
        clock.sample(now: 1802, idle: 0, keyDowns: 1801)
        precondition(clock.muted && !clock.ringing(1802) && clock.deadline == 1800)
        clock.toggle(1803)
        precondition(clock.deadline == 3603)
        clock = due
        clock.snooze(5, now: 1801)
        clock.sample(now: 1900, idle: 0, keyDowns: 1810)
        precondition(clock.deadline == 2101 && !clock.ringing(1900))
        clock.sample(now: 2101, idle: 0, keyDowns: 1820)
        precondition(clock.ringing(2101))
        clock.sample(now: 2102, idle: 0, keyDowns: 1821)
        precondition(clock.deadline == 3902 && !clock.ringing(2102))
        print("Break clock tests passed")
    }
}
