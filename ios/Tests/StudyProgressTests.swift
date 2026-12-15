import Foundation

@MainActor
private final class MockProgressServer: ProgressTransporting {
    var questions: [Int: StudyStatus] = [0: .review, 99: .learned]
    var reads = 0
    var uploads: [Int] = []
    var offline = false
    var loseReply = false
    var failVocabulary = false
    var partialReceipts = false
    var onUpload: (() -> Void)?
    var words: [String: WordMark] = [:]
    var wordUploads: [[String: WordChange]] = []
    var wordReads = 0
    var failWords = false
    var loseWordReply = false
    var onWordUpload: (() -> Void)?

    func download() async throws -> [Int: StudyStatus] {
        reads += 1
        if offline { throw URLError(.notConnectedToInternet) }
        return questions
    }

    func save(_ id: Int, status: StudyStatus?) async throws -> [Int: StudyStatus] {
        uploads.append(id)
        questions[id] = status
        onUpload?()
        onUpload = nil
        if loseReply { throw URLError(.timedOut) }
        return partialReceipts ? questions.filter { $0.key == id } : questions
    }

    func vocabulary() async throws -> VocabularyEdits {
        if failVocabulary { throw URLError(.badServerResponse) }
        return VocabularyEdits(labels: ["law": "Law"], meanings: ["law": "法律"])
    }

    func downloadWords() async throws -> [String: WordMark] {
        wordReads += 1
        if failWords { throw URLError(.notConnectedToInternet) }
        return words
    }

    func saveWords(_ changes: [String: WordChange]) async throws -> [String: WordMark] {
        precondition(!failWords && wordReads > wordUploads.count && !changes.isEmpty)
        wordUploads.append(changes)
        onWordUpload?()
        onWordUpload = nil
        for (id, edit) in changes where edit.base == words[id] {
            words[id] = edit.value
        }
        if loseWordReply { throw URLError(.timedOut) }
        return words
    }
}

