import Foundation

// Catch every request, including unexpected retries. A paused request stays
// in flight until the test cancels its task, as on background expiration.
private final class BackgroundStub: URLProtocol {
    enum Reply {
        case http(Int, Data)
        case offline
        case pause
    }
    struct Exchange {
        let path: String
        let role: String
        let reply: Reply
        let verifyPost: ((Data) -> Void)?
    }

    static let code = String(repeating: "B", count: 43)
    private static let lock = NSLock()
    private static var queue: [Exchange] = []
    private static var paused = false
    static func enqueue(_ exchange: Exchange) { lock.withLock { queue.append(exchange) } }
    static func checkDone() { lock.withLock { precondition(queue.isEmpty, "Missing background request") } }
    static func waitForPost() async throws {
        for _ in 0..<500 {
            if lock.withLock({ paused }) {
                lock.withLock { paused = false }
                return
            }
            try await Task.sleep(for: .milliseconds(10))
        }
        fatalError("Background upload did not start")
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let exchange = Self.lock.withLock {
            precondition(!Self.queue.isEmpty, "Unexpected request during background sync")
            return Self.queue.removeFirst()
        }
        precondition(request.url?.path == "/api/traveling" + exchange.path)
        precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer " + Self.code)
        precondition(request.httpMethod == (exchange.verifyPost == nil ? "GET" : "POST"))
        if let verify = exchange.verifyPost {
            var data = request.httpBody ?? Data()
            if let stream = request.httpBodyStream {
                stream.open()
                defer { stream.close() }
                var buffer = [UInt8](repeating: 0, count: 4096)
                while true {
                    let count = stream.read(&buffer, maxLength: buffer.count)
                    precondition(count >= 0)
                    if count == 0 { break }
                    data.append(buffer, count: count)
                }
            }
            verify(data)
        }
        switch exchange.reply {
        case .pause:
            Self.lock.withLock { Self.paused = true }
        case .offline:
            client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
        case let .http(status, body):
            let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil,
                                           headerFields: ["X-Travel-Access": exchange.role])!
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: body)
            client?.urlProtocolDidFinishLoading(self)
        }
    }
}

@main
enum BackgroundSyncTests {
    @MainActor
    static func main() async throws {
        let file = URL(fileURLWithPath: CommandLine.arguments[1])
        let base = try TripStore.decode(Data(contentsOf: file))
        let a = base.days[0].date, b = base.days[1].date
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let cache = PlanCache(directory: directory)
        let notes = DayNotes(directory: directory)
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [BackgroundStub.self]
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }
        var unlocked = true, optedIn = false, firstUnlock = true
        var code: String?
        let credentials = SyncCredentials(load: {
            guard unlocked || (optedIn && firstUnlock) else { throw CocoaError(.fileReadNoPermission) }
            return code
        }, save: { code = $0 }, clear: { code = nil },
           allowsLockedSync: { optedIn }, setLockedSync: { optedIn = $0 })
        func launch() -> TripSync {
            TripSync(cache: cache, session: session, credentials: credentials,
                     protectedDataAvailable: { unlocked })
        }
        func expect(_ sync: TripSync, _ success: Bool, line: UInt = #line) async {
            let result = await sync.backgroundRefresh()
            precondition(result == success, "Unexpected background result at line \(line)")
            BackgroundStub.checkDone()
        }
        func cancelUpload(_ sync: TripSync) async throws {
            let pass = Task { await sync.backgroundRefresh() }
            try await BackgroundStub.waitForPost()
            precondition(sync.busy)
            await expect(sync, false) // A second launch cannot submit the same edit.
            pass.cancel()
            let result = await pass.value
            precondition(!result && !sync.busy)
        }
        func shared(_ trip: Trip, _ revision: String, uploading: TravelUpdate? = nil,
                    reply: BackgroundStub.Reply? = nil, role: String = "owner") {
            let encoder = JSONEncoder()
            encoder.dateEncodingStrategy = .iso8601
            let plan = PublishedPlan(revision: revision, updatedAt: .now, trip: trip)
            let response = reply ?? .http(200, try! encoder.encode(plan))
            let verify: ((Data) -> Void)? = uploading.map { expected in
                { data in
                    let actual = try! JSONSerialization.jsonObject(with: data) as! NSDictionary
                    let wanted = try! JSONSerialization.jsonObject(with: encoder.encode(expected)) as! NSDictionary
                    precondition(actual == wanted && !String(decoding: data, as: UTF8.self).contains("PRIVATE"))
                }
            }
            BackgroundStub.enqueue(.init(path: "", role: role, reply: response, verifyPost: verify))
        }
        func feed(_ current: [String: String], posting: [String: String]? = nil,
                  reply: BackgroundStub.Reply? = nil) {
            let response = reply ?? .http(200, try! JSONEncoder().encode(["notes": current]))
            let verify: ((Data) -> Void)? = posting.map { expected in
                { data in
                    let fields = try! JSONDecoder().decode([String: String].self, from: data)
                    precondition(fields == expected)
                }
            }
            BackgroundStub.enqueue(.init(path: "/notes", role: "owner", reply: response, verifyPost: verify))
        }

