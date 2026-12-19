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
        print("Break clock tests passed")
    }
}
