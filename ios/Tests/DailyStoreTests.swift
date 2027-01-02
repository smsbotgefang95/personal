import Foundation

// Round-trip the recovery format without touching the application's files or Keychain.
private final class FakeDisk: DailyStorage {
    var bytes: Data?
    var blocked = false
    var reads = 0

    func read() throws -> DailyRecovery? {
        reads += 1
        if blocked { throw CocoaError(.fileReadNoPermission) }
        guard let bytes else { return nil }
        return try JSONDecoder().decode(DailyRecovery.self, from: bytes)
    }

    var saved: DailyRecovery { try! JSONDecoder().decode(DailyRecovery.self, from: bytes!) }

    func persist(_ data: DailyRecovery) throws {
        if blocked { throw CocoaError(.fileWriteNoPermission) }
        bytes = try JSONEncoder().encode(data)
    }

    func remove() throws { bytes = nil }
}

@MainActor
private final class FakeTracker: DailyAPI {
    var fields = Dictionary(uniqueKeysWithValues: DailySchema.fieldNames.map { ($0, "") })
    var events: [DailyEvent] = []
    var dates: [String] = []
    var posts: [[String: String]] = []
    var adds: [DailyEvent] = []
    var offline = false
    var loseReceipt = false
    var pause = false
    var waiting: CheckedContinuation<Void, Never>?

    func trends() async throws -> DailyTrendsData {
        try DailyTrendsData(rows: [], flags: [:], events: events)
    }

    func day(_ date: String) async throws -> [String: String] {
        dates.append(date)
        if pause {
            pause = false
            await withCheckedContinuation { waiting = $0 }
        }
        if offline { throw DailyError.unavailable }
        return fields
    }

    func save(_ date: String, base: [String: String], changes: [String: String]) async throws -> [String: String] {
        precondition(Set(base.keys) == Set(changes.keys))
        posts.append(changes)
        if offline { throw DailyError.unavailable }
        for (key, value) in changes where fields[key] != base[key] && fields[key] != value {
            throw DailyError.conflict(fields)
        }
        fields.merge(changes) { _, edited in edited }
        return fields
    }

    func water() async throws -> [DailyEvent] { events.filter { $0.kind == .water } }
    func urine() async throws -> [DailyEvent] {
        return events.filter { $0.kind == .urine }
    }

    func add(_ event: DailyEvent) async throws -> DailyEvent {
        adds.append(event)
        if offline { throw DailyError.unavailable }
        if let known = events.first(where: { $0.id == event.id }) { return known }
        events.append(event)
        if let amount = event.amountMl {
            fields["water"] = String((Int(fields["water"] ?? "") ?? 0) + amount)
            fields["stopWaterTime"] = max(fields["stopWaterTime"] ?? "", event.time)
        }
        if loseReceipt { loseReceipt = false; throw DailyError.unavailable }
        return event
    }

    func update(_ original: DailyEvent, to replacement: DailyEvent) async throws -> DailyEvent {
        try change(original, to: replacement)
        return replacement
    }

    func delete(_ original: DailyEvent) async throws { try change(original, to: nil) }

    private func change(_ original: DailyEvent, to replacement: DailyEvent?) throws {
        if offline { throw DailyError.unavailable }
        guard let index = events.firstIndex(of: original) else { throw DailyError.eventChanged }
        events.remove(at: index)
        if let replacement { events.append(replacement) }
        if original.kind == .water {
            let drinks = events.filter { $0.kind == .water && $0.date == original.date }
            fields["water"] = drinks.isEmpty ? "" : String(drinks.reduce(0) { $0 + $1.amount })
            fields["stopWaterTime"] = drinks.map(\.time).max() ?? ""
        }
        if loseReceipt { loseReceipt = false; throw DailyError.unavailable }
    }
}

@main @MainActor
enum DailyStoreTests {
    static func automaticCheckIn() async throws {
        let api = FakeTracker()
        let store = DailyStore(storage: FakeDisk(), client: { api })
        await store.open(demo: false)
        await store.log(DailyKind.urine.event(150, at: .now))
        precondition(!store.dirty && !store.canSave && api.posts.isEmpty && api.adds.count == 1)
        store.edit("sleepScore", "8")
        store.edit("sleepScore", "87")
        try await Task.sleep(for: .milliseconds(700))
        precondition(!store.dirty && api.posts == [["sleepScore": "87"]])
        store.edit("sleepScore", "101")
        try await Task.sleep(for: .milliseconds(600))
        precondition(store.dirty && api.posts.count == 1)
        store.edit("sleepScore", "95")
        store.suspend()
        await store.open(demo: false)
        try await Task.sleep(for: .milliseconds(700))
        precondition(!store.dirty && api.posts.last == ["sleepScore": "95"])
    }

