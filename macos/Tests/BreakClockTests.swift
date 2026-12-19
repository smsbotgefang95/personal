@main
struct BreakClockTests {
    static func main() {
        var clock = BreakClock()
        clock.sample(now: 100, idle: 40)
        precondition(clock.deadline == nil)
        clock.sample(now: 110, idle: 0)
        precondition(!clock.ringing(1909) && clock.ringing(1910))
        clock.toggle(1910)
        precondition(!clock.ringing(1911))
        clock.toggle(1912)
        precondition(clock.deadline == 3712)
        clock.snooze(5, now: 3712)
        precondition(clock.ringing(4012))
        clock.toggle(4013)
        clock.sample(now: 4313, idle: 300)
        precondition(!clock.muted && clock.deadline == nil)
        clock.sample(now: 5000, idle: 0)
        precondition(clock.deadline == 6800)
        clock.toggle(5001)
        clock.sample(now: 5301, idle: 0)
        precondition(!clock.muted && clock.deadline == 7101)
        clock.reset()
        precondition(clock.deadline == nil && !clock.muted)

        // Returning before the first bell resets only after a full 15 seconds.
        for pause in [1.0, 14.99, 15, 15.5, 60, 299, 300] {
            var early = BreakClock()
            for second in 0...600 { early.sample(now: Double(second), idle: 0) }
            early.sample(now: 600 + pause - 0.5, idle: pause - 0.5)
            precondition(early.deadline == 1800)
            early.sample(now: 600 + pause, idle: 0)
            let expected = pause < 15 ? 1800 : 2400 + pause
            precondition(early.deadline == expected)
            early.sample(now: 601 + pause, idle: 0)
            precondition(early.deadline == expected)
        }

        // Typing through the deadline must still allow the first chime.
        for second in 0...1800 {
            clock.sample(now: Double(second), idle: 0)
        }
        precondition(clock.ringing(1800))
        let due = clock

        // Continued typing must leave the overdue reminder ringing.
        for second in 1801...1860 {
            clock.sample(now: Double(second), idle: 0)
            precondition(clock.ringing(Double(second)) && clock.deadline == 1800)
        }
        clock.sample(now: 1875, idle: 15)
        precondition(!clock.ringing(1875) && clock.deadline == 1800)
        // Mouse movement alone resets the shared idle time. No keypress is required.
        clock.sample(now: 1876, idle: 0.25)
        precondition(!clock.ringing(1876) && clock.deadline == 3676)
        clock.sample(now: 1877, idle: 0)
        precondition(clock.deadline == 3676 && !clock.ringing(1877))
        for second in 1878...3678 {
            clock.sample(now: Double(second), idle: 0)
        }
        precondition(clock.deadline == 3676 && clock.ringing(3678))

        // A new mouse event interrupts an unfinished break.
        clock = due
        clock.sample(now: 1810, idle: 0)
        clock.sample(now: 1820, idle: 0)
        precondition(clock.ringing(1820))

        for pause in [1.0, 10, 14.99, 15, 15.5, 20, 60, 120, 299] {
            clock = due
            let back = 1800 + pause
            clock.sample(now: back - 0.5, idle: pause - 0.5)
            precondition(clock.ringing(back - 0.5) == (pause - 0.5 < 15))
            clock.sample(now: back, idle: 0)
            precondition(clock.ringing(back) == (pause < 15))
            precondition(clock.deadline == (pause < 15 ? 1800 : back + 1800))
        }

        // A reminder that came due while away should also clear on return.
        clock = BreakClock()
        clock.sample(now: 0, idle: 0)
        for second in stride(from: 10, through: 1700, by: 10) {
            clock.sample(now: Double(second), idle: 0)
        }
        precondition(clock.deadline == 1800)
        clock.sample(now: 1800, idle: 100)
        precondition(!clock.ringing(1800))
        clock.sample(now: 1820, idle: 0)
        precondition(clock.deadline == 3620 && !clock.ringing(1820))
        clock.sample(now: 2120, idle: 300)
        precondition(!clock.ringing(2120) && clock.deadline == nil)
        clock.sample(now: 2200, idle: 0)
        precondition(clock.deadline == 4000)

        // Keys during a mute or snooze can't dismiss a future reminder.
        clock = due
        clock.toggle(1801)
        clock.sample(now: 1802, idle: 0)
        precondition(clock.muted && !clock.ringing(1802) && clock.deadline == 1800)
        clock.toggle(1803)
        precondition(clock.deadline == 3603)
        clock = due
        clock.snooze(5, now: 1801)
        for second in 1802...2100 { clock.sample(now: Double(second), idle: 0) }
        precondition(clock.deadline == 2101 && !clock.ringing(1900))
        clock.sample(now: 2101, idle: 0)
        precondition(clock.ringing(2101))
        clock.sample(now: 2102, idle: 0)
        precondition(clock.ringing(2102))
        clock.sample(now: 2117, idle: 0)
        precondition(clock.deadline == 3917 && !clock.ringing(2117))
        print("Break clock tests passed")
    }
}
