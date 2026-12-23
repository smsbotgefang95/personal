import Foundation
import Security
import CryptoKit
import JavaScriptCore
import LocalAuthentication

enum JournalError: String, Error {
    case storage, keychain, invalid, unauthorized, offline, response

    var message: String {
        switch self {
        case .keychain: return "Couldn’t use Keychain. Unlock this device and try again."
        case .unauthorized, .invalid: return "Check your Life Compass device key and try again."
        case .offline: return "Can’t reach Life Compass. Check your connection and try again."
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

    func read(silent: Bool = false) throws -> String? {
        var request = query
        if silent {
            let context = LAContext()
            context.interactionNotAllowed = true
            request[kSecUseAuthenticationContext as String] = context
        }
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

    // No generic URL, request body or Time Tracker write credential.
    func timeTotals(key:String, report:String = "timeTotals") async throws -> [String:Any] {
        let views = ["joyActivities":"joy-activities","businessTotals":"business-totals","timeTotals":"time-totals","healthActivities":"health-activities","shoppingPreferences":"shopping-preferences"]
        guard let view = views[report] else { throw JournalError.invalid }
        guard DeviceKey.valid(key) else { throw JournalError.unauthorized }
        let url = endpoint.appending(queryItems:[URLQueryItem(name:"view",value:view)])
        var request = URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:25)
        request.httpMethod = "GET"
        request.setValue("Bearer " + key,forHTTPHeaderField:"Authorization")
        request.setValue("no-store",forHTTPHeaderField:"Cache-Control")
        request.setValue("application/json",forHTTPHeaderField:"Accept")
        let (data,response) = try await session.data(for:request,delegate:RejectRedirects())
        guard let http = response as? HTTPURLResponse, http.url == url, http.statusCode == 200,
              data.count <= Self.maxBytes, let result = try JSONSerialization.jsonObject(with:data) as? [String:Any],
              result["kind"] as? String == report else { throw JournalError.response }
        if report == "shoppingPreferences" {
            guard let items = result["items"] as? [String:[String:Any]] else { throw JournalError.response }
            let safe = items.mapValues { item in
                item.filter { key,value in
                    (["name","category"].contains(key) && value is String) ||
                    (["weeklyStaple","removed"].contains(key) && value is Bool)
                }
            }
            return ["status":200,"value":["kind":report,"items":safe] as [String:Any]]
        }
        guard let rows = result["rows"] as? [[Any]],
              rows.allSatisfy({ $0.count == 3 && $0[0] is String && ($0[1] is String || $0[1] is NSNull) && $0[2] is Int }),
              let start = result["from"] as? String, let end = result["through"] as? String,
              let asOf = result["asOf"] as? String else { throw JournalError.response }
        return ["status":200,"value":["kind":report,"rows":rows,"from":start,"through":end,"asOf":asOf] as [String:Any]]
    }

    func request(key: String, push: [String: Any]? = nil, action: [String: Any]? = nil, registration: Data? = nil) async throws -> [String: Any] {
        guard DeviceKey.valid(key) else { throw JournalError.unauthorized }
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 25)
        request.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        if let registration {
            guard action == nil, push == nil, (16...256).contains(registration.count) else { throw JournalError.invalid }
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.setValue("1", forHTTPHeaderField: "X-Life-Action")
            let token = registration.map { String(format:"%02x", $0) }.joined()
            #if APNS_PRODUCTION
            let environment = "production"
            #else
            let environment = "development"
            #endif
            request.httpBody = try JSONSerialization.data(withJSONObject:
                ["kind":"registerPush", "environment":environment, "token":token])
        }
        if let action {
            guard let kind = action["kind"] as? String, ["history", "backup", "code", "dashboard", "watch", "event"].contains(kind),
                  push == nil else { throw JournalError.invalid }
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let change = kind == "watch" || kind == "event"
            if change { request.networkServiceType = .responsiveData }
            request.setValue(change ? "changes" : "1", forHTTPHeaderField: "X-Life-Action")
            var fields = ["kind": kind]
            if kind == "history" { fields["id"] = action["id"] as? String }
            request.httpBody = try JSONSerialization.data(withJSONObject: change || kind == "dashboard" ? action : fields)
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
        if (action != nil || registration != nil) && status == 200 {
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
import Network

// The local socket carries only anonymous, sealed data. Its one-use key and
// the destination filename arrive separately through the authenticated watch.
struct PhotoParts {
    // The count and index fit in a byte even for a maximum-size original.
    static func count(for frame:Data) -> Int {
        min(128, max(1, (frame.count + 131071) / 131072))
    }
    struct Part {
        let count:Int
        let index:Int
        let data:Data
    }
    let count:Int
    private var chunks = [Int:Data]()
    init(count:Int) { self.count = count }

    static func split(_ frame:Data,count:Int) -> [Data] {
        let payload = frame.count - 16
        return (0..<count).map { i in
            let lower = 16 + payload*i/count
            let upper = 16 + payload*(i+1)/count
            var length = UInt32(18 + upper - lower).bigEndian
            var packet = withUnsafeBytes(of:&length) { Data($0) }
            packet.append(frame.prefix(16))
            packet.append(UInt8(count))
            packet.append(UInt8(i))
            packet.append(frame[lower..<upper])
            return packet
        }
    }
    static func parse(_ data:Data) -> Part? {
        guard data.count > 18 else { return nil }
        let n = Int(data[data.startIndex+16]), i = Int(data[data.startIndex+17])
        guard (1...128).contains(n), i < n,
              data.count-18 <= (JournalTransport.maxBytes+28+n-1)/n else { return nil }
        return Part(count:n,index:i,data:Data(data.dropFirst(18)))
    }
    mutating func insert(_ part:Part) -> Data? {
        guard part.count == count, chunks[part.index] == nil else { return nil }
        chunks[part.index] = part.data
        guard chunks.count == count else { return nil }
        var result = Data()
        for i in 0..<count {
            guard let bytes = chunks[i] else { return nil }
            result.append(bytes)
        }
        return result
    }
}

// Acknowledgements only pace encrypted packets. They never confirm an
// attachment, authorize a write, or affect the independent server backup.
struct PhotoWindow {
    // Limit unacknowledged bytes per path so a slow connection cannot
    // hold most of an original while the other paths sit idle.
    static func depth(lanes:Int) -> Int { max(2, 12 / max(1,lanes)) }
    private var rescue = [Int:Int]()
    mutating func recover(on lane:Int) -> Data? {
        guard next == packets.count, outstanding.count <= 4,
              !outstanding.values.contains(lane), !rescue.values.contains(lane),
              let index = outstanding.keys.filter({ rescue[$0] == nil }).min() else { return nil }
        rescue[index] = lane
        return packets[index]
    }
    let packets:[Data]
    private var next = 0
    private var outstanding = [Int:Int]()
    init(frame:Data) {
        packets = PhotoParts.split(frame,count:PhotoParts.count(for:frame))
    }
    mutating func take(lane:Int) -> Data? {
        guard next < packets.count else { return nil }
        outstanding[next] = lane
        defer { next += 1 }
        return packets[next]
    }
    mutating func acknowledge(index:Int,lane:Int) -> Bool {
        guard outstanding[index] == lane || rescue[index] == lane else { return false }
        outstanding[index] = nil
        rescue[index] = nil
        return true
    }
    var needsRecovery:Bool { next == packets.count && (1...4).contains(outstanding.count) }
    var complete:Bool { next == packets.count && outstanding.isEmpty }
}

final class NearbyPhoto {
    static let shared = NearbyPhoto()
    private let queue = DispatchQueue(label:"LifeEvents.photo",qos:.userInitiated)
    private var listener: NWListener?
    private var browser: NWBrowser?
    private var links = [NWConnection]()
    private var ready = [NWConnection]()
    private var assembledIDs = Set<String>()
    private var partial = [String:PhotoParts]()
    private let lanes = 6
    private var sending = [String:PhotoWindow]()
    private var laneIDs = [ObjectIdentifier:Int]()
    private var nextLane = 0
    private var enabled = false
    private let service = "_lc-photo._tcp"
    private var outbound = [String:String]()
    private var inbox = [String:Data]()
    private var waiting = [String:(String,SymmetricKey)]()
    private var receipts = [[String:Any]]()
    private let maxFrame = JournalTransport.maxBytes + 46

    static func seal(_ data: Data, name: String) throws -> (String,Data) {
        let key = SymmetricKey(size:.bits256)
        let id = UUID()
        let token = id.uuidString.replacingOccurrences(of:"-",with:"").lowercased()
        let ticket = token + ":" + key.withUnsafeBytes { Data($0).base64EncodedString() }
        let box = try AES.GCM.seal(data,using:key,authenticating:Data(name.utf8))
        guard let combined = box.combined else { throw JournalError.invalid }
        return (ticket,withUnsafeBytes(of:id.uuid) { Data($0) } + combined)
    }

    private func parameters(peer:Bool = true) -> NWParameters {
        let tcp = NWProtocolTCP.Options()
        tcp.noDelay = true
        let p = NWParameters(tls:nil,tcp:tcp)
        p.serviceClass = .responsiveData
        p.includePeerToPeer = peer
        p.prohibitedInterfaceTypes = [.cellular]
        return p
    }
    func visible(_ value:Bool) {
        queue.async {
            guard value != self.enabled else { return }
            self.enabled = value
            if value { self.start() }
            else {
                self.listener?.cancel(); self.listener = nil
                self.browser?.cancel(); self.browser = nil
                self.links.forEach { $0.cancel() }
                self.links.removeAll(); self.ready.removeAll(); self.partial.removeAll(); self.assembledIDs.removeAll()
                self.sending.removeAll(); self.laneIDs.removeAll()
                self.inbox.removeAll(); self.waiting.removeAll(); self.outbound.removeAll()
            }
        }
    }
    private func start(peer:Bool = false) {
        guard enabled else { return }
        #if os(macOS)
        guard listener == nil, let l = try? NWListener(using:parameters()) else { return }
        listener = l
        l.service = .init(name:UUID().uuidString,type:service)
        l.newConnectionHandler = { [weak self] c in
            guard let self, self.enabled, self.links.count < self.lanes else { c.cancel(); return }
            self.connect(c)
        }
        l.stateUpdateHandler = { [weak self,weak l] state in
            guard let self, let l, self.listener === l else { return }
            if case .failed = state {
                l.cancel(); self.listener = nil
                self.queue.asyncAfter(deadline:.now()+5) { self.start() }
            }
        }
        l.start(queue:queue)
        #else
        guard browser == nil else { return }
        let b = NWBrowser(for:.bonjour(type:service,domain:nil),using:parameters(peer:peer))
        browser = b
        b.browseResultsChangedHandler = { [weak self,weak b] results,_ in
            guard let self, let b, self.browser === b, self.enabled, self.links.isEmpty, let result = results.first else { return }
            let paths = result.interfaces.filter { $0.type == .wifi }
            for i in 0..<self.lanes {
                let options = self.parameters(peer:peer)
                if paths.count > 1 { options.requiredInterface = paths[i % paths.count] }
                self.connect(NWConnection(to:result.endpoint,using:options))
            }
        }
        b.stateUpdateHandler = { [weak self,weak b] state in
            guard let self, let b, self.browser === b else { return }
            if case .failed = state {
                b.cancel(); self.browser = nil
                self.queue.asyncAfter(deadline:.now()+5) { self.start() }
            }
        }
        b.start(queue:queue)
        // Prefer infrastructure Wi-Fi. Mirroring shares the peer radio and
        // even one congested peer lane delays assembly of the whole file.
        if !peer {
            queue.asyncAfter(deadline:.now()+2) { [weak self,weak b] in
                guard let self, let b, self.enabled, self.browser === b, self.ready.isEmpty else { return }
                self.browser = nil
                b.cancel()
                self.links.forEach { $0.cancel() }
                self.links.removeAll()
                self.laneIDs.removeAll()
                self.start(peer:true)
            }
        }
        #endif
    }
    private func connect(_ c:NWConnection) {
        links.append(c)
        laneIDs[ObjectIdentifier(c)] = nextLane
        nextLane += 1
        c.stateUpdateHandler = { [weak self,weak c] state in
            guard let self, let c, self.links.contains(where:{ $0 === c }) else { return }
            switch state {
            case .ready:
                guard !self.ready.contains(where:{ $0 === c }) else { return }
                self.ready.append(c)
                self.receive(c,4)
            case .failed, .cancelled:
                self.laneIDs[ObjectIdentifier(c)] = nil
                self.links.removeAll { $0 === c }
                self.ready.removeAll { $0 === c }
                c.cancel()
                guard self.links.isEmpty else { return }
                self.browser?.cancel(); self.browser = nil
                self.queue.asyncAfter(deadline:.now()+1) { self.start() }
            default: break
            }
        }
        c.start(queue:queue)
        queue.asyncAfter(deadline:.now()+10) { [weak c] in
            if let c, !self.ready.contains(where:{ $0 === c }) { c.cancel() }
        }
    }
    private func receive(_ c:NWConnection,_ count:Int) {
        c.receive(minimumIncompleteLength:count,maximumLength:count) { [weak self,weak c] data,_,_,error in
            guard let self, let c, self.links.contains(where:{ $0 === c }) else { return }
            guard error == nil, let data, data.count == count else { c.cancel(); return }
            if count == 4 {
                let size = data.reduce(0) { $0 * 256 + Int($1) }
                guard size == 17 || (size > 44 && size <= self.maxFrame) else { c.cancel(); return }
                self.receive(c,size)
            } else {
                let id = data.prefix(16).map { String(format:"%02x",$0) }.joined()
                if count == 17 {
                    if let lane = self.laneIDs[ObjectIdentifier(c)],
                       self.sending[id]?.acknowledge(index:Int(data.last!),lane:lane) == true {
                        self.sendNext(id,on:c)
                        if self.sending[id]?.complete == true { self.sending[id] = nil }
                        else if self.sending[id]?.needsRecovery == true {
                            // Allow an ordinary final ACK to arrive before duplicating any bytes.
                            self.queue.asyncAfter(deadline:.now()+0.035) { [weak self] in
                                guard let self else { return }
                                for link in self.ready { self.sendNext(id,on:link,recovery:true) }
                            }
                        }
                    }
                    self.receive(c,4)
                    return
                }
                guard let packet = PhotoParts.parse(data) else { c.cancel(); return }
                var ack = Data([0,0,0,17])
                ack.append(data.prefix(16))
                ack.append(UInt8(packet.index))
                c.send(content:ack,completion:.contentProcessed { [weak c] error in
                    if error != nil { c?.cancel() }
                })
                // A delayed duplicate must not create another partial transfer.
                if self.assembledIDs.contains(id) { self.receive(c,4); return }
                if self.partial[id] == nil {
                    guard self.partial.count < 3 else { return c.cancel() }
                    self.partial[id] = PhotoParts(count:packet.count)
                    self.queue.asyncAfter(deadline:.now()+15) { self.partial[id] = nil }
                }
                guard let combined = self.partial[id]?.insert(packet) else {
                    self.receive(c,4)
                    return
                }
                self.partial[id] = nil
                if self.assembledIDs.count < 128 {
                    self.assembledIDs.insert(id)
                    self.queue.asyncAfter(deadline:.now()+15) { self.assembledIDs.remove(id) }
                }
                if self.inbox.count >= 3 { self.inbox.removeAll() }
                self.inbox[id] = combined
                self.finish(id)
                self.queue.asyncAfter(deadline:.now()+15) { self.inbox[id] = nil }
                self.receive(c,4)
            }
        }
    }
    func offer(_ bytes:Data,name:String) {
        queue.async {
            guard !self.ready.isEmpty, self.outbound.count < 4,
                  let (ticket,frame) = try? Self.seal(bytes,name:name) else { return }
            self.outbound[name] = ticket
            let id = String(ticket.prefix(32))
            self.sending[id] = PhotoWindow(frame:frame)
            // Keep a bounded window per connection. Each returned credit
            // goes back to the same connection, so fast paths do more work.
            for _ in 0..<PhotoWindow.depth(lanes:self.ready.count) {
                for c in self.ready { self.sendNext(id,on:c) }
            }
            self.queue.asyncAfter(deadline:.now()+15) {
                self.outbound[name] = nil
                self.sending[id] = nil
            }
        }
    }
    private func sendNext(_ id:String,on c:NWConnection,recovery:Bool = false) {
        guard let lane = laneIDs[ObjectIdentifier(c)] else { return }
        let next = recovery ? sending[id]?.recover(on:lane) : sending[id]?.take(lane:lane)
        guard let packet = next else { return }
        c.send(content:packet,completion:.contentProcessed { [weak c] error in
            if error != nil { c?.cancel() }
        })
    }
    func ticket(_ name:String) -> String? { queue.sync { outbound[name] } }
    func authorize(_ ticket:String,name:String) {
        let parts = ticket.split(separator:":")
        guard AttachmentStore.valid(name), parts.count == 2, parts[0].count == 32,
              let bytes = Data(base64Encoded:String(parts[1])), bytes.count == 32 else { return }
        let id = String(parts[0])
        queue.async {
            guard self.enabled else { return }
            self.waiting[id] = (name,SymmetricKey(data:bytes))
            self.finish(id)
            self.queue.asyncAfter(deadline:.now()+15) { self.waiting[id] = nil }
        }
    }
    private func finish(_ id:String) {
        guard let (name,key) = waiting[id], let encrypted = inbox.removeValue(forKey:id),
              let box = try? AES.GCM.SealedBox(combined:encrypted),
              let data = try? AES.GCM.open(box,using:key,authenticating:Data(name.utf8)) else { return }
        waiting[id] = nil
        try? AttachmentStore(directory:AttachmentStore.folder).publish(data,name:name,source:"nearby")
    }
    func record(_ bytes:Data,source:String,at:Int) {
        queue.async {
            self.receipts = Array(self.receipts.suffix(15)) + [["ms":at,"source":source,
                "bytes":bytes.count,"sha256":AttachmentStore.digest(bytes)]]
            let url = URL.applicationSupportDirectory.appendingPathComponent("LifeEvents/OriginalTiming.json")
            try? JSONSerialization.data(withJSONObject:self.receipts).write(to:url,options:[.atomic,.completeFileProtection])
        }
    }
}


struct AttachmentStore {
    static var folder: URL {
        #if os(macOS)
        URL.applicationSupportDirectory.appending(path: "LifeEvents/AppleMedia")
        #else
        URL.applicationSupportDirectory.appending(path: "AppleMedia")
        #endif
    }
    let directory: URL
    static let chunk = 3 * 1024 * 1024
    static func valid(_ name: String) -> Bool {
        let parts = name.components(separatedBy: ".")
        return parts.count == 2 && UUID(uuidString: parts[0])?.uuidString == parts[0] &&
            ["jpeg","png","heic","gif","m4a","wav","mp3"].contains(parts[1])
    }
    static func digest(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format:"%02x", $0) }.joined()
    }
    func transfer(_ name: String, available: Bool, key: String, transport: JournalTransport) async throws {
        guard Self.valid(name) else { throw JournalError.invalid }
        let file = directory.appendingPathComponent(name)
        let fm = FileManager.default
        if fm.fileExists(atPath:file.path) {
            if available { return }
            let attrs = try file.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey])
            guard attrs.isRegularFile == true, attrs.isSymbolicLink != true,
                  let size = attrs.fileSize, (1...JournalTransport.maxBytes).contains(size) else { throw JournalError.storage }
            let data = try Data(contentsOf:file)
            guard data.count == size else { throw JournalError.storage }
            let digest = Self.digest(data)
            for start in stride(from:0,to:size,by:Self.chunk) {
                let end = min(start + Self.chunk,size)
                let answer = try await transport.attachment(key, ["kind":"put","name":name,"offset":start,
                    "size":size,"sha256":digest,"data":data[start..<end].base64EncodedString()])
                if answer["complete"] as? Bool == true { return }
            }
            throw JournalError.response
        }
        guard available else { return }
        var data = Data()
        var expected: String?
        var length: Int?
        repeat {
            let reply = try await transport.attachment(key, ["kind":"get","name":name,"offset":data.count])
            guard let size = reply["size"] as? Int, size > data.count, size <= JournalTransport.maxBytes,
                  let hash = reply["sha256"] as? String, expected == nil || expected == hash,
                  length == nil || length == size, let encoded = reply["data"] as? String,
                  let chunk = Data(base64Encoded:encoded), chunk.count == min(Self.chunk,size-data.count)
            else { throw JournalError.response }
            length = size
            expected = hash
            data.append(chunk)
        } while length != data.count
        guard Self.digest(data) == expected else { throw JournalError.response }
        try publish(data,name:name,source:"server")
    }
    func publish(_ data:Data,name:String,source:String) throws {
        guard Self.valid(name), (1...JournalTransport.maxBytes).contains(data.count) else { throw JournalError.invalid }
        let file = directory.appendingPathComponent(name)
        let fm = FileManager.default
        if fm.fileExists(atPath:file.path) { return }
        try fm.createDirectory(at:directory,withIntermediateDirectories:true)
        let temp = directory.appendingPathComponent(UUID().uuidString + ".part")
        defer { try? fm.removeItem(at:temp) }
        try data.write(to:temp,options:[.completeFileProtection,.withoutOverwriting])
        try fm.moveItem(at:temp,to:file)
        if directory == Self.folder {
            NearbyPhoto.shared.record(data,source:source,at:Int(Date().timeIntervalSince1970*1000))
        }
    }
}

extension JournalTransport {
    func attachment(_ key:String, _ fields:[String:Any]) async throws -> [String:Any] {
        guard DeviceKey.valid(key) else { throw JournalError.unauthorized }
        var request = URLRequest(url:endpoint,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:30)
        request.httpMethod = "POST"
        request.setValue("Bearer " + key, forHTTPHeaderField:"Authorization")
        request.setValue("media", forHTTPHeaderField:"X-Life-Action")
        request.setValue("application/json", forHTTPHeaderField:"Content-Type")
        request.setValue("application/json", forHTTPHeaderField:"Accept")
        request.setValue("no-store", forHTTPHeaderField:"Cache-Control")
        request.httpBody = try JSONSerialization.data(withJSONObject:fields,options:[.withoutEscapingSlashes])
        let (bytes,response) = try await session.data(for:request,delegate:RejectRedirects())
        guard let http = response as? HTTPURLResponse, http.url == endpoint, http.statusCode == 200,
              bytes.count <= 5*1024*1024,
              let object = try JSONSerialization.jsonObject(with:bytes) as? [String:Any] else { throw JournalError.response }
        return object
    }
}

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