        var sync = launch()
        await expect(sync, false) // Never paired.
        code = BackgroundStub.code
        var draft = base
        draft.days[0].note = "Shared edit saved before suspension"
        try cache.save(PublishedPlan(revision: "A", updatedAt: .now, trip: base,
                                     pending: draft, canEdit: true, canSyncNotes: true))
        let local = "PRIVATE on phone", incoming = "PRIVATE on website"
        try notes.save(local, tripID: base.id, date: a)
        unlocked = false
        sync = launch()
        await expect(sync, false)
        let locked = try cache.load()
        precondition(locked?.pending == draft && locked?.attempted == nil)

        // Retry on the same instance. Downloading over this cache would lose
        // the unsent shared edit and the outgoing private note.
        unlocked = true
        let first = TravelUpdate(baseRevision: "A", baseTrip: base, trip: draft, preferLocal: nil)
        let both = [a: local, b: incoming]
        shared(draft, "B", uploading: first)
        feed([b: incoming])
        feed(both, posting: ["date": a, "base": "", "text": local])
        await expect(sync, true)
        let imported = try sync.readNote(date: b)
        precondition(sync.canSyncNotes && imported == incoming && !sync.notesPending)
        precondition(sync.itinerary == draft && !sync.pending && sync.published?.revision == "B")

        sync.editing = true
        await expect(sync, false)
        sync.editing = false
        unlocked = false
        await expect(sync, false)
        unlocked = true
        let expired = Task { await sync.backgroundRefresh() }
        expired.cancel()
        let expiredResult = await expired.value
        precondition(!expiredResult)
        shared(draft, "B", reply: .offline)
        await expect(sync, false)
        shared(draft, "B")
        feed([:], reply: .offline)
        await expect(sync, false)
        shared(draft, "B")
        feed(both)
        await expect(sync, true)

        let uncertain = "PRIVATE upload in flight"
        try sync.saveNote(uncertain, date: a)
        shared(draft, "B")
        feed(both)
        feed([:], posting: ["date": a, "base": local, "text": uncertain], reply: .pause)
        try await cancelUpload(sync)
        let history = try notes.history()
        precondition(sync.notesPending && history[a]?.attempted == uncertain)
        sync = launch()
        let retained = try sync.readNote(date: a)
        precondition(sync.notesPending && retained == uncertain)
        // Undo after expiration. The server may already have applied the POST.
        try sync.saveNote(local, date: a)
        shared(draft, "B")
        feed([a: uncertain, b: incoming])
        feed(both, posting: ["date": a, "base": uncertain, "text": local])
        await expect(sync, true)

        var edit = draft
        edit.days[1].note = "Shared upload in flight"
        try sync.save(edit)
        let update = TravelUpdate(baseRevision: "B", baseTrip: draft, trip: edit, preferLocal: nil)
        shared(edit, "C", uploading: update, reply: .pause)
        try await cancelUpload(sync)
        let queued = try cache.load()
        precondition(queued?.pending == edit && queued?.attempted == edit)
        sync = launch()
        try sync.save(draft)
        let undo = TravelUpdate(baseRevision: "B", baseTrip: draft, trip: draft,
                                preferLocal: nil, previousTrip: edit)
        shared(draft, "D", uploading: undo)
        feed(both)
        await expect(sync, true)
        precondition(!sync.pending && sync.published?.attempted == nil)

        try sync.saveNote("PRIVATE competing edit", date: a)
        shared(draft, "D")
        feed([a: "PRIVATE newer", b: incoming])
        await expect(sync, false)
        precondition(sync.noteConflicts.count == 1 && sync.notesPending)
        feed([a: "PRIVATE newer", b: incoming])
        await sync.resolveNote(sync.noteConflicts[0], preferLocal: false)
        precondition(sync.noteConflicts.isEmpty && !sync.notesPending)
        try sync.save(edit)
        let conflict = Data(#"{"revision":"E","conflicts":["Day note"]}"#.utf8)
        let post = TravelUpdate(baseRevision: "D", baseTrip: draft, trip: edit, preferLocal: nil)
        shared(edit, "E", uploading: post, reply: .http(409, conflict))
        await expect(sync, false)
        precondition(sync.conflict?.revision == "E" && sync.pending)
        sync = launch()
        shared(edit, "E", uploading: post, reply: .http(401, Data()))
        await expect(sync, false)
        precondition(sync.needsCode && sync.pending)
        await expect(sync, false)
        sync.disconnect()
        await expect(sync, false)
        precondition(code == nil && !sync.paired)

        // After-first-unlock access is opt-in, persists on a cold launch,
        // and must not authorize a sync before the first unlock after boot.
        code = BackgroundStub.code
        sync = launch()
        shared(draft, "D")
        feed([a: "PRIVATE newer", b: incoming])
        await expect(sync, true)
        try sync.setSyncWhileLocked(true)
        precondition(optedIn && sync.syncWhileLocked)
        unlocked = false
        firstUnlock = false
        sync = launch()
        await expect(sync, false)
        firstUnlock = true
        sync = launch()
        shared(draft, "D")
        feed([a: "PRIVATE newer", b: "PRIVATE while locked"])
        await expect(sync, true)
        let whileLocked = try sync.readNote(date: b)
        precondition(sync.syncWhileLocked && whileLocked == "PRIVATE while locked")
        unlocked = true
        sync.disconnect()
        precondition(!optedIn && !sync.syncWhileLocked && code == nil)
        await expect(launch(), false)
        print("Background sync passed lock, concurrency, expiration, retry, note and conflict checks.")
    }
}
