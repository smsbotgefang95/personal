import Foundation

@main
enum PresentationTests {
    static func main() throws {
        let trip = try TripStore.bundled()
        var day = trip.days[2]
        let colosseum = day.visits[1]
        precondition(day.dateLabel == "Wed, 4/14")
        precondition(day.visits.map { day.number(for: $0) } == [nil, 1, 2, 3, nil, 4, 5, nil])
        day.visits.swapAt(1, 5)
        precondition(day.number(for: colosseum) == 4)
        precondition(colosseum.displayTime == "≈8:10 AM – ≈10:00 AM")
        precondition(colosseum.stayLength == "1h 50m")
        precondition(day.visits[0].stayLength == nil)
        precondition(trip.days[0].visits[1].stayLength == nil)
        var clock = colosseum
        clock.arrive = "00:05"
        clock.depart = "12:00"
        precondition(clock.displayTime == "12:05 AM – 12:00 PM")
        precondition(clock.stayLength == "11h 55m")

        precondition("Tickets for Vatican Museums · 梵蒂冈博物馆".itineraryLabel == "Tickets for Vatican Museums")
        let hotel = trip.stays[0]
        precondition(hotel.event(on: "2027-04-12") == nil)
        precondition(hotel.event(on: "2027-04-13")?.title == "Check-in")
        precondition(hotel.event(on: "2027-04-14")?.detail == "Night 2 of 3")
        precondition(hotel.event(on: "2027-04-16")?.title == "Check-out")
        precondition(hotel.event(on: "2027-04-16")?.detail == "After Pompeii")
        precondition(hotel.event(on: "2027-04-17") == nil)
        precondition(trip.stays.compactMap { $0.event(on: "2027-04-16")?.title } == ["Check-out", "Check-in"])

        let photos = trip.days.flatMap(\.visits).compactMap(PlacePhoto.forVisit)
        precondition(photos.count == 35 && Set(photos.compactMap(\.imageURL)).count == 34)
        for photo in photos {
            guard let url = photo.imageURL else { fatalError("Missing local image for \(photo.file)") }
            precondition(url.isFileURL && url.pathExtension == "webp")
            precondition(FileManager.default.isReadableFile(atPath: url.path))
            precondition(!photo.author.isEmpty && !photo.license.isEmpty)
            precondition(photo.sourceURL.host == "commons.wikimedia.org")
            precondition(photo.licenseURL.host == "creativecommons.org")
        }
        let credit = PlacePhoto.forVisit(colosseum)
        precondition(credit?.imageURL?.lastPathComponent == "colosseum.webp")
        precondition(credit?.sourceURL.absoluteString == "https://commons.wikimedia.org/wiki/File:Colosseo_2020.jpg")
        precondition(credit?.author == "FeaturedPics" && credit?.license == "CC BY-SA 4.0")
        var custom = day.newPlace()
        precondition(trip.days[0].visits.map(\.iconKind) == ["airport", "airport"])
        precondition(colosseum.iconKind == "sight")
        custom.kind = "hotel"
        custom.en = "Breakfast at the hotel"
        precondition(custom.iconKind == "restaurant")
        custom.en = "Colosseum"
        precondition(custom.iconKind == "hotel")
        precondition(PlacePhoto.forVisit(custom) == nil)
        print("Date, schedule, stop numbering, lodging and credited offline photo tests passed.")
    }
}
