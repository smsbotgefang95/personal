import Foundation

@main @MainActor enum DailyLocalTests {
    static func main() async throws {
        for day in 21...27 {
            var draft = DailyDraft(date: "2026-12-\(day)", fields: DailyHistory.blank)
            let defaults = draft.checkIn
            precondition(draft.changes.isEmpty && defaults["workout"] == (day >= 26 ? "NA" : "Yes"))
            for key in ["stretch", "footbath", "massage"] {
                precondition(defaults[key] == (day >= 26 ? "" : "Yes"))
            }
            for key in ["sleepOnTime", "wakeOnTime", "sleepTracked"] {
                precondition(defaults[key] == "Yes")
                draft.edit(key, "No")
                precondition(draft.checkIn[key] == "No")
                draft.edit(key, "")
                precondition(draft.checkIn[key].isEmpty)
            }
        }
        let folder = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let first = "2026-11-01", second = "2026-11-02"
        var a = DailyHistory.blank, b = DailyHistory.blank
        a["date"] = first; b["date"] = second
        a["water"] = "575"; a["stopWaterTime"] = "17:00"
        a["moodReason"] = "中文 · 🌱"; b["minutesAwake"] = "0"
        let drink = DailyEvent(id: "a", date: first, time: "15:00", amountMl: 250)
        let visit = DailyEvent(id: "a", date: second, time: "05:59", volumeMl: 100)
        func input(_ rows: [[String: String]], _ events: [DailyEvent]) throws -> DailyHistory {
            try DailyHistory.importing(JSONEncoder().encode(rows), flags: [first:"No"], events: events)
        }
        do { _ = try input([a,a], []); fatalError() } catch DailyError.invalidResponse {}
        do { _ = try input([a,b], [visit,visit]); fatalError() } catch DailyError.invalidResponse {}
        let history = try input([a,b], [drink,visit])
        let reversed = try input([b,a], [visit,drink])
        precondition(history.fingerprint == reversed.fingerprint)
        precondition(history.days[second]?["minutesAwake"] == "0" && history.days[first]?["sleepTracked"] == "No")
        let disk = DailyDisk(directory: folder)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let legacy = DailyJournal(owner: Data(repeating: 42, count: 32), history: history,
                                  queue: [.event(before: nil, after: drink)], paused: true)
        let url = folder.appending(path: "daily-history-v1.json")
        try JSONEncoder().encode(legacy).write(to: url)
        try disk.persist(DailyRecovery())
        func open() async throws -> DailyLocal {
            let local = DailyLocal(directory: folder)
            try await local.prepare()
            return local
        }
        var local = try await open()
        let migrated = try JSONDecoder().decode(DailyJournal.self, from: Data(contentsOf: url))
        precondition(migrated.queue.isEmpty && migrated.history == history && local.checksum == history.fingerprint)
        let extra = DailyEvent(id: "b", date: first, time: "20:00", amountMl: 125)
        _ = try await local.add(extra)
        _ = try await local.add(extra)
        let moved = extra.edited(date: second, time: "19:30", amount: 200, color: "", urgency: "")
        _ = try await local.update(extra, to: moved)
        let originally = try await local.day(first)
        precondition(originally["water"] == "575" && originally["stopWaterTime"] == "17:00")
        try await local.delete(moved)
        let other = try await local.day(second)
        precondition(other["water"] == "" && other["stopWaterTime"] == "")
        let later = visit.edited(time: "06:00", amount: 125, color: "Yellow", urgency: "Mild")
        _ = try await local.update(visit, to: later)
        let removed = try await local.day(first)
        precondition(removed["nightUrination"] == "0")
        let midnight = DailyEvent(id: "midnight", date: second, time: "00:00", volumeMl: 150)
        _ = try await local.add(midnight)
        _ = try await local.add(midnight)
        let counted = try await local.day(first)
        precondition(counted["nightUrination"] == "1")
        let movedVisit = midnight.edited(date: "2026-11-03", time: "05:59", amount: 200, color: "", urgency: "")
        _ = try await local.update(midnight, to: movedVisit)
        let oldNight = try await local.day(first)
        let newNight = try await local.day(second)
        precondition(oldNight["nightUrination"] == "0" && newNight["nightUrination"] == "2")
        try await local.delete(movedVisit)
        let cleared = try await local.day(second)
        precondition(cleared["nightUrination"] == "1")
        let afternoon = DailyEvent(date: second, time: "15:30", volumeMl: 100)
        _ = try await local.add(afternoon)
        let revised = afternoon.edited(time: "21:30", amount: 350, color: "", urgency: "")
        _ = try await local.update(afternoon, to: revised)
        let evening = try await local.day(second)
        precondition(evening["nightUrination"] == "2")
        try await local.delete(revised)
        let edit = ["sleepOnTime":"Yes","workout":"No","workoutNotes":"Work"]
        _ = try await local.save(first, base: originally, changes: edit)
        _ = try await local.save(second, base: other, changes: ["badMood":"No"])
        let saved = local.checksum
        local.suspend()
        local = try await open()
        precondition(local.checksum == saved)
        let trends = try await local.trends()
        precondition(trends.rows.count == 2 && trends.events.count == 2)
        let journal = try JSONDecoder().decode(DailyJournal.self, from: Data(contentsOf: url))
        precondition(journal.queue.isEmpty && !journal.paused)
        try Data("damaged".utf8).write(to: url)
        do { _ = try await open(); fatalError("Lost the corrupt file") } catch is DecodingError {}
        let untouched = try Data(contentsOf: url)
        precondition(untouched == Data("damaged".utf8))
        print("Daily journal migration, duplicate prevention, edits, moves, legacy totals, relaunch and corruption checks passed")
    }
}
