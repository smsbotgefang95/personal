import Foundation
import Security

protocol GroceryTransporting {
    func download(key: String) async throws -> Data
    func upload(_ payload: Data, key: String) async throws -> Data
}

enum GroceryTransportError: LocalizedError, Equatable {
    case invalidKey, keychain, tooLarge, rejected, invalidResponse, unavailable

    var errorDescription: String? {
        switch self {
        case .invalidKey: return "Check your Smart Shopping sync key and try again."
        case .keychain: return "Couldn’t access the sync key. Unlock your iPhone and try again."
        case .tooLarge: return "The shopping data exceeds the server’s upload limit."
        case .rejected: return "The website couldn’t accept these shopping changes."
        case .invalidResponse: return "The website returned an unexpected response. Try syncing again."
        case .unavailable: return "Couldn’t reach Smart Shopping. Check your connection and try again."
        }
    }
}

// The custom authentication header must never follow a redirect.
private final class GroceryRedirectBlocker: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct GroceryTransport: GroceryTransporting {
    private let session: URLSession
    private static let endpoint = URL(string: "https://personal.homehomehooray.com/api/smart-shopping")!

    init() {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.urlCache = nil
        configuration.urlCredentialStorage = nil
        configuration.httpCookieStorage = nil
        configuration.timeoutIntervalForResource = 90
        session = URLSession(configuration: configuration)
    }

    init(session: URLSession) {
        self.session = session
    }

    func download(key: String) async throws -> Data {
        try await send(key: key, payload: nil)
    }

    func upload(_ payload: Data, key: String) async throws -> Data {
        let data = try await send(key: key, payload: payload)
        // The server merges price history and returns the authoritative document.
        // Keep all fields, including ones that this phone doesn't edit.
        guard let result = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let ok = result["ok"] as? NSNumber, CFGetTypeID(ok) == CFBooleanGetTypeID(),
              ok.boolValue, let saved = result["payload"] as? [String: Any],
              let document = try? JSONSerialization.data(withJSONObject: saved) else {
            throw GroceryTransportError.invalidResponse
        }
        return document
    }

    private func send(key: String, payload: Data?) async throws -> Data {
        try Task.checkCancellation()
        guard !key.trimmingCharacters(in: .whitespaces).isEmpty,
              key.utf8.allSatisfy({ (32...126).contains($0) }) else {
            throw GroceryTransportError.invalidKey
        }
        var request = URLRequest(url: Self.endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        request.setValue(key, forHTTPHeaderField: "X-Smart-Shopping-Admin-Key")
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let payload {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = payload
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request, delegate: GroceryRedirectBlocker())
        } catch {
            if Task.isCancelled || (error as? URLError)?.code == .cancelled { throw CancellationError() }
            throw GroceryTransportError.unavailable
        }
        try Task.checkCancellation()
        guard let http = response as? HTTPURLResponse, http.url == Self.endpoint else {
            throw GroceryTransportError.invalidResponse
        }
        switch http.statusCode {
        case 200: return data
        case 401, 403: throw GroceryTransportError.invalidKey
        case 400, 422: throw GroceryTransportError.rejected
        case 413: throw GroceryTransportError.tooLarge
        default: throw GroceryTransportError.unavailable
        }
    }
}

enum GroceryKeychain {
    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "com.homehomehooray.personal.Grocery.sync",
         kSecAttrAccount as String: "smart-shopping"]
    }

    static func read() throws -> String? {
        var request = query
        request[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data,
              let key = String(data: data, encoding: .utf8) else { throw GroceryTransportError.keychain }
        return key
    }

    static func write(_ key: String) throws {
        let attributes: [String: Any] = [
            kSecValueData as String: Data(key.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        var item = query
        item.merge(attributes) { _, new in new }
        var status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        }
        guard status == errSecSuccess else { throw GroceryTransportError.keychain }
    }

    static func remove() throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw GroceryTransportError.keychain }
    }
}