    static func main() async throws {
        try await automaticCheckIn()
        calendarAndTotals()
        validation()
        await rollover()
        try await connectionAndLock()
        await editsAndConflicts()
        await hydrationRecovery()
        await corrections()
        await moveWithDraft()
        await sampleDateChanges()
        try await trendDateLinks()
        try await sample()
        print("Daily store tests passed for check-ins, hydration, recovery, conflicts, app lock and sample mode")
    }

    static func trendDateLinks() async throws {
        let disk = FakeDisk(), api = FakeTracker()
        let store = DailyStore(storage: disk, today: { "2026-11-01" }, client: { api })
        await store.open(demo: false)
        let previous = "2026-10-31"
        let calls = api.dates.count
        for invalid in ["2026-11-02", "2026-02-29", "invalid"] {
            let opened = await store.openCheckIn(invalid)
            precondition(!opened && api.dates.count == calls)
        }
        store.edit("moodReason", "Unfinished")
        let blocked = await store.openCheckIn(previous)
        precondition(!blocked && api.dates.count == calls && disk.saved.draft?["moodReason"] == "Unfinished")
        store.discard()
        api.offline = true
        let failed = await store.openCheckIn(previous)
        precondition(!failed && store.draft?.date == "2026-11-01")
        api.offline = false
        api.fields["moodReason"] = "Latest saved edit"
        let opened = await store.openCheckIn(previous)
        precondition(opened && store.draft?.date == previous && store.draft?["moodReason"] == "Latest saved edit")
        api.offline = true
        let stale = await store.openCheckIn(previous)
        precondition(!stale)
        await store.log(DailyKind.water.event(150, at: DailyDate.date(previous)!))
        api.offline = false
        let pending = await store.openCheckIn("2026-11-01")
        precondition(!pending && store.pending != nil && store.draft?.date == previous)
        store.clearPending()

        let demo = DailyStore(storage: FakeDisk(), today: { "2026-11-01" }, client: { api })
        await demo.open(demo: true)
        let selected = await demo.openCheckIn(previous)
        precondition(selected)
        for (key, value) in ["badMood":"Yes","moodReason":"Note","sleepOnTime":"No","lateSleepReason":"Work",
                             "workout":"No","workoutNotes":"Forget"] { demo.edit(key, value) }
        await demo.save()
        for key in ["moodReason","lateSleepReason","workoutNotes"] {
            let back = await demo.openCheckIn("2026-11-01")
            precondition(back)
            let series = try await demo.trends().series(.website)
            let items = key == "moodReason" ? series.mood.notes : key == "lateSleepReason" ? series.lateNights : series.skippedWorkouts
            precondition(items.entries.count == 1 && items.entries[0].id == previous)
            let result = await demo.openCheckIn(items.entries[0].id)
            precondition(result && demo.draft?[key] == items.entries[0].reason)
            demo.edit(key, "Updated")
            await demo.save()
            precondition(!demo.dirty && demo.draft?.date == previous)
        }
        let after = try await demo.trends().series(.website)
        precondition([after.mood.notes, after.lateNights, after.skippedWorkouts].allSatisfy {
            $0.entries.count == 1 && $0.entries.first?.reason == "Updated" && $0.entries.first?.id == previous
        })
        print("Trend links passed for exact dates, fresh reads, drafts, pending entries and all three updates")
    }

