import Foundation
import Security

enum TrackerError: LocalizedError {
    case invalidKey, keychain, invalidResponse, unavailable, missingAPI, invalidTask

    var errorDescription: String? {
        switch self {
        case .invalidKey: "Check your Time Analysis admin key and reconnect."
        case .keychain: "Couldn’t access Keychain. Unlock your device and try again."
        case .invalidResponse: "Couldn’t read the timer from Time Analysis. Refresh to try again."
        case .unavailable: "Can’t reach Time Analysis. Check your connection and refresh."
        case .missingAPI: "The tracker service isn’t available on the website yet."
        case .invalidTask: "That activity may have changed. Refresh to see the latest list."
        }
    }
}

enum TrackerReply {
    case unchanged
    case snapshot(TrackerSnapshot, etag: String?)
}

#if os(macOS)
enum AddTaskError: LocalizedError {
    case missingName, longName, missingList, duplicate, unconfirmed

    var errorDescription: String? {
        switch self {
        case .missingName: "Enter a task name."
        case .longName: "Shorten the task name to 240 characters or fewer."
        case .missingList: "Choose an available list."
        case .duplicate: "This task already exists in this list. Choose a different name or list."
        case .unconfirmed: "Couldn’t confirm the save. Refresh and check for the task before trying again."
        }
    }
}
#endif

protocol TrackerTransporting: Sendable {
    func send(key: String, etag: String?, command: TrackerCommand?) async throws -> TrackerReply
    func history(key: String, date: Date, command: HistoryCommand?) async throws -> HistoryDay
    #if os(macOS)
    func createTask(key: String, task: TrackerTask, revision: String) async throws -> String
    #endif
}

// Never forward the private header to a redirect destination.
private final class TrackerRedirectBlocker: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct TrackerTransport: TrackerTransporting {
    private let session: URLSession
    private let endpoint: URL

    init(session: URLSession? = nil, endpoint: URL = URL(string: "https://personal.homehomehooray.com/api/time-entries/tracker")!) {
        self.endpoint = endpoint
        let configuration = URLSessionConfiguration.ephemeral
        configuration.urlCache = nil
        configuration.urlCredentialStorage = nil
        configuration.httpCookieStorage = nil
        configuration.timeoutIntervalForResource = 25
        self.session = session ?? URLSession(configuration: configuration)
    }