    private var linkedFiles = Set<String>()
    private var syncingFiles = false
    private var repeatFiles = false
    private let attachments = AttachmentStore(directory:AttachmentStore.folder)

    // Use only server-confirmed links. A failed transfer must never hold up
    // text reconciliation. The next refresh retries missing files.
    private var receiving = Set<String>()
    private func scheduleFiles(_ snapshot:[String:Any], key:String) {
        guard let data = snapshot["data"] as? [String:Any], let events = data["events"] as? [[String:Any]] else { return }
        let imported = Set(events.flatMap { $0["appleResources"] as? [String] ?? [] }
            .map { ($0 as NSString).lastPathComponent.lowercased() })
        linkedFiles = Set(events.filter { $0["deletedAt"] as? String == nil }
            .flatMap { $0["journalFiles"] as? [String] ?? [] }
            .filter { AttachmentStore.valid($0) && !imported.contains($0.lowercased()) })
        guard !linkedFiles.isEmpty else { return }
        if syncingFiles { repeatFiles = true; return }
        syncingFiles = true
        Task(priority:.utility) {
            defer { syncingFiles = false }
            repeat {
                repeatFiles = false
                guard let reply = try? await transport.attachment(key,["kind":"list"]),
                      let names = reply["ready"] as? [String] else { return }
                let available = Set(names)
                for name in linkedFiles.sorted() where linkedFiles.contains(name) {
                    if receiving.contains(name) && !available.contains(name) { continue }
                    try? await attachments.transfer(name,available:available.contains(name),key:key,transport:transport)
                }
            } while repeatFiles
        }
    }