    static func calendarAndTotals() {
        precondition(DailyDate.previous("2024-03-01") == "2024-02-29")
        precondition(DailyDate.previous("2027-01-01") == "2026-12-31")
        precondition(DailyDate.trackingDay("2026-03-08", time: "05:59") == "2026-03-07")
        precondition(DailyDate.trackingDay("2026-11-01", time: "06:00") == "2026-11-01")
        let date = "2027-01-01"
        let before = DailyDate.date(date, time: "05:59")!
        let after = DailyDate.date(date, time: "06:00")!
        let yesterday = DailyDate.date("2026-12-31", time: "23:59")!
        let events = [DailyKind.water.event(150, at: yesterday), DailyKind.water.event(250, at: before),
                      DailyKind.urine.event(100, at: yesterday), DailyKind.urine.event(200, at: before),
                      DailyKind.urine.event(300, at: after, color: "Yellow", urgency: "Mild")]
        let row = DailyDraft(date: date, fields: ["water": "700"])
        let early = DailyTotals(day: row, events: events, now: before)
        precondition(early.urineDay == "2026-12-31" && early.urine.map(\.amount) == [200, 100])
        precondition(early.waterMl == 700 && early.unitemized == 450 && early.water.count == 1)
        let late = DailyTotals(day: row, events: events, now: after)
        precondition(late.urineDay == date && late.urineMl == 300 && late.urine.first?.color == "Yellow")
        let prior = DailyDraft(date: "2026-12-31", fields: ["water": ""])
        let history = DailyTotals(day: prior, events: events, now: after)
        precondition(history.urineMl == 300 && history.waterMl == 150 && history.unitemized == 0)
    }

    static func validation() {
        for (name, value) in [("sleepScore", "101"), ("sleepScore", "-1"), ("minutesAwake", "1441"),
                              ("nightUrination", "1.5"), ("water", "100000"), ("water", "nan"),
                              ("moodReason", String(repeating: "a", count: 501))] {
            var draft = DailyDraft(date: DailyDate.day(), fields: [name: ""])
            draft.edit(name, value)
            precondition(draft.validation != nil)
            draft.edit(name, "0")
            precondition(draft.validation == nil && draft.base[name] == "" && draft[name] == "0")
            draft.edit(name, "")
            precondition(draft.base.isEmpty && draft.changes.isEmpty)
        }
    }

    static func rollover() async {
        let disk = FakeDisk(), api = FakeTracker()
        var now = "2026-12-31"
        let store = DailyStore(storage: disk, today: { now }, client: { api })
        await store.open(demo: false)
        precondition(store.draft?.date == now)
        now = "2027-01-01"
        await store.refresh()
        precondition(store.draft?.date == now)
        store.edit("stretch", "Yes")
        now = "2027-01-02"
        await store.refresh()
        precondition(store.draft?.date == "2027-01-01" && store.dirty)
        store.discard()
        await store.refresh(select: "2026-12-30")
        now = "2027-01-03"
        await store.refresh()
        precondition(store.draft?.date == "2026-12-30")
        await store.refresh(select: now)
        api.offline = true
        let pending = DailyKind.urine.event(150, at: DailyDate.date(now, time: "23:59")!)
        await store.log(pending)
        api.offline = false
        now = "2027-01-04"
        await store.refresh()
        precondition(store.pending == pending && store.draft?.date == "2027-01-03")
    }

    static func connectionAndLock() async throws {
        let disk = FakeDisk(), api = FakeTracker()
        let store = DailyStore(storage: disk, client: { api })
        api.fields["sleepScore"] = "81"
        api.pause = true
        let attempt = Task { await store.open(demo: false) }
        while api.waiting == nil { await Task.yield() }
        precondition(store.busy)
        store.suspend()
        api.waiting?.resume()
        api.waiting = nil
        await attempt.value
        precondition(!store.connected && !store.busy && store.scores.isEmpty)

        await store.open(demo: false)
        precondition(store.connected && store.error == nil)
        precondition(store.scores[DailyDate.day()]?.value == 81)
        precondition(disk.saved.draft == nil && disk.saved.pending == nil)
        api.pause = true
        let refresh = Task { await store.refresh() }
        while api.waiting == nil { await Task.yield() }
        store.suspend()
        api.waiting?.resume()
        await refresh.value
        precondition(!store.connected && store.draft == nil && store.scores.isEmpty && store.events.isEmpty)
        disk.blocked = true
        await store.open(demo: false)
        precondition(store.storageIssue && !store.connected && store.error != nil)
        disk.blocked = false
        await store.open(demo: false)
        precondition(store.connected && !store.storageIssue)
        try store.erase()
        precondition(!store.connected && disk.bytes == nil && store.scores.isEmpty)
    }