    private func request(_ url: URL, key: String, etag: String? = nil,
                         body: Data?) async throws -> (Data, HTTPURLResponse) {
        try Task.checkCancellation()
        guard !key.isEmpty, key.utf8.allSatisfy({ (32...126).contains($0) }) else { throw TrackerError.invalidKey }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue(key, forHTTPHeaderField: "X-Time-Tracking-Admin-Key")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        if let body {
            request.httpMethod = "POST"
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        } else if let etag {
            request.setValue(etag, forHTTPHeaderField: "If-None-Match")
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request, delegate: TrackerRedirectBlocker())
        } catch {
            if Task.isCancelled { throw CancellationError() }
            throw TrackerError.unavailable
        }
        try Task.checkCancellation()
        guard let http = response as? HTTPURLResponse, http.url == url else { throw TrackerError.invalidResponse }
        if [401, 403].contains(http.statusCode) { throw TrackerError.invalidKey }
        return (data, http)
    }

    func registerPush(key: String, fields: [String: String]) async throws {
        let (_, response) = try await request(endpoint, key: key, body: JSONEncoder().encode(fields))
        guard response.statusCode == 200 else { throw TrackerError.unavailable }
    }

    #if os(macOS)
    // Use Time Analysis’s compact task merge. Never submit a copy of the running
    // timer, unrelated overrides, or historical intervals when creating a task.
    func createTask(key: String, task: TrackerTask, revision: String) async throws -> String {
        struct SavedTask: Decodable {
            let listId, taskName, dueDate: String?
            let privateTask: Bool?
        }
        struct Receipt: Decodable {
            struct Payload: Decodable {
                let trackerRevision: String
                let taskOverrides: [String: SavedTask]
            }
            let ok: Bool
            let payload: Payload
        }
        let due = task.dueDate ?? ""
        let fields: [String: Any] = [
            "listId": task.listId, "taskName": task.taskName, "privateTask": true,
            "status": "todo", "dueDate": due, "dueDateManaged": !due.isEmpty,
            "recurrence": "none", "updatedAt": Date().ISO8601Format()
        ]
        let body = try JSONSerialization.data(withJSONObject: [
            "appendEntriesOnly": true, "trackerRevision": revision,
            "entries": [], "taskOverrides": [task.id: fields]
        ] as [String: Any])
        let url = endpoint.deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("time-entries", isDirectory: false)
        let (data, http) = try await request(url, key: key, body: body)
        if http.statusCode == 422 { throw AddTaskError.duplicate }
        guard http.statusCode == 200, let receipt = try? JSONDecoder().decode(Receipt.self, from: data),
              receipt.ok, let saved = receipt.payload.taskOverrides[task.id],
              saved.privateTask == true, saved.taskName == task.taskName, saved.listId == task.listId,
              saved.dueDate == due, !receipt.payload.trackerRevision.isEmpty else { throw AddTaskError.unconfirmed }
        return receipt.payload.trackerRevision
    }
    #endif

    func history(key: String, date: Date, command: HistoryCommand?) async throws -> HistoryDay {
        var url = endpoint.appending(path: "history")
        if command == nil { url.append(queryItems: [URLQueryItem(name: "day", value: HistoryClock.key(date))]) }
        let (data, response) = try await request(url, key: key, body: command.map { try JSONEncoder().encode($0) })
        switch response.statusCode {
        case 200:
            return try HistoryDay.decode(data, for: date)
        case 409:
            throw HistoryError.conflict
        case 400, 422:
            struct Rejection: Decodable { let message: String }
            let reason = try? JSONDecoder().decode(Rejection.self, from: data)
            throw HistoryError.invalid(reason?.message ?? "Check the selected activity and times.")
        case 404, 405: throw HistoryError.invalid("History isn’t available on the server yet.")
        default: throw TrackerError.unavailable
        }
    }

    func send(key: String, etag: String?, command: TrackerCommand?) async throws -> TrackerReply {
        let (data, http) = try await request(endpoint, key: key, etag: etag,
                                             body: command.map { try JSONEncoder().encode($0) })
        switch http.statusCode {
        case 200, 409:
            guard command != nil || http.statusCode == 200 else { throw TrackerError.invalidResponse }
            let snapshot = try TrackerSnapshot.decode(data, conflict: http.statusCode == 409)
            return .snapshot(snapshot, etag: http.value(forHTTPHeaderField: "ETag"))
        case 304 where command == nil && etag != nil: return .unchanged
        case 404 where command == nil: throw TrackerError.missingAPI
        case 400, 404, 422: throw TrackerError.invalidTask
        case 500...599: throw TrackerError.unavailable
        default: throw TrackerError.invalidResponse
        }
    }
}

protocol TrackerCredentials {
    func read() throws -> String?
    func write(_ key: String) throws
    func remove() throws
}

struct TrackerKeychain: TrackerCredentials {
    var pushOnly = false
    private var query: [String: Any] {
        #if os(macOS)
        let service = "com.homehomehooray.personal.TimeTrackerMac.sync"
        #else
        let service = "com.homehomehooray.personal.TimeTracker.sync"
        #endif
        return [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: pushOnly ? "push-only" : "time-tracker"]
    }

    func read() throws -> String? {
        var request = query
        request[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data,
              let key = String(data: data, encoding: .utf8) else { throw TrackerError.keychain }
        return key
    }

    func write(_ key: String) throws {
        let attributes: [String: Any] = [
            kSecValueData as String: Data(key.utf8),
            kSecAttrAccessible as String: pushOnly ? kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly : kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        var item = query
        item.merge(attributes) { _, new in new }
        var status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        }
        guard status == errSecSuccess else { throw TrackerError.keychain }
    }

    func remove() throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw TrackerError.keychain }
    }
}
