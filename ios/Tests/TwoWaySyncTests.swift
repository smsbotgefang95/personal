import Foundation

// A scripted session accepts only the expected requests. Real URL loading and
// Keychain access are never needed, even for offline and rotated-code paths.
private final class SyncStub: URLProtocol {
    struct Exchange {
        let method: String
        let code: String
        let status: Int
        let role: String?
        let body: Data
        var verify: ((Data) -> Void)?
    }

    private static let lock = NSLock()
    private static var queue: [Exchange] = []
    static func enqueue(_ exchange: Exchange) { lock.withLock { queue.append(exchange) } }
    static func checkDone() { lock.withLock { precondition(queue.isEmpty, "Missing sync request") } }
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let next = Self.lock.withLock { Self.queue.removeFirst() }
        precondition(request.url?.absoluteString == "https://personal.homehomehooray.com/api/traveling")
        precondition(request.httpMethod == next.method)
        precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer " + next.code)
        if let verify = next.verify {
            precondition(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
            if let data = request.httpBody {
                verify(data)
            } else {
                let stream = request.httpBodyStream!
                stream.open()
                defer { stream.close() }
                var data = Data(), buffer = [UInt8](repeating: 0, count: 4096)
                while true {
                    let n = stream.read(&buffer, maxLength: buffer.count)
                    precondition(n >= 0)
                    if n == 0 { break }
                    data.append(buffer, count: n)
                }
                verify(data)
            }
        }
        if next.status <= 0 {
            client?.urlProtocol(self, didFailWithError: URLError(next.status == 0 ? .notConnectedToInternet : .timedOut))
            return
        }
        var headers = ["Content-Type": "application/json"]
        headers["X-Travel-Access"] = next.role
        let response = HTTPURLResponse(url: request.url!, statusCode: next.status,
                                       httpVersion: nil, headerFields: headers)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: next.body)
        client?.urlProtocolDidFinishLoading(self)
    }
}

private struct Upload: Decodable {
    let baseRevision: String
    let baseTrip, trip: Trip
    let preferLocal: Bool?
    let previousTrip: Trip?
}

