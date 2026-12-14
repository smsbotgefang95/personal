import Foundation
import Combine
import Security

// The phone has no publishing capability. The only accepted credential is
// the read code from the website. Never include it in URLs, logs or the bundle.
private enum TravelKey {
    static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.homehomehooray.personal.Traveling.sync",
        kSecAttrAccount as String: "italy-2027"
    ]

    static func load() throws -> String? {
        var request = query
        request[kSecReturnData as String] = true
        var item: CFTypeRef?
        let result = SecItemCopyMatching(request as CFDictionary, &item)
        if result == errSecItemNotFound { return nil }
        guard result == errSecSuccess, let data = item as? Data,
              let value = String(data: data, encoding: .utf8) else { throw SyncFailure.keychain }
        return value
    }

    static func save(_ code: String) throws {
        let data = Data(code.utf8)
        var attributes = query
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        attributes[kSecValueData as String] = data
        var result = SecItemAdd(attributes as CFDictionary, nil)
        if result == errSecDuplicateItem {
            result = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        }
        guard result == errSecSuccess else { throw SyncFailure.keychain }
    }

    static func clear() throws {
        let result = SecItemDelete(query as CFDictionary)
        guard result == errSecSuccess || result == errSecItemNotFound else { throw SyncFailure.keychain }
    }
}

private enum SyncFailure: LocalizedError {
    case keychain, invalidCode, missing, unavailable

    var errorDescription: String? {
        switch self {
        case .keychain: return "Couldn’t access the sync code in Keychain. Unlock the phone and try again."
        case .invalidCode: return "Check the iPhone code in the website’s iPhone sync panel."
        case .missing: return "Publish your itinerary on the website first."
        case .unavailable: return "The travel service is unavailable. Try again later."
        }
    }
}

private final class RejectRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

enum TravelFeed {
    static func download(code: String, session: URLSession) async throws -> Data {
        guard code.wholeMatch(of: #/[A-Za-z0-9_-]{43}/#) != nil else { throw SyncFailure.invalidCode }
        var request = URLRequest(url: URL(string: "https://personal.homehomehooray.com/api/traveling")!,
                                 cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue("Bearer " + code, forHTTPHeaderField: "Authorization")
        let (data, response) = try await session.data(for: request, delegate: RejectRedirect())
        switch (response as? HTTPURLResponse)?.statusCode {
        case 200: return data
        case 401, 403: throw SyncFailure.invalidCode
        case 404: throw SyncFailure.missing
        default: throw SyncFailure.unavailable
        }
    }
}

@MainActor
final class TripSync: ObservableObject {
    @Published private(set) var published: PublishedPlan?
    @Published private(set) var paired = false
    @Published private(set) var needsCode = false
    @Published private(set) var busy = false
    @Published private(set) var failure: String?
    @Published private(set) var checked: Date?
    private let cache = PlanCache()
    private let session = URLSession(configuration: .ephemeral)

    init() {
        do {
            paired = try TravelKey.load() != nil
        } catch {
            failure = error.localizedDescription
        }
        do {
            published = try cache.load()
        } catch {
            failure = "Couldn’t load the saved website plan. Showing the bundled plan."
        }
    }

    func refresh(pairingCode: String? = nil) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do {
            guard let key = try pairingCode ?? TravelKey.load() else {
                paired = false
                return
            }
            if pairingCode == nil { paired = true }
            let data = try await TravelFeed.download(code: key, session: session)
            try Task.checkCancellation()
            let plan = try PublishedPlan.decode(data)
            if pairingCode != nil { try TravelKey.save(key) }
            paired = true
            needsCode = false
            if plan.revision != published?.revision {
                published = try cache.replace(with: data)
            }
            failure = nil
            checked = .now
        } catch is CancellationError {
            return
        } catch let error as SyncFailure {
            if case .invalidCode = error { needsCode = true }
            failure = error.localizedDescription
        } catch let error as URLError {
            if error.code != .cancelled { failure = "Couldn’t reach the website. Your offline plan is still available." }
        } catch {
            failure = "Couldn’t validate or save the update. Your previous plan is unchanged."
        }
    }

    func disconnect() {
        guard !busy else { return }
        do {
            try cache.clear()
            try TravelKey.clear()
            published = nil
            paired = false
            needsCode = false
            checked = nil
            failure = nil
        } catch {
            failure = "Couldn’t disconnect. Unlock your phone and try again."
        }
    }
}
