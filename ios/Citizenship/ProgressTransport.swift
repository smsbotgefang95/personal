import Foundation

enum StudyStatus: String, Codable, CaseIterable {
    case tolearn, learning, review, learned
}

struct VocabularyEdits: Codable {
    let labels: [String: String]
    let meanings: [String: String]
}

// An absent key inherits the deck's preset. An explicit "auto" clears it.
struct WordMark: Codable, Equatable {
    let status: StudyStatus?

    init(_ status: StudyStatus?) { self.status = status }

    init(from decoder: Decoder) throws {
        let value = try decoder.singleValueContainer()
        status = try value.decode(String.self) == "auto" ? nil : value.decode(StudyStatus.self)
    }

    func encode(to encoder: Encoder) throws {
        var value = encoder.singleValueContainer()
        try value.encode(status?.rawValue ?? "auto")
    }
}

struct WordChange: Codable, Equatable {
    var base: WordMark?
    var value: WordMark
}

protocol ProgressTransporting {
    func download() async throws -> [Int: StudyStatus]
    func save(_ id: Int, status: StudyStatus?) async throws -> [Int: StudyStatus]
    func downloadWords() async throws -> [String: WordMark]
    func saveWords(_ changes: [String: WordChange]) async throws -> [String: WordMark]
    func vocabulary() async throws -> VocabularyEdits
}

private final class ProgressRedirectBlocker: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct ProgressTransport: ProgressTransporting {
    private struct Snapshot: Decodable {
        let progress: [Int: StudyStatus]
    }

    private struct Receipt: Decodable {
        let ok: Bool
        let payload: Snapshot
    }

    private struct WordSnapshot: Decodable {
        let progress: [String: WordMark]
    }

    private struct WordReceipt: Decodable {
        let ok: Bool
        let progress: [String: WordMark]
        let conflicts: Set<String>
    }

    private let root = URL(string: "https://personal.homehomehooray.com/api/")!
    private var questions: URL { root.appending(path: "citizenship/question-progress") }
    private var words: URL { root.appending(path: "citizenship/word-progress") }
    private let session: URLSession

    init(session: URLSession = URLSession(configuration: .ephemeral)) {
        self.session = session
    }

    func download() async throws -> [Int: StudyStatus] {
        try await send(URLRequest(url: questions), as: Snapshot.self).progress
    }

    // IDs match the website's zero-based keys. A missing key means automatic grading.
    func save(_ id: Int, status: StudyStatus?) async throws -> [Int: StudyStatus] {
        guard (0..<100).contains(id) else { throw URLError(.badURL) }
        var request = URLRequest(url: questions.appending(path: String(id)))
        if let status {
            request.httpMethod = "PUT"
            request.httpBody = try JSONEncoder().encode(["status": status])
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        } else {
            request.httpMethod = "DELETE"
        }
        let receipt = try await send(request, as: Receipt.self)
        guard receipt.ok, receipt.payload.progress[id] == status else { throw URLError(.badServerResponse) }
        return receipt.payload.progress
    }

    func vocabulary() async throws -> VocabularyEdits {
        try await send(URLRequest(url: root.appending(path: "vocabulary-overrides")), as: VocabularyEdits.self)
    }

    func downloadWords() async throws -> [String: WordMark] {
        try await send(URLRequest(url: words), as: WordSnapshot.self).progress
    }

    func saveWords(_ changes: [String: WordChange]) async throws -> [String: WordMark] {
        var request = URLRequest(url: words)
        request.httpMethod = "POST"
        request.httpBody = try JSONEncoder().encode(["changes": changes])
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let reply = try await send(request, as: WordReceipt.self)
        // Only accept a write receipt when every submitted key was acknowledged
        // with the requested value or identified as a concurrent edit.
        let rejected = changes.keys.filter { reply.progress[$0] != changes[$0]?.value }
        guard reply.ok, reply.conflicts == Set(rejected),
              rejected.allSatisfy({ reply.progress[$0] != changes[$0]?.base }) else {
            throw URLError(.badServerResponse)
        }
        return reply.progress
    }

    private func send<T: Decodable>(_ original: URLRequest, as type: T.Type) async throws -> T {
        try Task.checkCancellation()
        var request = original
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 15
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await session.data(for: request, delegate: ProgressRedirectBlocker())
        try Task.checkCancellation()
        guard let http = response as? HTTPURLResponse, http.statusCode == 200, http.url == request.url else {
            throw URLError(.badServerResponse)
        }
        return try JSONDecoder().decode(type, from: data)
    }
}
