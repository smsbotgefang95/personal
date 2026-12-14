import Foundation

// Intercept the entire session. Neither the real site nor Keychain is used.
private final class NotesStub: URLProtocol {
    struct Reply {
        let code, path, method: String
        let role: String?
        let status: Int
        let data: Data
        var expected: [String: String]?
    }

    private static let lock = NSLock()
    private static var queue: [Reply] = []
    static func enqueue(_ next: Reply) { lock.withLock { queue.append(next) } }
    static func checkDone() { lock.withLock { precondition(queue.isEmpty, "Missing note request") } }
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let reply = Self.lock.withLock { Self.queue.removeFirst() }
        precondition(request.url?.absoluteString == "https://personal.homehomehooray.com/api/traveling" + reply.path)
        precondition(request.httpMethod == reply.method)
        precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer " + reply.code)
        if reply.method == "POST" {
            var body = request.httpBody ?? Data()
            if let stream = request.httpBodyStream {
                stream.open()
                defer { stream.close() }
                var buffer = [UInt8](repeating: 0, count: 4096)
                while true {
                    let count = stream.read(&buffer, maxLength: buffer.count)
                    precondition(count >= 0)
                    if count == 0 { break }
                    body.append(buffer, count: count)
                }
            }
            if let expected = reply.expected {
                let fields = try! JSONDecoder().decode([String: String].self, from: body)
                precondition(fields == expected)
            } else {
                precondition(!body.isEmpty && !String(decoding: body, as: UTF8.self).contains("PRIVATE"))
            }
        }
        if reply.status == 0 {
            client?.urlProtocol(self, didFailWithError: URLError(.timedOut))
            return
        }
        var headers = ["Content-Type": "application/json"]
        headers["X-Travel-Access"] = reply.role
        let response = HTTPURLResponse(url: request.url!, statusCode: reply.status,
                                       httpVersion: nil, headerFields: headers)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: reply.data)
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main
enum PrivateNotesTests {
    @MainActor
    static func main() async throws {
        let url = URL(fileURLWithPath: CommandLine.arguments[1])
        let trip = try TripStore.decode(Data(contentsOf: url))
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let cache = PlanCache(directory: directory)
        let notes = DayNotes(directory: directory)
        let a = trip.days[0].date, b = trip.days[1].date, c = trip.days[2].date
        let reader = String(repeating: "R", count: 43), editor = String(repeating: "E", count: 43)
        let owner = String(repeating: "O", count: 43)
        var savedKey: String?
        let credentials = SyncCredentials(load: { savedKey }, save: { savedKey = $0 }, clear: { savedKey = nil })
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [NotesStub.self]
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }
        func launch() -> TripSync { TripSync(cache: cache, session: session, credentials: credentials) }
        func shared(_ code: String, _ role: String, edited: Trip? = nil, post: Bool = false) {
            let encoder = JSONEncoder()
            encoder.dateEncodingStrategy = .iso8601
            let value = PublishedPlan(revision: edited == nil ? "A" : "B", updatedAt: .now, trip: edited ?? trip)
            NotesStub.enqueue(.init(code: code, path: "", method: post ? "POST" : "GET",
                                    role: role, status: 200, data: try! encoder.encode(value)))
        }
        func feed(_ current: [String: String], status: Int = 200, post: [String: String]? = nil) {
            NotesStub.enqueue(.init(code: owner, path: "/notes", method: post == nil ? "GET" : "POST",
                                    role: nil, status: status, data: try! JSONEncoder().encode(["notes": current]),
                                    expected: post))
        }
        func write(_ date: String, _ base: String, _ text: String) -> [String: String] {
            ["date": date, "base": base, "text": text]
        }
        try notes.save("PRIVATE offline", tripID: trip.id, date: a)
        try notes.save("PRIVATE existing", tripID: trip.id, date: b)
        var sync = launch()
        func read(_ date: String) -> String { try! sync.readNote(date: date) }
        for (code, role) in [(reader, "read"), (editor, "edit")] {
            shared(code, role)
            await sync.refresh(pairingCode: code)
            await sync.refreshNotes()
            precondition(!sync.canSyncNotes && read(a) == "PRIVATE offline")
        }