@main
enum TwoWaySyncTests {
    @MainActor
    static func main() async throws {
        let path = URL(fileURLWithPath: CommandLine.arguments[1])
        let base = try TripStore.decode(Data(contentsOf: path))
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [SyncStub.self]
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }
        for choice in [true, false] {
            try await exercise(session: session, base: base, choosePhone: choice)
        }
        print("Two-way sync passed offline for both conflict choices, retries, rotation and private notes.")
    }

    @MainActor
    static func exercise(session: URLSession, base: Trip, choosePhone: Bool) async throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let cache = PlanCache(directory: directory)
        let notes = DayNotes(directory: directory)
        let date = base.days[0].date
        try notes.save("Private phone text", tripID: base.id, date: date)
        let reader = String(repeating: "R", count: 43)
        let editor = String(repeating: "E", count: 43)
        let rotated = String(repeating: "N", count: 43)
        var stored: String?
        let credentials = SyncCredentials(load: { stored }, save: { stored = $0 }, clear: { stored = nil })
        func launch() -> TripSync { TripSync(cache: cache, session: session, credentials: credentials) }
        var sync = launch()

        var phone = base
        phone.days[0].note = "Phone shared edit"
        phone.days[1].subheading = "Later offline edit"
        var website = base
        website.days[0].note = "Website edit"
        website.days[2].note = "Website only"
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        func envelope(_ trip: Trip, _ revision: String) -> Data {
            try! encoder.encode(PublishedPlan(revision: revision, updatedAt: Date(), trip: trip))
        }
        func get(_ code: String, _ role: String, _ trip: Trip, _ revision: String) {
            SyncStub.enqueue(.init(method: "GET", code: code, status: 200, role: role, body: envelope(trip, revision)))
        }
        func post(_ code: String, _ status: Int, _ revision: String, choice: Bool? = nil, reply: Data = Data()) {
            SyncStub.enqueue(.init(method: "POST", code: code, status: status, role: "edit", body: reply) { data in
                let update = try! JSONDecoder().decode(Upload.self, from: data)
                precondition(update.baseRevision == revision && update.preferLocal == choice)
                precondition(update.baseTrip == base && update.trip == phone)
                precondition(data.range(of: Data("Private phone text".utf8)) == nil)
            })
        }
        func conflict(_ revision: String) -> Data {
            Data(#"{"revision":"\#(revision)","conflicts":["Day note"]}"#.utf8)
        }

        get(reader, "read", base, "A")
        await sync.refresh(pairingCode: reader)
        precondition(sync.paired && !sync.canEdit && sync.itinerary == base)
        do { try sync.save(phone); fatalError("Read-only save succeeded") } catch {}
        precondition(!sync.pending && sync.itinerary == base)
        get(editor, "edit", base, "A")
        await sync.refresh(pairingCode: editor)
        precondition(sync.canEdit && stored == editor)
        var first = phone
        first.days[0].note = editor
        do { try sync.save(first); fatalError("Pasted credential accepted") } catch {}
        first = base
        first.days[0].note = phone.days[0].note
        try sync.save(first)
        try sync.save(phone)
        post(editor, 0, "A")
        await sync.refresh()
        precondition(sync.failure != nil && sync.pending)
        sync = launch()
        precondition(sync.pending && sync.canEdit && sync.itinerary == phone && sync.published?.trip == base)

        post(editor, 401, "A")
        await sync.refresh()
        precondition(sync.needsCode && sync.pending)
        await sync.refresh(pairingCode: "malformed")
        get(reader, "read", website, "B")
        await sync.refresh(pairingCode: reader)
        precondition(stored == editor && sync.itinerary == phone && sync.pending)
        get(rotated, "edit", website, "B")
        post(rotated, 409, "A", reply: conflict("B"))
        await sync.refresh(pairingCode: rotated)
        precondition(stored == rotated && !sync.needsCode && sync.conflict?.revision == "B")
        precondition(sync.pending && sync.itinerary == phone)
        post(rotated, 409, "B", choice: choosePhone, reply: conflict("C"))
        await sync.refresh(preferLocal: choosePhone)
        precondition(sync.conflict?.revision == "C" && sync.pending)
        var merged = website
        if choosePhone { merged.days[0].note = phone.days[0].note }
        merged.days[1].subheading = phone.days[1].subheading
        post(rotated, 200, "C", choice: choosePhone, reply: envelope(merged, "D"))
        await sync.refresh(preferLocal: choosePhone)
        precondition(!sync.pending && sync.conflict == nil && sync.failure == nil && sync.itinerary == merged)
        sync = launch()
        precondition(!sync.pending && sync.itinerary == merged && sync.canEdit)
        merged.days[3].note = "New website edit"
        get(rotated, "edit", merged, "E")
        await sync.refresh()
        precondition(sync.itinerary == merged && sync.published?.revision == "E")
        // The application can be terminated after sending a change but before
        // reading its acknowledgment. An undo must survive another cold start.
        var unsent = merged
        unsent.days[2].note = "Uncertain save"
        try sync.save(unsent)
        SyncStub.enqueue(.init(method: "POST", code: rotated, status: -1, role: nil, body: Data()))
        await sync.refresh()
        sync = launch()
        precondition(sync.pending && sync.published?.attempted == unsent)
        try sync.save(merged)
        sync = launch()
        precondition(sync.pending && sync.itinerary == merged)
        SyncStub.enqueue(.init(method: "POST", code: rotated, status: 200, role: nil, body: envelope(merged, "F")) { data in
            let update = try! JSONDecoder().decode(Upload.self, from: data)
            precondition(update.previousTrip == unsent && update.trip == merged && update.baseTrip == merged)
        })
        await sync.refresh()
        precondition(!sync.pending && sync.published?.attempted == nil && sync.published?.revision == "F")
        sync.disconnect()
        let cached = try cache.load()
        let privateNote = try notes.read(tripID: base.id, date: date)
        precondition(stored == nil && cached == nil && privateNote == "Private phone text")
        SyncStub.checkDone()
    }
}