// Catch every request. Unexpected hosts and methods are test failures.
private final class ProgressStub: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let url = request.url!
        precondition(url.scheme == "https" && url.host == "personal.homehomehooray.com")
        precondition(request.value(forHTTPHeaderField: "Cache-Control") == "no-store")
        let body: String
        switch (request.httpMethod, url.path) {
        case ("GET", "/api/citizenship/question-progress"):
            body = #"{"progress":{"0":"learned","99":"review"},"updatedAt":null}"#
        case ("GET", "/api/vocabulary-overrides"):
            body = #"{"labels":{},"meanings":{"law":"法律"}}"#
        case ("GET", "/api/citizenship/word-progress"):
            body = #"{"progress":{"law":"auto","tax":"learned"},"updatedAt":null}"#
        case ("POST", "/api/citizenship/word-progress"):
            precondition(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
            let stream = request.httpBodyStream ?? InputStream(data: request.httpBody!)
            stream.open()
            defer { stream.close() }
            let payload = try! JSONSerialization.jsonObject(with: stream) as! [String: [String: [String: String]]]
            if payload["changes"]?["law"] != nil {
                precondition(payload == ["changes": ["law": ["base": "auto", "value": "learning"],
                                                     "tax": ["base": "learned", "value": "auto"],
                                                     "freedom": ["value": "review"]]])
                body = #"{"ok":true,"progress":{"law":"learning","tax":"auto","freedom":"learned"},"conflicts":["freedom"]}"#
            } else {
                body = #"{"ok":true,"progress":{},"conflicts":[]}"#
            }
        case ("PUT", "/api/citizenship/question-progress/0"):
            precondition(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
            let stream = request.httpBodyStream ?? InputStream(data: request.httpBody!)
            stream.open()
            defer { stream.close() }
            let payload = try! JSONSerialization.jsonObject(with: stream) as? [String: String]
            precondition(payload == ["status": "learning"])
            body = #"{"ok":true,"payload":{"progress":{"0":"learning"}}}"#
        case ("DELETE", "/api/citizenship/question-progress/99"):
            precondition(request.httpBody == nil)
            body = #"{"ok":true,"payload":{"progress":{}}}"#
        case ("PUT", "/api/citizenship/question-progress/3"):
            body = #"{"ok":true,"payload":{"progress":{"3":"learning"}}}"#
        case ("DELETE", "/api/citizenship/question-progress/2"):
            body = #"{"ok":false,"payload":{"progress":{}}}"#
        default: fatalError("Unexpected request")
        }
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil,
                                       headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main @MainActor
enum StudyProgressTests {
    static func main() async throws {
        try await checkTransport()
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        try await checkFilterCounts(url: directory.appending(path: "counts.json"))
        try await checkWordSync(url: directory.appending(path: "words.json"))
        let url = directory.appending(path: "progress.json")
        let server = MockProgressServer()
        let question = StudyQuestion(id: 0, c: "", cZh: "", q: "", qZh: "", a: "", aZh: "",
                                     wordIDs: ["law", "tax"], clipURL: nil)
        let word = StudyWord(id: "law", display: "law", meaning: "法", label: "政府", count: 1, questionIDs: [0])
        func launch() -> StudyProgress {
            let progress = StudyProgress(url: url, transport: server)
            progress.configure(defaultWords: ["law": "mastered"])
            return progress
        }

        var progress = launch()
        precondition(!progress.syncEnabled && progress.errorMessage == nil)
        precondition(progress.status(for: question) == .learning && progress.label(for: word) == "law")
        progress.setWord("tax", .review)
        precondition(progress.status(for: question) == .review)
        progress.setWord("tax", .learned)
        precondition(progress.status(for: question) == .learned)
        progress.clearWord("law")
        progress.setQuestion(0, .tolearn)
        progress.setQuestion(1, .learning)
        await progress.sync()
        precondition(server.reads == 0 && progress.status(for: question) == .tolearn)

        progress = launch()
        precondition(progress.wordOverride(for: "law") == nil && progress.wordStatus("tax") == .learned)
        precondition(progress.pendingCount == 2)
        progress.setSyncEnabled(true)
        await progress.sync()
        precondition(progress.conflicts == [0] && progress.remoteStatus(0) == .review)
        precondition(progress.override(for: 99) == .learned && server.uploads == [1])
        precondition(progress.lastSync != nil && progress.label(for: word) == "Law")
        progress = launch()
        precondition(progress.syncEnabled && progress.meaning(for: word) == "法律")
        progress.resolve(0, keepLocal: false)
        precondition(progress.status(for: question) == .review)
        server.offline = true
        progress.setQuestion(0, nil)
        await progress.sync()
        precondition(progress.errorMessage != nil && progress.pendingCount == 1)
        progress = launch()
        precondition(progress.override(for: 0) == nil && progress.status(for: question) == .learning)
        server.offline = false
        server.questions[0] = .learned
        await progress.sync()
        precondition(progress.conflicts == [0] && server.uploads == [1])
        progress.resolve(0, keepLocal: true)
        await progress.sync()
        precondition(server.questions[0] == nil && progress.pendingCount == 0 && progress.conflicts.isEmpty)

        server.loseReply = true
        progress.setQuestion(8, .learned)
        await progress.sync()
        precondition(progress.pendingCount == 1 && progress.errorMessage != nil)
        server.loseReply = false
        await progress.sync()
        precondition(progress.pendingCount == 0 && server.uploads == [1, 0, 8])
        progress.setQuestion(8, .review)
        progress.setQuestion(9, .learned)
        server.onUpload = {
            progress.setQuestion(8, .learning)
            server.questions[9] = .review
        }
        await progress.sync()
        precondition(progress.override(for: 8) == .learning && server.questions[8] == .review)
        precondition(progress.conflicts == [9] && server.questions[9] == .review)
        progress.resolve(9, keepLocal: true)
        server.failVocabulary = true
        await progress.sync()
        precondition(progress.pendingCount == 0 && server.questions[8] == .learning && server.questions[9] == .learned)
        precondition(progress.errorMessage != nil && progress.meaning(for: word) == "法律")
        server.failVocabulary = false
        server.partialReceipts = true
        progress.setQuestion(1, .learned)
        progress.setQuestion(99, nil)
        await progress.sync()
        precondition(progress.pendingCount == 0 && server.questions[99] == nil && progress.remoteStatus(8) == .learning)
        progress.setQuestion(2, .learned)
        progress.setQuestion(3, .learned)
        server.onUpload = { progress.setSyncEnabled(false) }
        await progress.sync()
        precondition(server.questions[2] == .learned && server.questions[3] == nil && !progress.isSyncing)
        progress.setSyncEnabled(true)
        await progress.sync()
        precondition(server.questions[3] == .learned && server.uploads.filter { $0 == 2 }.count == 1)
        progress.setSyncEnabled(false)
        let reads = server.reads
        progress.setQuestion(8, nil)
        await progress.sync()
        precondition(server.reads == reads && !launch().syncEnabled)

        let damaged = Data("invalid".utf8)
        try damaged.write(to: url)
        progress = launch()
        progress.setQuestion(0, .learned)
        let preserved = try Data(contentsOf: url)
        precondition(progress.errorMessage != nil && preserved == damaged)
        print("Study progress passed filter counts, offline persistence, word migration, sync, conflict, retry and HTTP checks.")
    }

    static func checkFilterCounts(url: URL) async throws {
        let deck = try StudyContent.load(from: URL(fileURLWithPath: "ios/Citizenship/Resources/citizenship.json"))
        let server = MockProgressServer()
        server.questions = [:]
        for id in 74..<95 { server.questions[id] = .learned }
        for id in 95..<97 { server.questions[id] = .review }
        for id in 97..<100 { server.questions[id] = .tolearn }
        func launch() -> StudyProgress {
            let progress = StudyProgress(url: url, transport: server)
            progress.configure(defaultWords: deck.defaultWordStatuses)
            return progress
        }
        var progress = launch()
        func check(learning: Int) {
            let groups = progress.questionGroups(deck.questions)
            precondition(groups[.all] == deck.questions && groups[.automatic].count == 74 - learning)
            precondition(groups[.marked(.learned)].count == 21 && groups[.marked(.tolearn)].count == 3)
            precondition(groups[.marked(.review)].map(\.id) == [95, 96])
            precondition(groups[.marked(.learning)].count == learning)
            let ids = StudyFilter.allCases.filter { $0 != .all }.flatMap { groups[$0].map(\.id) }
            precondition(ids.sorted() == Array(0..<100))
        }

        progress.setSyncEnabled(true)
        await progress.sync()
        progress.setSyncEnabled(false)
        check(learning: 0)
        let words = progress.wordGroups(deck.words)
        precondition(words[.automatic].count == 367 && words[.marked(.tolearn)].count == 5)
        precondition(server.wordUploads.isEmpty)

        // Q1 already derives Learning from words. Only a manual mark adds it to the filter.
        precondition(progress.status(for: deck.questions[0]) == .learning)
        progress.setQuestion(0, .learning)
        check(learning: 1)
        progress = launch()
        precondition(progress.pendingCount == 1 && progress.questionGroups(deck.questions)[.marked(.learning)].first?.id == 0)
        progress.setSyncEnabled(true)
        await progress.sync()
        progress.setSyncEnabled(false)
        precondition(server.questions[0] == .learning && progress.pendingCount == 0)

        progress.setQuestion(0, nil)
        progress.setWord("law", .review)
        progress = launch()
        precondition(progress.pendingCount == 1 && progress.status(for: deck.questions[0]) == .review)
        check(learning: 0)
        progress.setSyncEnabled(true)
        await progress.sync()
        precondition(server.questions[0] == nil && progress.pendingCount == 0 && server.uploads == [0, 0])
        check(learning: 0)
    }

    static func checkWordSync(url: URL) async throws {
        let deck = try StudyContent.load(from: URL(fileURLWithPath: "ios/Citizenship/Resources/citizenship.json"))
        let server = MockProgressServer()
        let law = deck.words.first { $0.id == "law" }!
        func launch() -> StudyProgress {
            let store = StudyProgress(url: url, transport: server)
            store.configure(defaultWords: deck.defaultWordStatuses)
            return store
        }
        // Version 1.0.1 layout, with synthetic local edits and no word sync metadata.
        let legacy = """
        {"syncEnabled":false,"lastSync":100,"remote":{"0":"review","99":"learned"},"pending":{},
         "words":{"tax":"tolearn","freedom":"review","land":"learning","amendment":"learned"},
         "automaticWords":["constitution"],"vocabulary":{"labels":{"law":"Law"},"meanings":{"law":"法律"}}}
        """
        try Data(legacy.utf8).write(to: url)
        var progress = launch()
        await progress.sync()
        precondition(server.wordReads == 0 && progress.pendingWordCount == 5 && progress.lastWordSync == nil)
        precondition(progress.wordOverride(for: "constitution") == nil && progress.meaning(for: law) == "法律")
        server.words = ["law": WordMark(nil), "tax": WordMark(.learned),
                        "freedom": WordMark(.learned), "land": WordMark(.learning)]
        server.failWords = true
        progress.setSyncEnabled(true)
        await progress.sync()
        precondition(progress.errorMessage != nil && progress.lastWordSync == nil && server.wordUploads.isEmpty)
        precondition((progress.lastSync?.timeIntervalSinceReferenceDate ?? 0) > 100 && progress.pendingCount == 0)
        server.failWords = false
        await progress.sync()
        precondition(server.wordUploads == [["constitution": WordChange(base: nil, value: WordMark(nil)),
                                              "amendment": WordChange(base: nil, value: WordMark(.learned))]])
        precondition(progress.lastWordSync != nil && progress.errorMessage == nil)
        precondition(progress.wordOverride(for: "law") == nil && progress.wordOverride(for: "tax") == .tolearn)
        precondition(progress.override(for: 0) == .review && progress.label(for: law) == "Law")
        progress = launch()
        precondition(progress.wordConflicts == ["freedom", "tax"] && progress.pendingWordCount == 2)
        precondition(progress.remoteWordStatus("tax") == .learned)
        progress.resolveWord("tax", keepLocal: false)
        progress.resolveWord("freedom", keepLocal: true)
        await progress.sync()
        precondition(progress.wordOverride(for: "tax") == .learned && progress.pendingWordCount == 0)
        precondition(server.wordUploads.last == ["freedom": WordChange(base: WordMark(.learned), value: WordMark(.review))])

        // A second phone tap and a simultaneous website edit affect different words.
        progress.setWord("law", .review)
        progress.clearWord("tax")
        server.onWordUpload = {
            progress.setWord("law", .learning)
            server.words["tax"] = WordMark(.learning)
        }
        await progress.sync()
        precondition(progress.wordOverride(for: "law") == .learning && server.words["law"] == WordMark(.review))
        precondition(progress.wordConflicts == ["tax"] && progress.pendingWordCount == 2)
        progress.resolveWord("tax", keepLocal: true)
        await progress.sync()
        precondition(server.words["law"] == WordMark(.learning) && server.words["tax"] == WordMark(nil))
        precondition(progress.pendingWordCount == 0 && progress.wordConflicts.isEmpty)

        server.loseWordReply = true
        progress.clearWord("land")
        await progress.sync()
        precondition(progress.pendingWordCount == 1 && progress.errorMessage != nil && server.words["land"] == WordMark(nil))
        let uploads = server.wordUploads.count
        progress = launch()
        server.loseWordReply = false
        server.offline = true // Question and vocabulary failures must not block word sync.
        server.failVocabulary = true
        server.words["government"] = WordMark(.review)
        await progress.sync()
        precondition(progress.errorMessage != nil && progress.pendingWordCount == 0 && server.wordUploads.count == uploads)
        precondition(progress.wordOverride(for: "government") == .review && progress.meaning(for: law) == "法律")
        let restored = launch()
        let groups = restored.wordGroups(deck.words)
        for filter in StudyFilter.allCases where filter != .all {
            let expected = deck.words.filter { word in
                let mark = server.words[word.id] ?? deck.defaultWordStatuses[word.id].flatMap(StudyStatus.init(rawValue:)).map(WordMark.init)
                return (mark?.status.map(StudyFilter.marked) ?? .automatic) == filter
            }
            precondition(groups[filter] == expected)
        }
        // A new edit should sync by itself without waiting for the foreground poll.
        server.offline = false
        server.failVocabulary = false
        restored.setWord("law", .learned)
        for _ in 0..<60 {
            if restored.pendingWordCount == 0 && !restored.isSyncing { break }
            try await Task.sleep(for: .milliseconds(50))
        }
        precondition(restored.pendingWordCount == 0 && server.words["law"] == WordMark(.learned))
        precondition(server.uploads.isEmpty && restored.errorMessage == nil)
    }

    static func checkTransport() async throws {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [ProgressStub.self]
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }
        let client = ProgressTransport(session: session)
        let snapshot = try await client.download()
        let vocabulary = try await client.vocabulary()
        precondition(snapshot == [0: .learned, 99: .review] && vocabulary.meanings["law"] == "法律")
        let words = try await client.downloadWords()
        precondition(words == ["law": WordMark(nil), "tax": WordMark(.learned)])
        let saved = try await client.saveWords([
            "law": WordChange(base: words["law"], value: WordMark(.learning)),
            "tax": WordChange(base: words["tax"], value: WordMark(nil)),
            "freedom": WordChange(base: nil, value: WordMark(.review))
        ])
        precondition(saved["tax"] == WordMark(nil) && saved["freedom"] == WordMark(.learned))
        do {
            _ = try await client.saveWords(["tax": WordChange(base: nil, value: WordMark(.review))])
            fatalError("Accepted an incomplete word receipt")
        } catch URLError.badServerResponse {}
        _ = try await client.save(0, status: .learning)
        _ = try await client.save(99, status: nil)
        do {
            _ = try await client.save(3, status: .learned)
            fatalError("Accepted a mismatched receipt")
        } catch URLError.badServerResponse {}
        do {
            _ = try await client.save(2, status: nil)
            fatalError("Accepted a failed DELETE")
        } catch URLError.badServerResponse {}
    }
}
