import Foundation
import Combine
import Security

// Keep both types of iPhone code in the existing device-only Keychain item.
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
    case keychain, invalidCode, missing, unavailable, editingCode, tooLarge, rejected, secret, busy

    var errorDescription: String? {
        switch self {
        case .keychain: return "Couldn’t access the sync code in Keychain. Unlock the phone and try again."
        case .invalidCode: return "Check the iPhone code in the website’s iPhone sync panel."
        case .editingCode: return "Copy the iPhone editing code from the website to sync your changes."
        case .tooLarge: return "This itinerary is too large. Shorten a note and try again."
        case .rejected: return "The website couldn’t accept these edits. Review your changes and try again."
        case .secret: return "Remove the private sync code from your itinerary."
        case .busy: return "Finish syncing before editing the itinerary."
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

struct TravelConflict: Decodable, Error {
    let revision: String?
    let updatedAt: String?
    let conflicts: [String]
}

struct TravelUpdate: Encodable {
    let baseRevision: String
    let baseTrip: Trip
    let trip: Trip
    let preferLocal: Bool?
    var previousTrip: Trip?
}

enum TravelFeed {
    private static func send(code: String, session: URLSession,
                             update: TravelUpdate? = nil) async throws -> (Data, String?) {
        guard code.wholeMatch(of: #/[A-Za-z0-9_-]{43}/#) != nil else { throw SyncFailure.invalidCode }
        var request = URLRequest(url: URL(string: "https://personal.homehomehooray.com/api/traveling")!,
                                 cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue("Bearer " + code, forHTTPHeaderField: "Authorization")
        if let update {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(update)
        }
        let (data, response) = try await session.data(for: request, delegate: RejectRedirect())
        guard let http = response as? HTTPURLResponse else { throw SyncFailure.unavailable }
        switch http.statusCode {
        case 200:
            let role = http.value(forHTTPHeaderField: "X-Travel-Access")
            guard role != "publish" else { throw SyncFailure.invalidCode }
            return (data, role)
        case 401, 403: throw SyncFailure.invalidCode
        case 404: throw SyncFailure.missing
        case 409:
            let conflict = try JSONDecoder().decode(TravelConflict.self, from: data)
            guard conflict.revision != nil else { throw SyncFailure.missing }
            throw conflict
        case 400: throw SyncFailure.rejected
        case 413: throw SyncFailure.tooLarge
        default: throw SyncFailure.unavailable
        }
    }

    static func download(code: String, session: URLSession) async throws -> PublishedPlan {
        let (data, role) = try await send(code: code, session: session)
        var plan = try PublishedPlan.decode(data)
        plan.canEdit = role == "edit"
        return plan
    }

    static func upload(_ update: TravelUpdate, code: String, session: URLSession) async throws -> PublishedPlan {
        let (data, _) = try await send(code: code, session: session, update: update)
        var plan = try PublishedPlan.decode(data)
        plan.canEdit = true
        return plan
    }
}

struct SyncCredentials {
    let load: () throws -> String?
    let save: (String) throws -> Void
    let clear: () throws -> Void
    static let keychain = Self(load: TravelKey.load, save: TravelKey.save, clear: TravelKey.clear)
}

@MainActor
final class TripSync: ObservableObject {
    @Published private(set) var published: PublishedPlan?
    @Published private(set) var paired = false
    @Published private(set) var needsCode = false
    @Published private(set) var busy = false
    @Published private(set) var failure: String?
    @Published private(set) var checked: Date?
    @Published private(set) var conflict: TravelConflict?
    @Published private(set) var presentationID = UUID()
    var editing = false
    var canEdit: Bool { paired && published?.canEdit == true }
    var pending: Bool { published?.pending != nil }
    var itinerary: Trip? { published?.pending ?? published?.trip }
    private let cache: PlanCache
    private let session: URLSession
    private let credentials: SyncCredentials

    init(cache: PlanCache = PlanCache(), session: URLSession = URLSession(configuration: .ephemeral),
         credentials: SyncCredentials = .keychain) {
        self.cache = cache
        self.session = session
        self.credentials = credentials
        do { paired = try credentials.load() != nil }
        catch { failure = error.localizedDescription }
        do { published = try cache.load() }
        catch { failure = "Couldn’t load the saved website plan. Showing the bundled plan." }
    }

    // Saving is always local first. Coalesce edits against the same server
    // revision, so a new edit while offline cannot erase a previous change.
    func save(_ edited: Trip) throws {
        guard !busy else { throw SyncFailure.busy }
        guard var plan = published, canEdit, let key = try credentials.load() else {
            throw SyncFailure.editingCode
        }
        guard edited != itinerary else { return }
        let data = try JSONEncoder().encode(edited)
        guard data.count <= 512 * 1024 else { throw SyncFailure.tooLarge }
        guard data.range(of: Data(key.utf8)) == nil else { throw SyncFailure.secret }
        plan.pending = edited == plan.trip && plan.attempted == nil ? nil : edited
        try cache.save(plan)
        published = plan
        presentationID = UUID()
        conflict = nil
        failure = nil
    }

    func refresh(pairingCode: String? = nil, preferLocal: Bool? = nil) async {
        guard !busy, !editing else { return }
        guard preferLocal == nil || conflict != nil else { return }
        busy = true
        defer { busy = false }
        do {
            guard let key = try pairingCode ?? credentials.load() else {
                paired = false
                return
            }
            let result: PublishedPlan
            if var current = published, let draft = current.pending {
                // Pairing with a new code after rotation must never replace a
                // queued edit with the server copy used to verify that code.
                if pairingCode != nil {
                    let check = try await TravelFeed.download(code: key, session: session)
                    guard check.canEdit == true else { throw SyncFailure.editingCode }
                    try credentials.save(key)
                    paired = true
                    needsCode = false
                }
                let revision = preferLocal == nil ? current.revision : (conflict?.revision ?? current.revision)
                let update = TravelUpdate(baseRevision: revision, baseTrip: current.trip,
                                          trip: draft, preferLocal: preferLocal,
                                          previousTrip: current.attempted == draft ? nil : current.attempted)
                // A lost response can mean the server committed our request.
                // Remember what it saw, including if the user later undoes it.
                let previous = current.attempted
                if previous == nil {
                    current.attempted = draft
                    try cache.save(current)
                    published = current
                }
                do {
                    result = try await TravelFeed.upload(update, code: key, session: session)
                } catch {
                    if previous == nil && (error is TravelConflict || error is SyncFailure ||
                        (error as? URLError)?.code == .notConnectedToInternet) {
                        current.attempted = nil
                        try cache.save(current)
                        published = current
                    }
                    throw error
                }
            } else {
                result = try await TravelFeed.download(code: key, session: session)
                if pairingCode != nil { try credentials.save(key) }
            }
            paired = true
            needsCode = false
            if result.revision != published?.revision || pending || result.canEdit != published?.canEdit {
                try cache.save(result)
                let changed = itinerary != result.trip
                published = result
                if changed { presentationID = UUID() }
            }
            conflict = nil
            failure = nil
            checked = .now
        } catch let details as TravelConflict {
            conflict = details
            failure = nil
        } catch is CancellationError {
            return
        } catch let error as SyncFailure {
            if case .invalidCode = error { needsCode = true }
            failure = error.localizedDescription
        } catch let error as URLError {
            if error.code != .cancelled {
                failure = pending ? "Changes saved on this phone. Sync will retry when online."
                    : "Couldn’t reach the website. Your offline plan is still available."
            }
        } catch {
            failure = "Couldn’t validate or save the update. Your previous plan is unchanged."
        }
    }

    func disconnect() {
        guard !busy, !editing else { return }
        do {
            try cache.clear()
            try credentials.clear()
            published = nil
            paired = false
            needsCode = false
            checked = nil
            failure = nil
            conflict = nil
            presentationID = UUID()
        } catch {
            failure = "Couldn’t disconnect. Unlock your phone and try again."
        }
    }
}