    func fetchFile(_ name:String) async throws {
        guard linkedFiles.contains(name), let key = try keychain.read(silent:true) else { throw JournalError.invalid }
        try await attachments.transfer(name,available:true,key:key,transport:transport)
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

    // No WebKit, host objects, JS callbacks, or draft access. Only bundled code runs.
    static func reconcile(_ local: [String: Any], _ remote: [String: Any],
                          web: URL, acknowledging: Bool = false) throws -> [String: Any] {
        guard let js = JSContext() else { throw JournalError.invalid }
        js.evaluateScript("var window = {};")
        for file in ["merge.js", "model.js"] {
            js.evaluateScript(try String(contentsOf: web.appendingPathComponent(file), encoding: .utf8))
            guard js.exception == nil else { throw JournalError.invalid }
        }
        let plan = js.evaluateScript("""
        (function(input, ack) {
          const [base, remote] = JSON.parse(input)
          Journal.validate(base)
          if (!Array.isArray(base.pending)) throw Error()
          if (ack && (remote.revision !== base.revision + 1 ||
              !Journal.equal(Journal.project(base).data,remote.data))) throw Error()
          const cache = Journal.rebase(base,remote,ack ? base.pending.length : 0)
          const view = Journal.project(cache)
          const clean = !view.conflicts.length
          cache.stats = {revision:cache.revision, pending:cache.pending.length,
            visible:view.data.events.filter(e=>!e.archived && !Journal.hidden(e,view.data)).length}
          return JSON.stringify({cache,clean,push:clean && cache.pending.length ?
              {revision:cache.revision,data:view.data} : null})
        })
        """)
        let bytes = try JSONSerialization.data(withJSONObject: [local,remote])
        guard let result = plan?.call(withArguments: [String(decoding: bytes, as: UTF8.self), acknowledging]),
              js.exception == nil, let text = result.toString(),
              let output = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
        else { throw JournalError.invalid }
        return output
    }

    private var refreshing = false
    private var generation = 0
    private var nativeRevision = 0
    private var receiptURL: URL { directory.appending(path: "BackgroundSync.json") }

    // A frequent foreground receipt must still verify the actual disk bytes.
    // Reuse the comparison only for an unchanged cache and the same response.
    private var verifiedReceipt: (bytes: Data, revision: Int, clean: Bool)?
    private var latest: [String: Any]? {
        didSet { verifiedReceipt = nil }
    }
    private func report(_ remote: [String: Any], key: String) async throws -> [String: Any] {
        guard let revision = JournalTransport.revision(remote["revision"]) else { throw JournalError.storage }
        let info = try cache.resourceValues(forKeys: [.fileSizeKey, .isSymbolicLinkKey, .isRegularFileKey])
        guard info.isRegularFile == true, info.isSymbolicLink == false,
              let size = info.fileSize, size <= cacheLimit else { throw JournalError.storage }
        let bytes = try Data(contentsOf: cache)
        let clean: Bool
        if let previous = verifiedReceipt, previous.revision == revision, previous.bytes == bytes {
            clean = previous.clean
        } else {
            guard let disk = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
                  revision == JournalTransport.revision(disk["revision"]),
                  let document = disk["data"] as? NSDictionary,
                  document.isEqual(remote["data"]),
                  let pending = disk["pending"] as? [Any] else { throw JournalError.storage }
            clean = pending.isEmpty
            verifiedReceipt = (bytes, revision, clean)
        }
        return try await transport.request(key: key, action: [
            "kind":"dashboard", "revision":revision, "clean":clean,
            "received":UserDefaults.standard.integer(forKey:"lastSilentReceipt")])
    }

    func registerPush(_ token: Data) async throws -> Bool {
        guard let key = try keychain.read(silent: true) else { return false }
        let response = try await transport.request(key: key, registration: token)
        return (response["value"] as? [String:Any])?["registered"] as? Bool == true
    }

    func refresh(trigger: String) async throws -> Bool {
        guard !refreshing, let web = Bundle.main.url(forResource: "model", withExtension: "js", subdirectory: "Web")?.deletingLastPathComponent(),
              let key = try keychain.read(silent: true) else { return false }
        refreshing = true
        defer { refreshing = false }
        let start = generation
        let original = try read(includeDrafts: false)
        guard let local = original["cache"] as? [String: Any],
              let prior = JournalTransport.revision(local["revision"]), prior > 0 else { return false }
        let remote = try await transport.request(key: key)
        guard generation == start, !Task.isCancelled, remote["status"] as? Int == 200 else { return false }
        var confirmed = remote
        var plan = try Self.reconcile(local, remote, web: web)
        guard let base = plan["cache"] as? [String: Any] else { return false }
        var uploaded = false
        if let push = plan["push"] as? [String: Any] {
            try Task.checkCancellation()
            let answer = try await transport.request(key: key, push: push)
            // A competing writer or expired task leaves the durable queue for retry.
            guard generation == start, answer["status"] as? Int == 200 else { return false }
            plan = try Self.reconcile(base, answer, web: web, acknowledging: true)
            confirmed = answer
            uploaded = true
        }
        try Task.checkCancellation()
        guard let next = plan["cache"] as? [String: Any],
              let revision = JournalTransport.revision(next["revision"]) else { return false }
        if revision != prior || uploaded {
            try write(["cache":next])
            nativeRevision = revision
        }
        latest = confirmed
        scheduleFiles(confirmed,key:key)
        var receipt: [String: Any] = ["revision":revision,"from":prior,
            "trigger":trigger,"uploaded":uploaded,"clean":plan["clean"] as? Bool == true,
            "time":Int(Date().timeIntervalSince1970 * 1000)]
        // Keep the last push receipt across later periodic checks.
        let previous = (try? Data(contentsOf: receiptURL)).flatMap {
            try? JSONSerialization.jsonObject(with: $0) as? [String:Any]
        }
        if let last = previous?["lastPush"] { receipt["lastPush"] = last }
        if trigger.hasPrefix("silentPush") {
            receipt["lastPush"] = ["from":prior,"revision":revision,"trigger":trigger,
                                   "time":receipt["time"]!]
        }
        try store(JSONSerialization.data(withJSONObject: receipt), to: receiptURL)
        _ = try? await report(confirmed, key: key)
        return revision != prior
    }

    private func read(includeDrafts: Bool = true) throws -> [String: Any] {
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
        if includeDrafts && fm.fileExists(atPath: drafts.path) {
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
        if includeDrafts, let bytes = try? Data(contentsOf: receiptURL),
           let receipt = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any] {
            result["background"] = receipt
        }
        if includeDrafts { result["paired"] = (try? keychain.importIfNeeded(from: bootstrap)) != nil }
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
        guard canWrite else { throw JournalError.invalid }
        // Transfer one UTF-8 snapshot across WebKit instead of walking every
        // property twice. Keep the structured path for native background saves.
        let data: Data
        if let json = input["serialized"] as? String {
            data = Data(json.utf8)
        } else {
            guard let cache = input["cache"] as? [String:Any], JSONSerialization.isValidJSONObject(cache)
            else { throw JournalError.invalid }
            data = try JSONSerialization.data(withJSONObject: cache, options: [.withoutEscapingSlashes])
        }
        guard data.count <= cacheLimit else { throw JournalError.storage }
        guard let object = try JSONSerialization.jsonObject(with: data) as? [String:Any], !object.isEmpty
        else { throw JournalError.invalid }
        guard (JournalTransport.revision(object["revision"]) ?? 0) >= nativeRevision else { throw JournalError.storage }
        try store(data, to: cache)
        generation += 1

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

    // Bounded local diagnostics only. No file names, images or journal content.
    private var photoTimes = [[String:Int]]()
    func handle(_ op: String, input: [String: Any]) async throws -> [String: Any] {
        switch op {
        case "joyActivities","businessTotals","timeTotals","shoppingPreferences","healthActivities":
            guard let key = try keychain.read() else { throw JournalError.unauthorized }
            return try await transport.timeTotals(key:key,report:op)
        case "photoTime":
            guard let stage = input["stage"] as? Int, (0...5).contains(stage),
                  let ms = input["ms"] as? Int else { throw JournalError.invalid }
            photoTimes = Array(photoTimes.suffix(23)) + [["stage":stage,"ms":ms]]
            try store(JSONEncoder().encode(photoTimes), to:directory.appendingPathComponent("TimelineTiming.json"))
            return ["ok":true]
        case "read": return try read()
        case "backgroundRevision": return ["revision":nativeRevision]
        case "resume":
            let snapshot = try read()
            return ["cache": snapshot["cache"] ?? NSNull(), "background": snapshot["background"] ?? NSNull()]
        case "patterns":
            let key = "LifePatternDismissals"
            if let keys = input["keys"] as? [String] {
                UserDefaults.standard.set(keys, forKey: key)
                return ["ok": true]
            }
            return ["keys": UserDefaults.standard.stringArray(forKey: key) ?? []]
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
        case "pull", "push", "service", "dashboard", "watch", "event":
            guard canWrite else { throw JournalError.storage }
            do {
                guard let credential = try keychain.importIfNeeded(from: bootstrap) else {
                    return ["status": 401, "error": "unauthorized"]
                }
                if op == "dashboard", let latest { return try await report(latest, key: credential) }
                if op == "watch" || op == "event" {
                    guard let base = JournalTransport.revision(input["revision"]), base > 0 else { throw JournalError.invalid }
                    var fields: [String: Any] = ["kind":op, "revision":base]
                    if op == "event" {
                        for key in ["index","event","name","preview"] { fields[key] = input[key] }
                        if let name = fields["name"] as? String, fields["preview"] != nil {
                            fields["photoTicket"] = NearbyPhoto.shared.ticket(name)
                        }
                    }
                    var result = try await transport.request(key:credential, action:fields)
                    if op == "watch", var change = result["value"] as? [String:Any] {
                        let ticket = change.removeValue(forKey:"photoTicket") as? String
                        result["value"] = change
                        if let ticket, let name = change["name"] as? String,
                           let event = change["event"] as? [String:Any],
                           (event["journalFiles"] as? [String])?.contains(name) == true,
                           JournalTransport.revision(change["server"]) == base + 1,
                           receiving.insert(name).inserted {
                            NearbyPhoto.shared.authorize(ticket,name:name)
                            Task {
                                try? await Task.sleep(nanoseconds:30_000_000_000)
                                receiving.remove(name)
                                if let latest, linkedFiles.contains(name) { scheduleFiles(latest,key:credential) }
                            }
                        }
                    }
                    if let reply = result["value"] as? [String:Any],
                       JournalTransport.revision(reply[op == "watch" ? "server" : "revision"]) == base + 1,
                       JournalTransport.revision(latest?["revision"]) == base,
                       var data = latest?["data"] as? [String:Any],
                       var events = data["events"] as? [[String:Any]] {
                        let change = op == "watch" ? reply : fields
                        if let i = JournalTransport.revision(change["index"]), events.indices.contains(i),
                           let event = change["event"] as? [String:Any], let id = event["id"] as? String,
                           events[i]["id"] as? String == id {
                            events[i] = event
                            data["events"] = events
                            let next: [String:Any] = ["revision":base + 1,"data":data,"status":200]
                            latest = next
                            // Give the local transfer priority over the server backup.
                            let localSend = op == "event" && fields["photoTicket"] != nil
                            Task(priority:.utility) {
                                if localSend { try? await Task.sleep(nanoseconds:900_000_000) }
                                guard JournalTransport.revision(self.latest?["revision"]) == base + 1 else { return }
                                self.scheduleFiles(next,key:credential)
                            }
                        }
                    }
                    return result
                }
                guard op != "dashboard", !["dashboard","watch","event"].contains(input["kind"] as? String ?? "") else { throw JournalError.invalid }
                let result = try await transport.request(key: credential, push: op == "push" ? input : nil,
                                                   action: op == "service" ? input : nil)
                if op != "service", result["status"] as? Int == 200 { latest = result; scheduleFiles(result,key:credential) }
                if op == "pull", result["status"] as? Int == 200,
                   let known = JournalTransport.revision(input["knownRevision"]), known > 0,
                   JournalTransport.revision(result["revision"]) == known,
                   let disk = try? Data(contentsOf:cache),
                   let saved = try? JSONSerialization.jsonObject(with:disk) as? [String:Any],
                   JournalTransport.revision(saved["revision"]) == known,
                   let document = saved["data"] as? NSDictionary, document.isEqual(result["data"]) {
                    return ["status":200,"revision":known,"unchanged":true]
                }
                return result
            } catch let error as JournalError {
                return ["status": 0, "error": error.rawValue]
            } catch {
                return ["status": 0, "error": "storage"]
            }
        default: throw JournalError.invalid
        }
    }
}

// Separate from JournalBridge's cache, transport, JavaScript merge and backups.
struct LocalHealthVault {
    let root: URL
    let testKey: SymmetricKey?
    init(root: URL = URL.applicationSupportDirectory.appendingPathComponent("LifeCompassPrivateHealth",isDirectory:true),
         testKey: SymmetricKey? = nil) {
        self.root = root
        self.testKey = testKey
    }
    private func key(create: Bool) throws -> SymmetricKey {
        if let testKey { return testKey }
        var query: [String:Any] = [
            kSecClass as String:kSecClassGenericPassword,
            kSecAttrService as String:"com.homehomehooray.personal.LifeEvents.localHealth.v1",
            kSecAttrAccount as String:"vault", kSecAttrSynchronizable as String:false
        ]
        var item: CFTypeRef?
        var lookup = query
        lookup[kSecReturnData as String] = true
        let result = SecItemCopyMatching(lookup as CFDictionary,&item)
        if result == errSecSuccess, let data = item as? Data, data.count == 32 { return SymmetricKey(data:data) }
        guard result == errSecItemNotFound, create else { throw JournalError.keychain }
        let key = SymmetricKey(size:.bits256)
        query[kSecValueData as String] = key.withUnsafeBytes { Data($0) }
        #if os(iOS)
        query[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        #endif
        guard SecItemAdd(query as CFDictionary,nil) == errSecSuccess else { throw JournalError.keychain }
        return key
    }
    func read(_ name:String) throws -> Data? {
        guard name == "records" || UUID(uuidString:name) != nil else { throw JournalError.invalid }
        let file = root.appendingPathComponent(name)
        guard FileManager.default.fileExists(atPath:file.path) else { return nil }
        let box = try AES.GCM.SealedBox(combined:Data(contentsOf:file))
        return try AES.GCM.open(box,using:key(create:false),authenticating:Data(name.utf8))
    }
    func write(_ data:Data, name:String) throws {
        guard name == "records" || UUID(uuidString:name) != nil else { throw JournalError.invalid }
        var folder = root
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try folder.setResourceValues(flags)
        let empty = try FileManager.default.contentsOfDirectory(atPath:root.path).isEmpty
        let key = try key(create:empty)
        guard let sealed = try AES.GCM.seal(data,using:key,authenticating:Data(name.utf8)).combined else { throw JournalError.storage }
        #if os(iOS)
        try sealed.write(to:root.appendingPathComponent(name),options:[.atomic,.completeFileProtection])
        #else
        try sealed.write(to:root.appendingPathComponent(name),options:.atomic)
        #endif
    }
    func records() throws -> [String:Any] {
        guard let bytes = try read("records") else { return [:] }
        guard let values = try JSONSerialization.jsonObject(with:bytes) as? [String:Any] else { throw JournalError.storage }
        return values
    }
    func save(_ values:[String:Any]) throws {
        try write(JSONSerialization.data(withJSONObject:values),name:"records")
    }
}
