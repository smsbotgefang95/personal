import Foundation

@main
enum TravelEditingTests {
    static func reject(_ operation: () throws -> Void) throws {
        do { try operation() } catch is ItineraryEditError { return }
        fatalError("Invalid edit was accepted")
    }

    static func main() throws {
        let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
        let trip = try JSONDecoder().decode(Trip.self, from: data)
        for day in trip.days {
            let unchanged = try trip.applying(day)
            precondition(unchanged == trip)
        }
        var rome = trip.days[2]
        let source = rome.visits[1]
        var visit = source
        visit.arrive = "8:15 am"
        visit.depart = "1030"
        visit.en = "Accidental rename"
        visit.placeNote = "Gate 1 · 东门"
        try rome.updateVisit(visit)
        let edited = rome.visits[1]
        precondition(edited.arrive == "08:15" && edited.depart == "10:30")
        precondition(edited.id == source.id && edited.en == source.en && edited.zh == source.zh)
        precondition(edited.coordinate == source.coordinate && edited.ticketURL == source.ticketURL)
        for invalid in ["08:15", "08:00", "24:00", "11:60", "13pm", "invalid"] {
            visit.depart = invalid
            try reject { try rome.updateVisit(visit) }
            precondition(rome.visits[1] == edited)
        }
        visit.depart = nil
        try rome.updateVisit(visit)
        precondition(rome.visits[1].depart == nil)
        rome.note = "Shared · **literal**"
        rome.subheading = "Colosseum · 斗兽场"
        var added = rome.newPlace()
        precondition(added.id.hasPrefix("apr14:added:place-") && added.id != rome.newPlace().id)
        try reject { try rome.updateVisit(added) }
        for (lat, lon) in [("nan", "0"), ("", "-77"), ("91", "0"), ("0", "-181")] {
            try reject { _ = try Coordinate.parse(latitude: lat, longitude: lon) }
        }
        added.coordinate = try Coordinate.parse(latitude: " 41.89 ", longitude: "-12.49")
        added.en = " Lunch "
        added.kind = "restaurant"
        added.arrive = "12:15 PM"
        try rome.updateVisit(added)
        precondition(rome.visits.last?.coordinate == Coordinate(latitude: 41.89, longitude: -12.49))
        precondition(rome.visits.last?.zh == "Lunch")
        precondition(rome.visits.last?.en == "Lunch" && rome.visits.last?.arrive == "12:15")
        added.coordinate = try Coordinate.parse(latitude: "", longitude: "")
        added.en = "Late lunch"
        try rome.updateVisit(added)
        precondition(rome.visits.last?.coordinate == nil && rome.visits.count == 9)
        let shared = try trip.applying(rome)
        let roundTrip = try JSONDecoder().decode(Trip.self, from: JSONEncoder().encode(shared))
        precondition(roundTrip == shared && shared.days[2] == rome)
        rome.visits.removeLast()
        let removed = try shared.applying(rome)
        precondition(removed.days[2].visits.count == 8)
        rome.visits.removeFirst()
        try reject { _ = try shared.applying(rome) }

        var arrival = trip.days[1]
        arrival.visits.swapAt(2, 3)
        let reordered = try trip.applying(arrival).days[1].visits
        precondition(reordered.map(\.id) == arrival.visits.map(\.id))
        precondition(reordered[1].after.isEmpty && reordered[1].duration == arrival.visits[1].duration)
        precondition(reordered[3].duration == nil && reordered[3].inboundMode == nil)
        precondition(reordered[5] == arrival.visits[5])
        var vatican = trip.days[3]
        vatican.visits.swapAt(0, 1)
        let first = try trip.applying(vatican).days[3].visits[0]
        precondition(first.before.isEmpty && first.inboundMode == nil)

        let trevi = trip.days[1].visits.firstIndex { $0.sightName == "Trevi Fountain" }!
        arrival = trip.days[1]
        arrival.visits[trevi].placeNote = "Coin"
        let sightings = try trip.applying(arrival).days.flatMap(\.visits).filter { $0.sightName == "Trevi Fountain" }
        precondition(sightings.count == 2 && sightings.allSatisfy { $0.placeNote == "Coin" })
        print("Shared itinerary edits, clock parsing, custom places, route changes and encoding passed.")
    }
}