    static func editsAndConflicts() async {
        let disk = FakeDisk(), api = FakeTracker()
        let store = DailyStore(storage: disk, client: { api })
        let yesterday = DailyDate.previous(DailyDate.day())
        api.fields["workout"] = "NA"
        api.fields["nightUrination"] = "0"
        await store.open(demo: false)
        await store.refresh(select: yesterday)
        store.edit("workout", "Yes")
        store.edit("minutesAwake", "00")
        store.edit("sleepScore", "101")
        let invalid = await store.save()
        precondition(!invalid)
        precondition(!store.canSave && api.posts.isEmpty)
        store.edit("sleepScore", "89")
        await store.refresh(select: DailyDate.day())
        precondition(store.draft?.date == yesterday && api.dates.last == yesterday)
        api.offline = true
        let offline = await store.save()
        precondition(!offline)
        precondition(store.error != nil && store.dirty && disk.saved.draft?["minutesAwake"] == "0")
        store.suspend()
        await store.open(demo: false)
        precondition(store.error != nil && store.draft?.date == yesterday && store.draft?["workout"] == "Yes")
        api.offline = false
        api.fields["water"] = "500"
        await store.refresh()
        precondition(store.draft?["water"] == "500" && store.canSave && store.draft?.base["workout"] == "NA")
        api.fields["workout"] = "No"
        let conflicted = await store.save()
        precondition(!conflicted)
        precondition(store.error != nil && store.draft?.conflicts == ["workout"] && !store.canSave)
        precondition(store.draft?["workout"] == "Yes" && store.draft?.fields["workout"] == "No")
        store.resolve("workout", keepMine: false)
        precondition(store.canSave && store.draft?["workout"] == "No")
        let confirmed = await store.save()
        precondition(confirmed)
        precondition(api.posts.last == ["minutesAwake": "0", "sleepScore": "89"])
        precondition(api.fields["water"] == "500" && api.fields["nightUrination"] == "0")
        precondition(!store.dirty && disk.saved.draft == nil && store.scores[yesterday]?.value == 89)
        store.edit("sleepScore", "90")
        api.fields["sleepScore"] = "91"
        await store.refresh()
        precondition(!store.canSave && store.draft?.conflicts == ["sleepScore"])
        store.resolve("sleepScore", keepMine: true)
        precondition(store.draft?.base["sleepScore"] == "91")
        await store.save()
        precondition(api.fields["sleepScore"] == "90" && !store.dirty)
        store.edit("sleepScore", "")
        api.fields["sleepScore"] = "" // An earlier unconfirmed write has reached the site.
        await store.refresh()
        precondition(!store.dirty && store.scores[yesterday] == nil)
        store.edit("workout", "Yes")
        store.discard()
        precondition(!store.dirty && disk.saved.draft == nil && store.draft?["workout"] == "No")
    }

    static func hydrationRecovery() async {
        let disk = FakeDisk(), api = FakeTracker()
        let store = DailyStore(storage: disk, client: { api })
        api.fields["water"] = "500"
        await store.open(demo: false)
        store.edit("badMood", "No")
        let drink = DailyKind.water.event(250, at: .now)
        let visit = DailyKind.urine.event(150, at: .now)
        disk.blocked = true
        await store.log(drink)
        precondition(store.storageIssue && api.adds.isEmpty)
        disk.blocked = false
        api.offline = true
        await store.log(drink)
        precondition(store.error != nil && store.pending == drink && disk.saved.pending == drink)
        precondition(!store.canSave && store.events.isEmpty)
        await store.log(visit)
        precondition(api.adds == [drink])
        store.suspend()
        api.offline = false
        await store.open(demo: false)
        precondition(store.pending == drink && store.dirty && store.events.isEmpty)
        await store.log(drink)
        precondition(api.adds == [drink, drink] && store.events == [drink] && disk.saved.pending == nil)
        precondition(store.draft?["water"] == "750" && store.draft?["badMood"] == "No" && store.canSave)
        api.loseReceipt = true
        await store.log(visit)
        precondition(store.pending == visit && store.error != nil && api.events.count == 2)
        api.events[1] = DailyEvent(id: visit.id, date: visit.date, time: visit.time, volumeMl: 250)
        await store.refresh()
        precondition(store.pending == visit && disk.saved.pending == visit)
        api.events[1] = visit
        store.suspend()
        await store.open(demo: false)
        precondition(store.pending == nil && disk.saved.pending == nil && store.events.count == 2)
        precondition(api.adds == [drink, drink, visit] && store.canSave)
        await store.save()
        precondition(api.posts == [["badMood": "No"]] && disk.saved.draft == nil)
    }

