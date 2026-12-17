import Foundation

struct StudyContent: Codable {
    let questions: [StudyQuestion]
    let words: [StudyWord]
    let defaultWordStatuses: [String: String]

    static func load() throws -> StudyContent {
        guard let url = Bundle.main.url(forResource: "citizenship", withExtension: "json") else {
            throw CocoaError(.fileNoSuchFile)
        }
        return try load(from: url)
    }

    static func load(from url: URL) throws -> StudyContent {
        return try JSONDecoder().decode(StudyContent.self, from: Data(contentsOf: url))
    }
}

struct StudyQuestion: Codable, Identifiable, Hashable {
    /// Zero-based progress key used by the website.
    let id: Int
    let c, cZh, q, qZh, a, aZh: String
    /// The site's automatic question status uses these keys directly.
    let wordIDs: [String]
    let clipURL: URL?
    /// Absolute seconds in the original video. Older decks only have a watch link.
    private(set) var clipStart: TimeInterval? = nil
    private(set) var clipEnd: TimeInterval? = nil
}

struct StudyWord: Codable, Identifiable, Hashable {
    let id: String
    let display, meaning, label: String
    let count: Int
    let questionIDs: [Int]
}
