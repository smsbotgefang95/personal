import Foundation

// Standalone so the data layer can be tested without an iOS simulator.
@main
enum TripTests {
    static func main() throws {
        precondition(CommandLine.arguments.count == 2, "Expected a trip JSON path")
        let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
        let trip = try TripStore.decode(data)
        let visits = trip.days.flatMap(\.visits)
        precondition(trip.id == "italy-2027" && trip.stays.count == 5)
        precondition(trip.days.map { $0.visits.count } == [2, 6, 8, 9, 9, 8, 7, 8, 8, 6, 12, 5])
        precondition(visits.count == 88 && visits.filter(\.transfer).count == 32)
        precondition(visits.compactMap(\.coordinate).count == 83)
        precondition(visits.compactMap(\.ticketURL).count == 22)
        precondition(visits[0].arrive == "≈19:00" && visits[0].depart == "22:05")
        precondition(visits[1].arrive == "TBD" && visits[1].depart == nil)
        precondition(visits.last?.arrive == "20:35")

        let instant = ISO8601DateFormatter().date(from: "2027-04-12T23:00:00Z")!
        precondition(trip.dayIndex(at: instant, in: TimeZone(identifier: "America/New_York")!) == 0)
        precondition(trip.dayIndex(at: instant, in: TimeZone(identifier: "Europe/Rome")!) == 1)
        precondition(trip.dayIndex(at: TripCalendar.date("2027-04-24")!, in: .gmt) == nil)
        precondition(trip.night(on: "2027-04-15")?.id == "rome-2027-04-13")
        precondition(trip.night(on: "2027-04-16")?.name == "MaPi Suites")
        precondition(trip.night(on: "2027-04-22")?.id == "rome-2027-04-22")
        precondition(trip.night(on: "2027-04-23") == nil)

        let rome = trip.days[2]
        precondition(rome.pins.count == 6)
        precondition(rome.pins.first?.visits.map(\.id) == [rome.visits[0].id, rome.visits[7].id])
        let sight = rome.visits[1]
        precondition(sight.labelZh == "斗兽场" && sight.entry == "08:30")
        let point = sight.coordinate!
        precondition(point.appleWalk?.absoluteString == "https://maps.apple.com/?dirflg=w&daddr=41.8909421,12.491903")
        precondition(point.googleWalk?.absoluteString == "https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=41.8909421%2C12.491903")

        let json = String(decoding: data, as: UTF8.self)
        for (key, replacement) in [("\"schemaVersion\": 1", "\"schemaVersion\": 2"),
                                   ("apr12:plan:1", "apr12:plan:0"), ("2027-04-12", "2027-04-31"),
                                   ("38.9531", "91"), ("https://", "http://"),
                                   ("\"stayID\": \"rome-", "\"stayID\": \"missing-")] {
            let invalid = json.replacingOccurrences(of: key, with: replacement)
            try expectRejection { _ = try TripStore.decode(Data(invalid.utf8)) }
        }
        try checkNotes(tripID: trip.id, date: rome.date)
        try checkCache(data)
        print("Traveling data, calendar, map, validation, notes and published plan tests passed.")
    }

    static func expectRejection(_ operation: () throws -> Void) throws {
        do { try operation() } catch is TripError { return }
        fatalError("Expected invalid data to be rejected")
    }

    static func checkNotes(tripID: String, date: String) throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let notes = DayNotes(directory: directory)
        try notes.save("Morning\n斗兽场", tripID: tripID, date: date)
        try notes.save("Next day", tripID: tripID, date: "2027-04-15")
        let reopened = DayNotes(directory: directory)
        let original = try reopened.read(tripID: tripID, date: date)
        let other = try reopened.read(tripID: "other-trip", date: date)
        precondition(original == "Morning\n斗兽场" && other.isEmpty)
        try expectRejection { _ = try reopened.read(tripID: "../outside", date: date) }
        try expectRejection { _ = try reopened.read(tripID: tripID, date: "2027-02-29") }
    }

    static func checkCache(_ data: Data) throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let cache = PlanCache(directory: directory)
        let notes = DayNotes(directory: directory)
        try notes.save("Phone note", tripID: "italy-2027", date: "2027-04-14")

        typealias Object = [String: Any]
        var trip = try JSONSerialization.jsonObject(with: data) as! Object
        var days = trip["days"] as! [Object]
        var visits = days[2]["visits"] as! [Object]
        visits[1]["placeNote"] = "Gate 1"
        visits.swapAt(1, 2)
        days[2]["visits"] = visits
        days[2]["note"] = "Website note"
        days[2]["subheading"] = "Rome"
        trip["days"] = days
        trip["lodgingNote"] = "Leave bags"
        func envelope(_ changes: Object = [:]) throws -> Data {
            try JSONSerialization.data(withJSONObject: [
                "trip": trip.merging(changes) { _, new in new },
                "revision": String(repeating: "a", count: 32), "updatedAt": "2026-12-14T15:56:48Z"
            ])
        }
        let published = try cache.replace(with: envelope())
        let day = published.trip.days[2]
        precondition(published.trip.lodgingNote == "Leave bags" && day.subheading == "Rome")
        precondition(day.visits[2].id == "apr14:plan:1" && day.visits[2].placeNote == "Gate 1")

        // An interrupted or incompatible sync must leave the offline copy intact.
        let oversized = try envelope() + Data(repeating: 32, count: 1_048_576)
        for bad in [Data("{".utf8), try envelope(["schemaVersion": 2]),
                    try envelope(["id": "wrong-trip"]), oversized] {
            do {
                _ = try cache.replace(with: bad)
                fatalError("Accepted invalid published plan")
            } catch is DecodingError {
                precondition(bad == Data("{".utf8))
            } catch is TripError {}
            let restored = try PlanCache(directory: directory).load()
            precondition(restored?.revision == published.revision)
            precondition(restored?.trip.days[2].note == "Website note")
        }
        try cache.clear()
        let empty = try cache.load()
        let phone = try notes.read(tripID: published.trip.id, date: day.date)
        precondition(empty == nil && phone == "Phone note")
    }
}