    static func corrections() async {
        let disk = FakeDisk(), api = FakeTracker()
        let day = "2026-12-15"
        let store = DailyStore(storage: disk, today: { day }, client: { api })
        let early = DailyEvent(id: "water-a", date: day, time: "10:00", amountMl: 100, source: "site")
        let late = DailyEvent(id: "water-b", date: day, time: "18:35", amountMl: 300)
        let visit = DailyEvent(id: "urine-a", date: day, time: "06:01", volumeMl: 200, color: "Pale yellow", urgency: "Mild")
        await store.open(demo: false)
        for entry in [early, late, visit] { await store.log(entry) }
        store.edit("sleepScore", "87")
        let revised = late.edited(time: "08:23", amount: 150, color: "", urgency: "")
        api.loseReceipt = true
        let changed = await store.update(late, to: revised)
        precondition(changed && store.events.count == 3 && store.pending == nil && api.adds.count == 3)
        precondition(store.draft?["water"] == "250" && store.draft?["stopWaterTime"] == "10:00")
        precondition(store.draft?["sleepScore"] == "87" && disk.saved.draft?["sleepScore"] == "87")
        let shifted = visit.edited(time: "05:55", amount: 325, color: "Yellow", urgency: "Moderate")
        let saved = await store.update(visit, to: shifted)
        precondition(saved && store.events.contains(shifted) && !store.events.contains(visit))
        let totals = DailyTotals(day: store.draft!, events: store.events, now: DailyDate.date(day)!)
        precondition(totals.waterMl == 250 && totals.urineMl == 0)
        let previous = DailyDraft(date: "2026-12-14", fields: [:])
        precondition(DailyTotals(day: previous, events: store.events, now: DailyDate.date(day)!).urineMl == 325)
        let staleDelete = await store.delete(visit)
        precondition(!staleDelete && store.events.contains(shifted))
        let altered = shifted.edited(time: "07:12", amount: 250, color: "", urgency: "")
        api.events[api.events.firstIndex(of: shifted)!] = altered
        let raced = await store.update(shifted, to: visit)
        precondition(!raced && store.events.contains(altered) && api.events.contains(altered))
        api.offline = true
        let offline = await store.delete(early)
        precondition(!offline && store.events.contains(early) && store.pending == nil && store.error != nil)
        api.offline = false
        api.loseReceipt = true
        let deleted = await store.delete(early)
        precondition(deleted && store.draft?["stopWaterTime"] == "08:23" && store.draft?["water"] == "150")
        await store.delete(revised)
        await store.delete(altered)
        precondition(store.draft?["water"] == "" && store.draft?["stopWaterTime"] == "")
        precondition(store.events.isEmpty && api.events.isEmpty && api.adds.count == 3)
        precondition(store.dirty && store.canSave && store.draft?["sleepScore"] == "87")
        store.suspend()
        await store.open(demo: false)
        precondition(store.events.isEmpty && store.draft?["sleepScore"] == "87" && disk.saved.pending == nil)
    }

    static func moveWithDraft() async {
        let disk = FakeDisk(), api = FakeTracker()
        let date = "2026-12-16", previous = "2026-12-15"
        let store = DailyStore(storage: disk, today: { date }, client: { api })
        let original = DailyEvent(date: date, time: "15:20", amountMl: 250, source: "site")
        await store.open(demo: false)
        await store.log(original)
        store.edit("water", "500")
        store.edit("stretch", "Yes")
        let invalid = original.edited(date: "2026-02-29", time: original.time, amount: 250, color: "", urgency: "")
        let accepted = await store.update(original, to: invalid)
        precondition(!accepted && api.events == [original])
        let moved = original.edited(date: previous, time: original.time, amount: 250, color: "", urgency: "")
        precondition(moved.id == original.id && moved.source == original.source && !moved.sameDetails(as: original))
        api.loseReceipt = true
        let confirmed = await store.update(original, to: moved)
        precondition(confirmed && api.events == [moved] && api.adds == [original] && store.pending == nil)
        precondition(api.dates.last == date && store.draft?.date == date && store.draft?.fields["water"] == "")
        precondition(store.draft?.fields["stopWaterTime"] == "" && store.draft?["stretch"] == "Yes")
        precondition(store.draft?.conflicts == ["water"] && !store.canSave)
        let stale = await store.update(original, to: moved)
        precondition(!stale && store.events == [moved])
        store.resolve("water", keepMine: false)
        await store.save()
        precondition(api.posts == [["stretch": "Yes"]] && disk.saved.draft == nil)
    }

