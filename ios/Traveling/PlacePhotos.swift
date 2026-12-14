import Foundation

// The bundled catalog is independent of shared plan data. A synced visit
// can look up a known sight, but cannot supply a file path or credit URL.
struct PlacePhoto: Decodable {
    private let photo: String
    let file, author, license: String
    let sourceURL, licenseURL: URL

    private static let catalog: [String: PlacePhoto] = {
        guard let url = Bundle.main.url(forResource: "place-photos", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: PlacePhoto].self, from: data)) ?? [:]
    }()

    static func forVisit(_ visit: Visit) -> PlacePhoto? {
        guard let name = visit.sightName else { return nil }
        return catalog[name]
    }

    var imageURL: URL? {
        guard photo.wholeMatch(of: #/[a-z0-9]+(?:-[a-z0-9]+)*/#) != nil else { return nil }
        return Bundle.main.url(forResource: photo, withExtension: "webp", subdirectory: "travel-places")
    }
}