        var remote = [b: "PRIVATE other", c: "PRIVATE website"]
        shared(owner, "owner")
        feed(remote)
        remote[a] = read(a)
        feed(remote, post: write(a, "", read(a)))
        await sync.refresh(pairingCode: owner)
        precondition(sync.canSyncNotes && sync.canEdit && sync.notesPending && sync.notesFailure == nil)
        precondition(read(b) == "PRIVATE existing" && read(c) == "PRIVATE website")
        precondition(sync.noteConflicts == [.init(date: b, local: read(b), remote: "PRIVATE other")])
        sync = launch()
        precondition(sync.noteConflicts.count == 1)
        shared(owner, "owner")
        feed(remote)
        await sync.resolveNote(sync.noteConflicts[0], preferLocal: false)
        precondition(read(b) == "PRIVATE other" && !sync.notesPending)

        // A private edit must not enter a shared POST or the public plan cache.
        var changed = trip
        changed.days[0].note = "shared"
        try sync.save(changed)
        shared(owner, "owner", edited: changed, post: true)
        feed(remote)
        await sync.refresh()
        let cacheText = try String(contentsOf: directory.appending(path: "italy-2027-published.json"), encoding: .utf8)
        precondition(!cacheText.contains("PRIVATE") && sync.canSyncNotes && !sync.pending)

        sync.editing = true
        try sync.saveNote("PRIVATE revised", date: a)
        await sync.refreshNotes()
        await sync.refresh()
        sync.editing = false
        feed([:], status: 0)
        await sync.refreshNotes()
        precondition(sync.notesFailure != nil && sync.notesPending)
        sync = launch()
        precondition(sync.notesPending && read(a) == "PRIVATE revised")
        shared(owner, "owner", edited: changed)
        feed(remote)
        feed([:], status: 0, post: write(a, "PRIVATE offline", "PRIVATE revised"))
        await sync.refresh()
        // Lost acknowledgment: undo to the original text before reconnecting.
        try sync.saveNote("PRIVATE offline", date: a)
        sync = launch()
        precondition(sync.notesPending)
        shared(owner, "owner", edited: changed)
        feed(remote.merging([a: "PRIVATE revised"]) { _, new in new })
        feed(remote, post: write(a, "PRIVATE revised", "PRIVATE offline"))
        await sync.refresh()
        precondition(!sync.notesPending && sync.notesFailure == nil)

        // Competing deletion, followed by another write during confirmation.
        try sync.saveNote("", date: b)
        remote[b] = "PRIVATE changed"
        feed(remote)
        await sync.refreshNotes()
        let review = sync.noteConflicts[0]
        precondition(review.local == "" && review.remote == "PRIVATE changed")
        feed(remote)
        remote[b] = "PRIVATE newer"
        feed(remote, status: 409, post: write(b, "PRIVATE changed", ""))
        await sync.resolveNote(review, preferLocal: true)
        precondition(sync.noteConflicts[0].remote == "PRIVATE newer" && read(b) == "")
        feed(remote)
        remote[b] = nil
        feed(remote, post: write(b, "PRIVATE newer", ""))
        await sync.resolveNote(sync.noteConflicts[0], preferLocal: true)
        precondition(!sync.notesPending && read(b) == "")
        remote[c] = nil
        feed(remote)
        await sync.refreshNotes()
        precondition(read(c) == "")

        // A long preexisting file cannot be truncated or replaced automatically.
        let large = String(repeating: "语", count: 6000)
        try notes.save(large, tripID: trip.id, date: c)
        feed(remote)
        await sync.refreshNotes()
        precondition(read(c) == large && sync.notesFailure != nil && sync.notesPending)
        do { try sync.saveNote(owner, date: b); fatalError("Pasted code was saved") } catch {}
        shared(editor, "edit", edited: changed)
        await sync.refresh(pairingCode: editor)
        await sync.refreshNotes()
        precondition(!sync.canSyncNotes && !sync.notesPending)
        sync.disconnect()
        sync = launch()
        precondition(savedKey == nil && read(c) == large && read(a) == "PRIVATE offline")
        NotesStub.checkDone()
        print("Owner-only private notes passed migration, retries, deletion, review and disconnect checks.")
    }
}