    static func sampleDateChanges() async {
        let today = "2026-12-16", yesterday = "2026-12-15", earlier = "2026-12-14"
        let store = DailyStore(storage: FakeDisk(), today: { today }, client: { fatalError("Unexpected request") })
        let noon = DailyDate.date(today)!
        func totals() -> DailyTotals { DailyTotals(day: store.draft!, events: store.events, now: noon) }
        await store.open(demo: true)
        store.edit("water", "75")
        store.edit("stopWaterTime", "08:10")
        await store.save()
        let first = DailyEvent(date: today, time: "09:00", amountMl: 150)
        let last = DailyEvent(date: today, time: "11:05", amountMl: 250)
        let other = DailyEvent(date: yesterday, time: "18:00", amountMl: 200)
        for drink in [first, last, other] { await store.log(drink) }
        let earlierDrink = last.edited(date: yesterday, time: last.time, amount: 250, color: "", urgency: "")
        await store.update(last, to: earlierDrink)
        precondition(store.draft?.date == today && store.draft?["water"] == "225" && store.draft?["stopWaterTime"] == "09:00")
        await store.refresh(select: yesterday)
        precondition(store.draft?["water"] == "450" && store.draft?["stopWaterTime"] == "18:00")
        await store.refresh(select: today)
        let lateDrink = first.edited(date: yesterday, time: "19:30", amount: 175, color: "", urgency: "")
        await store.update(first, to: lateDrink)
        precondition(totals().water.isEmpty && totals().unitemized == 75 && store.draft?["stopWaterTime"] == "08:10")
        await store.refresh(select: yesterday)
        precondition(store.draft?["water"] == "625" && store.draft?["stopWaterTime"] == "19:30")
        precondition(totals().water == [lateDrink, other, earlierDrink] && store.events.count == 3)

        // The visit's calendar date and the day selected on the screen can already differ.
        let visit = DailyEvent(date: today, time: "05:59", volumeMl: 225, color: "Yellow", urgency: "Mild")
        await store.log(visit)
        precondition(totals().urine == [visit])
        let moved = visit.edited(date: yesterday, time: "05:59", amount: 225, color: "Yellow", urgency: "Mild")
        await store.update(visit, to: moved)
        precondition(store.draft?.date == yesterday && totals().urine.isEmpty && store.notice?.contains(earlier) == true)
        await store.refresh(select: earlier)
        precondition(totals().urine == [moved] && totals().water.isEmpty)
        let onCutoff = moved.edited(date: today, time: "06:00", amount: 300, color: "", urgency: "Moderate")
        await store.update(moved, to: onCutoff)
        precondition(store.draft?.date == earlier && totals().urine.isEmpty)
        await store.refresh(select: today)
        precondition(totals().urine == [onCutoff] && totals().urineMl == 300 && store.events.count == 4)
        precondition(store.draft?["water"] == "75" && store.draft?["stopWaterTime"] == "08:10")
    }

    static func sample() async throws {
        let disk = FakeDisk()
        let store = DailyStore(storage: disk, client: { fatalError("Sample mode opened the network client") })
        await store.open(demo: true)
        store.edit("stretch", "Yes")
        await store.save()
        await store.log(DailyKind.water.event(250, at: .now))
        await store.refresh()
        precondition(store.draft?["water"] == "250" && store.draft?["stretch"] == "Yes")
        let drink = store.events[0]
        let edited = drink.edited(time: "09:10", amount: 110, color: "", urgency: "")
        await store.update(drink, to: edited)
        precondition(store.draft?["water"] == "110" && store.draft?["stopWaterTime"] == "09:10")
        await store.delete(edited)
        precondition(store.events.isEmpty && store.draft?["water"] == "" && store.draft?["stopWaterTime"] == "")
        try store.erase()
        precondition(disk.reads == 0 && disk.bytes == nil && !store.connected)
    }
}
