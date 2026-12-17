import Foundation
import Security
import CryptoKit

enum JournalError: String, Error {
    case storage, keychain, invalid, unauthorized, offline, response

    var message: String {
        switch self {
        case .keychain: return "Couldn’t use Keychain. Unlock this device and try again."
        case .unauthorized, .invalid: return "Check your Life Events device key and try again."
        case .offline: return "Can’t reach Life Events. Check your connection and try again."
        case .response: return "The journal service isn’t available right now. Try again later."
        case .storage: return "Couldn’t access local storage. No journal changes were made."
        }
    }
}

private struct DeviceKey {
    private var query: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.homehomehooray.personal.LifeEvents.sync",
            kSecAttrAccount as String: "device",
            kSecAttrSynchronizable as String: false
        ]
    }

    static func valid(_ value: String) -> Bool {
        value.utf8.count == 64 && value.utf8.allSatisfy { (48...57).contains($0) || (97...102).contains($0) }
    }

    func read() throws -> String? {
        var request = query
        request[kSecReturnData as String] = true
        var item: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let bytes = item as? Data,
              let value = String(data: bytes, encoding: .utf8), Self.valid(value) else {
            throw JournalError.keychain
        }
        return value
    }

    func save(_ value: String) throws {
        guard Self.valid(value) else { throw JournalError.invalid }
        var attributes: [String: Any] = [kSecValueData as String: Data(value.utf8)]
#if os(iOS)
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
#endif
        // Mac uses the user's local login Keychain, scoped to this signed app.
        let item = query.merging(attributes) { _, new in new }
        var status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        }
        guard status == errSecSuccess, try read() == value else { throw JournalError.keychain }
    }

    // The installation process can provision a per-device key without including
    // a credential in the app binary, the JS runtime, or command-line arguments.
    func importIfNeeded(from file: URL) throws -> String? {
        guard FileManager.default.fileExists(atPath: file.path) else { return try read() }
        let properties = try file.resourceValues(forKeys: [.fileSizeKey, .isSymbolicLinkKey, .isRegularFileKey])
        guard properties.isSymbolicLink != true, properties.isRegularFile == true,
              let size = properties.fileSize, (64...128).contains(size) else { throw JournalError.invalid }
        let candidate = try String(contentsOf: file, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
        guard Self.valid(candidate) else { throw JournalError.invalid }
        // Only the native pairing sheet may replace an existing credential.
        if let current = try read() {
            guard current == candidate else { return current }
        } else {
            try save(candidate)
        }
        try FileManager.default.removeItem(at: file)
        return candidate
    }
}

private final class RejectRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct JournalTransport {
    static let maxBytes = 12 * 1024 * 1024
    private let endpoint = URL(string: "https://personal.homehomehooray.com/api/life-journal")!
    private let session: URLSession

    init(configuration: URLSessionConfiguration = .ephemeral) {
        configuration.httpCookieStorage = nil
        configuration.urlCache = nil
        configuration.urlCredentialStorage = nil
        configuration.timeoutIntervalForResource = 35
        session = URLSession(configuration: configuration)
    }

    static func revision(_ value: Any?) -> Int? {
        guard let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID(),
              let revision = value as? Int, revision >= 0, revision <= 9_007_199_254_740_991 else { return nil }
        return revision
    }

    func request(key: String, push: [String: Any]? = nil, action: [String: Any]? = nil) async throws -> [String: Any] {
        guard DeviceKey.valid(key) else { throw JournalError.unauthorized }
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 25)
        request.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        if let action {
            guard let kind = action["kind"] as? String, ["history", "backup", "code"].contains(kind),
                  push == nil else { throw JournalError.invalid }
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.setValue("1", forHTTPHeaderField: "X-Life-Action")
            var fields = ["kind": kind]
            if kind == "history" { fields["id"] = action["id"] as? String }
            request.httpBody = try JSONSerialization.data(withJSONObject: fields)
        }
        if let push {
            guard let version = Self.revision(push["revision"]), let journal = push["data"] as? [String: Any],
                  JSONSerialization.isValidJSONObject(journal) else { throw JournalError.invalid }
            let body = try JSONSerialization.data(withJSONObject: ["revision": version, "data": journal],
                                                  options: [.withoutEscapingSlashes])
            guard body.count <= Self.maxBytes else { return ["status": 413, "error": "too_large"] }
            request.httpMethod = "POST"
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }

