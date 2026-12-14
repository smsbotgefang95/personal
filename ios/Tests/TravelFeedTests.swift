import Foundation

// Intercept every request in this session. Each synthetic key selects a response,
// so a malformed code reaching the network layer also fails the test.
private final class FeedStub: URLProtocol {
    static func code(_ status: Int) -> String {
        "key_-\(status)" + String(repeating: "A", count: 35)
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        precondition(request.httpMethod == "GET" && request.httpBody == nil)
        precondition(request.url?.absoluteString == "https://personal.homehomehooray.com/api/traveling")
        let bearer = request.value(forHTTPHeaderField: "Authorization")
        guard let status = [200, 401, 403, 404, 503].first(where: { bearer == "Bearer " + Self.code($0) }) else {
            fatalError("Missing or unexpected bearer code")
        }
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil,
                                       headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        if status == 200 {
            let trip = try! String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
            let body = """
            {"revision":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","updatedAt":"2026-12-14T12:00:00Z","trip":\(trip)}
            """
            client?.urlProtocol(self, didLoad: Data(body.utf8))
        }
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main
enum TravelFeedTests {
    static func main() async throws {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [FeedStub.self]
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }
        let plan = try await TravelFeed.download(code: FeedStub.code(200), session: session)
        precondition(plan.canEdit == false, "A legacy read code must stay read-only")
        precondition(plan.trip.id == "italy-2027" && plan.trip.days.count == 12)

        for (code, message) in [(FeedStub.code(401), "iPhone code"), (FeedStub.code(403), "iPhone code"),
                                (FeedStub.code(404), "Publish"), (FeedStub.code(503), "unavailable"),
                                ("short", "iPhone code"), (String(repeating: "!", count: 43), "iPhone code")] {
            do {
                _ = try await TravelFeed.download(code: code, session: session)
                fatalError("Accepted an invalid code or failed response")
            } catch {
                precondition(error.localizedDescription.contains(message))
            }
        }
        print("Travel feed request, response decoding and failure cases passed offline.")
    }
}
