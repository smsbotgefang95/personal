import Foundation

// Exercise the exact app model and request encoding in the browser integration test.
@main
enum PhoneEditFixture {
    static func main() throws {
        let plan = try PublishedPlan.decode(FileHandle.standardInput.readDataToEndOfFile())
        var day = plan.trip.days[2]
        day.note = "On the phone · 罗马"
        day.subheading = "Morning tickets"
        var colosseum = day.visits[1]
        colosseum.arrive = "8:02 AM"
        colosseum.placeNote = "Use gate 1"
        try day.updateVisit(colosseum)
        var extra = day.newPlace()
        extra.en = "Lunch · test"
        extra.zh = "午餐"
        extra.kind = "restaurant"
        extra.coordinate = Coordinate(latitude: 41.89, longitude: 12.49)
        extra.arrive = "12:00"
        try day.updateVisit(extra)
        day.visits.insert(day.visits.removeLast(), at: 2)
        let changes = TravelUpdate(baseRevision: plan.revision, baseTrip: plan.trip,
                                   trip: try plan.trip.applying(day), preferLocal: nil)
        FileHandle.standardOutput.write(try JSONEncoder().encode(changes))
    }
}