        let bytes: Data
        let response: URLResponse
        do {
            (bytes, response) = try await session.data(for: request, delegate: RejectRedirects())
        } catch {
            throw JournalError.offline
        }
        guard let http = response as? HTTPURLResponse, http.url == endpoint else { throw JournalError.response }
        let status = http.statusCode
        guard status == 200 || status == 409 else {
            return ["status": status, "error": [401, 403].contains(status) ? "unauthorized" : "unavailable"]
        }
        if action != nil {
            guard status == 200, bytes.count <= Self.maxBytes * 3,
                  let result = try JSONSerialization.jsonObject(with: bytes) as? [String: Any]
            else { throw JournalError.response }
            return ["status": status, "value": result]
        }
        // The service uses compact UTF-8, but ASCII-escaped Unicode can take
        // three times as much space. Limit by decoded JSON size in that case.
        guard bytes.count <= Self.maxBytes * 3,
              let payload = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              let version = Self.revision(payload["revision"]), let data = payload["data"],
              data is [String: Any] || data is NSNull else { throw JournalError.response }
        if bytes.count > Self.maxBytes {
            let compact = try JSONSerialization.data(withJSONObject: payload, options: [.withoutEscapingSlashes])
            guard compact.count <= Self.maxBytes else { throw JournalError.response }
        }
        return ["status": status, "revision": version, "data": data]
    }
}

// Local reads and atomic commits are serialized outside the WebKit UI thread.
// Only a completed, readable initial cache permits writes from a new process.
actor JournalBridge {
    private let directory: URL
    private let transport: JournalTransport
    private let keychain = DeviceKey()
    private var canWrite = false
    private var cache: URL { directory.appending(path: "Journal.json") }
    private var drafts: URL { directory.appending(path: "Drafts.json") }
    private var bootstrap: URL { directory.appending(path: "Device.key") }
    private let cacheLimit = JournalTransport.maxBytes * 3

    init(directory: URL = URL.applicationSupportDirectory.appending(path: "LifeEvents", directoryHint: .isDirectory),
         transport: JournalTransport = JournalTransport()) {
        self.directory = directory
        self.transport = transport
    }

    func pair(_ value: String) async throws {
        let candidate = value.trimmingCharacters(in: .whitespacesAndNewlines)
        let result = try await transport.request(key: candidate)
        let status = result["status"] as? Int
        if status == 401 || status == 403 { throw JournalError.unauthorized }
        guard status == 200 else { throw JournalError.response }
        try keychain.save(candidate)
        // A corrected key entered in the sheet supersedes a stale installer
        // file. Do not try to remove directories or follow symbolic links.
        if FileManager.default.fileExists(atPath: bootstrap.path) {
            let properties = try bootstrap.resourceValues(forKeys: [.isSymbolicLinkKey, .isRegularFileKey])
            guard properties.isSymbolicLink != true, properties.isRegularFile == true else { throw JournalError.storage }
            try FileManager.default.removeItem(at: bootstrap)
        }
    }

    private func read() throws -> [String: Any] {
        canWrite = false
        let fm = FileManager.default
        try fm.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let attributes = try directory.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
        guard attributes.isDirectory == true, attributes.isSymbolicLink != true else { throw JournalError.storage }
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: directory.path)
        var result: [String: Any] = ["cache": NSNull()]
        if fm.fileExists(atPath: cache.path) {
            let info = try cache.resourceValues(forKeys: [.fileSizeKey, .isSymbolicLinkKey, .isRegularFileKey])
            guard info.isSymbolicLink != true, info.isRegularFile == true,
                  let size = info.fileSize, size <= cacheLimit,
                  let object = try JSONSerialization.jsonObject(with: Data(contentsOf: cache)) as? [String: Any] else {
                throw JournalError.storage
            }
            result["cache"] = object
        }
        // Drafts are local only. An unreadable draft must not block the journal.
        if fm.fileExists(atPath: drafts.path) {
            if let info = try? drafts.resourceValues(forKeys: [.fileSizeKey, .isSymbolicLinkKey, .isRegularFileKey]),
               info.isSymbolicLink == false, info.isRegularFile == true,
               let size = info.fileSize, size <= cacheLimit,
               let text = try? String(contentsOf: drafts, encoding: .utf8) {
                result["drafts"] = text
            } else {
                result["drafts"] = NSNull()
            }
        }
        // A locked or unprovisioned Keychain must not hide locally saved edits.
        result["paired"] = (try? keychain.importIfNeeded(from: bootstrap)) != nil
        canWrite = true
        return result
    }

    private func store(_ data: Data, to url: URL) throws {
#if os(iOS)
        try data.write(to: url, options: [.atomic, .completeFileProtectionUnlessOpen])
#else
        try data.write(to: url, options: .atomic)
#endif
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }

    private func write(_ input: [String: Any]) throws {
        guard canWrite, let object = input["cache"] as? [String: Any],
              !object.isEmpty, JSONSerialization.isValidJSONObject(object) else { throw JournalError.invalid }
        let data = try JSONSerialization.data(withJSONObject: object, options: [.withoutEscapingSlashes])
        guard data.count <= cacheLimit else { throw JournalError.storage }
        try store(data, to: cache)

        // Optional, nonessential receipt for verifying installation. Never copy
        // an event, person, title, error message or device key to this file.
        let stats = object["stats"] as? [String: Any] ?? [:]
        var receipt = stats.filter { key, value in
            ["revision", "events", "visible", "pending"].contains(key) && JournalTransport.revision(value) != nil
        }
        // Derive the receipt from the IDs on disk even when Web Crypto is
        // unavailable to a local file. Never include any raw IDs in Status.json.
        if let document = object["data"] as? [String: Any],
           let events = document["events"] as? [[String: Any]] {
            var ids = Set(events.compactMap { $0["id"] as? String })
            if let edits = object["pending"] as? [[String: Any]] {
                for edit in edits where edit["type"] as? String == "create" {
                    if let id = edit["id"] as? String { ids.insert(id) }
                }
            }
            let sortedIDs = ids.sorted { $0.utf8.lexicographicallyPrecedes($1.utf8) }
            if let encoded = try? JSONSerialization.data(withJSONObject: sortedIDs, options: [.withoutEscapingSlashes]) {
                receipt["idsSha256"] = SHA256.hash(data: encoded).map { String(format: "%02x", $0) }.joined()
                receipt["events"] = ids.count
            }
        }
        if let status = try? JSONSerialization.data(withJSONObject: receipt, options: [.sortedKeys]) {
            try? store(status, to: directory.appending(path: "Status.json"))
        }
    }

    func handle(_ op: String, input: [String: Any]) async throws -> [String: Any] {
        switch op {
        case "read": return try read()
        case "drafts":
            guard canWrite, let value = input["value"] as? String else { throw JournalError.storage }
            let data = Data(value.utf8)
            guard data.count <= cacheLimit,
                  try JSONSerialization.jsonObject(with: data) is [String: Any] else { throw JournalError.invalid }
            try store(data, to: drafts)
            return ["ok": true]
        case "write":
            try write(input)
            return ["ok": true]
        case "pull", "push", "service":
            guard canWrite else { throw JournalError.storage }
            do {
                guard let credential = try keychain.importIfNeeded(from: bootstrap) else {
                    return ["status": 401, "error": "unauthorized"]
                }
                return try await transport.request(key: credential, push: op == "push" ? input : nil,
                                                   action: op == "service" ? input : nil)
            } catch let error as JournalError {
                return ["status": 0, "error": error.rawValue]
            } catch {
                return ["status": 0, "error": "storage"]
            }
        default: throw JournalError.invalid
        }
    }
}
