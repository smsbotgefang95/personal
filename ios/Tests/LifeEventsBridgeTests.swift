// Standalone offline checks. Run from the repository root on a Mac with Xcode.
//   work="$(mktemp -d)"
//   xcrun swiftc -module-cache-path "$work/Modules" ios/LifeEvents/JournalBridge.swift ios/Tests/LifeEventsBridgeTests.swift -o "$work/check-life-events"
//   "$work/check-life-events"
//
// The session intercepts every request. Cache tests use their own temporary
// directory and an invalid bootstrap file to avoid accessing the real Keychain.
import Foundation
import CryptoKit

private let fixtureKey = String(repeating: "a", count: 64)
private let unauthorizedKey = String(repeating: "b", count: 64)
private let malformedReplyKey = String(repeating: "c", count: 64)

private final class JournalStub: URLProtocol {
    static var uploaded = Data()
    static var corrupt = false
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let food = request.url?.absoluteString == "https://personal.homehomehooray.com/api/life-journal?view=shopping-preferences"
        let activity = request.url?.absoluteString == "https://personal.homehomehooray.com/api/life-journal?view=health-activities"
        let business = request.url?.absoluteString == "https://personal.homehomehooray.com/api/life-journal?view=business-totals"
        let joy = request.url?.absoluteString == "https://personal.homehomehooray.com/api/life-journal?view=joy-activities"
        let totals = food || joy || business || activity || request.url?.absoluteString == "https://personal.homehomehooray.com/api/life-journal?view=time-totals"
        precondition(totals || request.url?.absoluteString == "https://personal.homehomehooray.com/api/life-journal")
        precondition(request.value(forHTTPHeaderField: "Cache-Control") == "no-store")
        precondition(request.value(forHTTPHeaderField: "Accept") == "application/json")
        let status: Int
        let body: String
        switch request.value(forHTTPHeaderField: "Authorization") {
        case "Bearer " + fixtureKey:
            if request.value(forHTTPHeaderField:"X-Life-Action") == "changes" {
                precondition(request.httpMethod == "POST")
                status = 200
                body = #"{"server":7}"#
                break
            }
            if request.value(forHTTPHeaderField:"X-Life-Action") == "media" {
                var input = request.httpBody ?? Data()
                if input.isEmpty, let stream = request.httpBodyStream {
                    stream.open()
                    defer { stream.close() }
                    var buf = [UInt8](repeating:0,count:65536)
                    while true {
                        let count = stream.read(&buf,maxLength:65536)
                        if count <= 0 { break }
                        input.append(contentsOf:buf.prefix(count))
                    }
                }
                let fields = try! JSONSerialization.jsonObject(with:input) as! [String:Any]
                let offset = fields["offset"] as! Int
                status = 200
                if fields["kind"] as? String == "put" {
                    precondition(Self.uploaded.count == offset)
                    Self.uploaded.append(Data(base64Encoded:fields["data"] as! String)!)
                    body = Self.uploaded.count == fields["size"] as! Int ? #"{"complete":true}"# : #"{"complete":false}"#
                } else {
                    let chunk = Self.uploaded[offset..<min(offset+AttachmentStore.chunk,Self.uploaded.count)]
                    let reply:[String:Any] = ["size":Self.uploaded.count,"data":chunk.base64EncodedString(),
                        "sha256":Self.corrupt ? "bad" : AttachmentStore.digest(Self.uploaded)]
                    body = String(data:try! JSONSerialization.data(withJSONObject:reply,options:[.withoutEscapingSlashes]),encoding:.utf8)!
                }
                break
            }
            if totals {
                precondition(request.httpMethod=="GET" && request.httpBody==nil)
                precondition(request.value(forHTTPHeaderField:"X-Time-Tracking-Admin-Key")==nil)
                precondition(request.value(forHTTPHeaderField:"X-Smart-Shopping-Admin-Key")==nil)
                status=200
                if food {
                    body = #"{"kind":"shoppingPreferences","items":{"apple":{"weeklyStaple":true,"price":"secret"}}}"#
                    break
                }
                if joy {
                    body = #"{"kind":"joyActivities","from":"2024-01-01","through":"2026-12-17","asOf":"now","rows":[["2026-12-17","Walk",60000]],"notes":"private"}"#
                    break
                }
                if business {
                    body = #"{"kind":"businessTotals","from":"2026-11-20","through":"2026-12-17","asOf":"now","rows":[["2026-12-17","On Business",60000]],"notes":"private"}"#
                    break
                }
                if activity {
                    body = #"{"kind":"healthActivities","from":"2026-12-07","through":"2026-12-17","asOf":"now","rows":[["2026-12-17","Walk",60000]],"notes":"private"}"#
                    break
                }
                body = #"{"kind":"timeTotals","from":"2024-01-01","through":"2026-12-17","asOf":"2026-12-17T12:00:00-05:00","rows":[["2026-12-17",null,60000]],"notes":"private"}"#
                break
            }
            if request.value(forHTTPHeaderField: "X-Life-Action") == "1" {
                precondition(request.httpMethod == "POST")
                status = 200
                body = #"{"code":"43218765","seconds":120}"#
                break
            }
            if request.httpMethod == "POST" {
                precondition(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
                status = 409
            } else {
                precondition(request.httpMethod == "GET")
                status = 200
            }
            body = #"{"revision":6,"data":{"marker":"测试"}}"#
        case "Bearer " + unauthorizedKey:
            status = 401
            body = #"{"error":"never forward raw server text to the page"}"#
        case "Bearer " + malformedReplyKey:
            status = 200
            body = #"{"revision":true,"data":{}}"#
        default:
            preconditionFailure("Unexpected authentication header")
        }
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil,
                                       headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main
struct LifeEventsBridgeTests {
    static func checkBackgroundPlan() throws {
        let web = URL(fileURLWithPath: FileManager.default.currentDirectoryPath).appendingPathComponent("ios/LifeEvents/Web")
        func data(_ title: String, _ note: String) -> [String: Any] {
            ["events":[["id":"one","date":"2026-12-15","area":"Health","title":title,"notes":note]],
             "deletedImportIds":[],"topicOrderByArea":[:],"hiddenTopicRows":[:],"reflections":[:]]
        }
        let edit: [String: Any] = ["type":"event","id":"one","before":["title":"old"],"fields":["title":"mine"]]
        let local: [String: Any] = ["revision":1,"data":data("old",""),"pending":[edit]]
        let remote: [String: Any] = ["revision":2,"data":data("old","other")]
        let plan = try JournalBridge.reconcile(local, remote, web:web)
        let pending = plan["cache"] as! [String:Any]
        let push = plan["push"] as! [String:Any]
        precondition((push["data"] as! NSDictionary).isEqual(to:data("mine","other")))
        let reply: [String:Any] = ["revision":3,"data":push["data"]!]
        for ack in [false,true] {
            let result = try JournalBridge.reconcile(pending,reply,web:web,acknowledging:ack)
            let cache = result["cache"] as! [String:Any]
            precondition((cache["pending"] as! [Any]).isEmpty && result["push"] is NSNull)
        }
        let conflict = try JournalBridge.reconcile(local,["revision":2,"data":data("theirs","")],web:web)
        precondition(conflict["clean"] as? Bool == false && conflict["push"] is NSNull)
        do {
            _ = try JournalBridge.reconcile(pending,local,web:web)
            preconditionFailure("Accepted rollback")
        } catch JournalError.invalid {}
    }

    static func main() async throws {
        do {
            let photo = Data(repeating:37,count:5_741_729)
            let name = UUID().uuidString + ".jpeg"
            let (ticket,frame) = try NearbyPhoto.seal(photo,name:name)
            for lanes in 1...6 {
                var bulk = PhotoWindow(frame:frame)
                var credits = [(Int,Int)]()
                for _ in 0..<PhotoWindow.depth(lanes:lanes) {
                    for lane in 0..<lanes {
                        let part = PhotoParts.parse(bulk.take(lane:lane)!.dropFirst(4))!
                        credits.append((part.index,lane))
                    }
                }
                precondition((10...12).contains(credits.count))
                for (index,lane) in credits.reversed() {
                    precondition(bulk.acknowledge(index:index,lane:lane))
                }
                precondition(!bulk.complete)
            }
            var window = PhotoWindow(frame:frame)
            var receiver = PhotoParts(count:window.packets.count)
            var assembled:Data?
            let slow = PhotoParts.parse(window.take(lane:1)!.dropFirst(4))!
            precondition(!window.acknowledge(index:slow.index,lane:0))
            while let packet = window.take(lane:0) {
                let part = PhotoParts.parse(packet.dropFirst(4))!
                precondition(window.acknowledge(index:part.index,lane:0))
                precondition(!window.acknowledge(index:part.index,lane:0))
                precondition(receiver.insert(part) == nil)
            }
            precondition(!window.complete && window.needsRecovery)
            precondition(window.recover(on:1) == nil)
            let duplicate = PhotoParts.parse(window.recover(on:0)!.dropFirst(4))!
            precondition(duplicate.index == slow.index && duplicate.data == slow.data)
            precondition(window.recover(on:2) == nil)
            precondition(!window.acknowledge(index:slow.index,lane:2))
            precondition(window.acknowledge(index:slow.index,lane:0))
            precondition(!window.acknowledge(index:slow.index,lane:1))
            assembled = receiver.insert(slow)
            precondition(window.complete && assembled == frame.dropFirst(16))
            for n in 1...4 {
                var receiver = PhotoParts(count:n)
                let packets = PhotoParts.split(frame,count:n)
                for i in (0..<n).reversed() {
                    let packet = packets[i]
                    precondition(packet.prefix(4).reduce(0) { $0*256+Int($1) } == packet.count-4)
                    let part = PhotoParts.parse(packet.dropFirst(4))!
                    let recovered = receiver.insert(part)
                    if i == 0 { precondition(recovered == frame.dropFirst(16)) }
                    else { precondition(recovered == nil && receiver.insert(part) == nil) }
                }
            }
            precondition(PhotoParts.parse(Data(repeating:255,count:32)) == nil)
            let parts = ticket.components(separatedBy:":")
            precondition(parts[0] == frame.prefix(16).map { String(format:"%02x",$0) }.joined())
            let key = SymmetricKey(data:Data(base64Encoded:parts[1])!)
            let box = try AES.GCM.SealedBox(combined:Data(frame.dropFirst(16)))
            let result = try AES.GCM.open(box,using:key,authenticating:Data(name.utf8))
            precondition(result == photo)
            precondition((try? AES.GCM.open(box,using:key,authenticating:Data("wrong".utf8))) == nil)
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            defer { try? FileManager.default.removeItem(at:folder) }
            let files = AttachmentStore(directory:folder)
            try files.publish(result,name:name,source:"nearby")
            try files.publish(Data([1]),name:name,source:"server")
            let saved = try Data(contentsOf:folder.appendingPathComponent(name))
            precondition(saved == photo)
        }
        do {
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            defer { try? FileManager.default.removeItem(at:folder) }
            let vault = LocalHealthVault(root:folder,testKey:SymmetricKey(size:.bits256))
            let sample = "Fictional private observation"
            try vault.save(["draft:vision":["title":sample]])
            let restored = try vault.records()
            precondition((restored["draft:vision"] as? [String:String])?["title"] == sample)
            let raw = try Data(contentsOf:folder.appendingPathComponent("records"))
            precondition(raw.range(of:Data(sample.utf8)) == nil)
            let other = LocalHealthVault(root:folder,testKey:SymmetricKey(size:.bits256))
            precondition((try? other.records()) == nil)
            let id = UUID().uuidString
            try vault.write(Data(sample.utf8),name:id)
            let attachment = try vault.read(id)
            precondition(attachment == Data(sample.utf8))
            try raw.write(to:folder.appendingPathComponent(id))
            precondition((try? vault.read(id)) == nil)
            var tampered = raw
            tampered[0] ^= 1
            try tampered.write(to:folder.appendingPathComponent("records"))
            precondition((try? vault.records()) == nil)
        }
        try checkBackgroundPlan()
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [JournalStub.self]
        let transport = JournalTransport(configuration: configuration)
        let tempMedia = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at:tempMedia) }
        let mac = AttachmentStore(directory:tempMedia.appendingPathComponent("mac"))
        let phone = AttachmentStore(directory:tempMedia.appendingPathComponent("phone"))
        let name = UUID().uuidString + ".m4a"
        precondition(!AttachmentStore.valid("../"+name))
        let bytes = Data(repeating:0xfb,count:AttachmentStore.chunk+7)
        try FileManager.default.createDirectory(at:mac.directory,withIntermediateDirectories:true)
        try bytes.write(to:mac.directory.appendingPathComponent(name))
        try await mac.transfer(name,available:false,key:fixtureKey,transport:transport)
        precondition(JournalStub.uploaded == bytes)
        JournalStub.corrupt = true
        do {
            try await phone.transfer(name,available:true,key:fixtureKey,transport:transport)
            fatalError("Accepted invalid checksum")
        } catch JournalError.response {}
        JournalStub.corrupt = false
        try await phone.transfer(name,available:true,key:fixtureKey,transport:transport)
        let downloaded = try Data(contentsOf:phone.directory.appendingPathComponent(name))
        precondition(downloaded == bytes)
        try await checkTransport(transport)
        try await checkStorage(transport)
        print("Life Events offline bridge checks passed")
    }

    private static func checkTransport(_ transport: JournalTransport) async throws {
        let watch = try await transport.request(key:fixtureKey,action:["kind":"watch","revision":7])
        precondition((watch["value"] as? [String:Any])?["server"] as? Int == 7)
        for report in ["joyActivities","businessTotals","healthActivities","shoppingPreferences"] {
            let result = try await transport.timeTotals(key:fixtureKey,report:report)
            let payload = result["value"] as! [String:Any]
            precondition(payload["kind"] as? String == report && payload["notes"] == nil)
            if report == "shoppingPreferences" {
                let items = payload["items"] as! [String:[String:Any]]
                precondition(items["apple"]?["weeklyStaple"] as? Bool == true && items["apple"]?["price"] == nil)
            }
        }
        let totals = try await transport.timeTotals(key:fixtureKey)
        let value = totals["value"] as! [String:Any]
        precondition(value["notes"]==nil && (value["rows"] as! [[Any]]).count==1)
        let response = try await transport.request(key: fixtureKey)
        precondition(response["status"] as? Int == 200 && response["revision"] as? Int == 6)
        precondition((response["data"] as? [String: String])?["marker"] == "测试")

        _ = try await transport.request(key: fixtureKey, registration: Data(repeating: 1, count: 32))
        do {
            _ = try await transport.request(key: fixtureKey, action: ["kind":"registerPush"])
            preconditionFailure("Web view must not register a push destination")
        } catch JournalError.invalid {}
        do {
            _ = try await transport.request(key: fixtureKey, registration: Data())
            preconditionFailure("Accepted empty push token")
        } catch JournalError.invalid {}
        let action = try await transport.request(key: fixtureKey, action: ["kind": "code"])
        precondition((action["value"] as? [String: Any])?["code"] as? String == "43218765")
        do {
            _ = try await transport.request(key: fixtureKey, action: ["kind": "unlock"])
            preconditionFailure("Accepted browser-only operation")
        } catch JournalError.invalid {}
        let conflict = try await transport.request(key: fixtureKey, push: ["revision": 5, "data": ["marker": "draft"]])
        precondition(conflict["status"] as? Int == 409 && conflict["revision"] as? Int == 6)
        precondition((conflict["data"] as? [String: String])?["marker"] == "测试")

        let denied = try await transport.request(key: unauthorizedKey)
        precondition(denied["status"] as? Int == 401 && denied["error"] as? String == "unauthorized")
        do {
            _ = try await transport.request(key: malformedReplyKey)
            preconditionFailure("Accepted a boolean revision from the service")
        } catch JournalError.response {}

        for key in ["", fixtureKey.uppercased(), fixtureKey + "\r\n", String(fixtureKey.dropLast())] {
            do {
                _ = try await transport.request(key: key)
                preconditionFailure("Accepted a malformed device key")
            } catch JournalError.unauthorized {}
        }
        let invalidVersions: [Any] = [true, ["key": "value"], -2, NSNull(), 2.9, "3", 9_007_199_254_740_992]
        for version in invalidVersions {
            do {
                _ = try await transport.request(key: fixtureKey, push: ["revision": version, "data": ["marker": "测试"]])
                preconditionFailure("Accepted an invalid revision")
            } catch JournalError.invalid {}
        }
        let oversized = ["note": String(repeating: "x", count: JournalTransport.maxBytes)]
        let result = try await transport.request(key: fixtureKey, push: ["revision": 6, "data": oversized])
        precondition(result["status"] as? Int == 413)
    }

    private static func checkStorage(_ transport: JournalTransport) async throws {
        let manager = FileManager.default
        let folder = manager.temporaryDirectory.appending(path: "LifeEventsTests-\(UUID().uuidString)")
        try manager.createDirectory(at: folder, withIntermediateDirectories: false)
        defer { try? manager.removeItem(at: folder) }
        let bootstrap = folder.appending(path: "Device.key")
        let journal = folder.appending(path: "Journal.json")
        let receipt = folder.appending(path: "Status.json")
        try Data([1]).write(to: bootstrap)
        let bridge = JournalBridge(directory: folder, transport: transport)
        let cache: [String: Any] = [
            "stats": ["events": 999, "revision": 6, "idsSha256": fixtureKey, "unexpected": "private"],
            "data": ["marker": "测试", "events": [["id": "entry/2"]]],
            "pending": [["type": "create", "id": "entry/1"]]
        ]
        try await checkWriteBlocked(bridge, cache: cache)
        let blank = try await bridge.handle("read", input: [:])
        precondition(blank["cache"] is NSNull && blank["paired"] as? Bool == false)
        precondition(manager.fileExists(atPath: bootstrap.path), "A failed key import removed its input")
        let drafts = #"{"new":{"notes":"private draft 中文"}}"#
        let saved = try await bridge.handle("drafts", input: ["value": drafts])
        precondition(saved["ok"] as? Bool == true)
        let reopened = try await JournalBridge(directory: folder, transport: transport).handle("read", input: [:])
        precondition(reopened["drafts"] as? String == drafts && reopened["cache"] is NSNull)
        _ = try await bridge.handle("drafts", input: ["value": "{}"])
        let write = try await bridge.handle("write", input: ["cache": cache])
        precondition(write["ok"] as? Bool == true)
        let encodedCache = String(decoding: try JSONSerialization.data(withJSONObject: cache), as: UTF8.self)
        _ = try await bridge.handle("write", input: ["serialized":encodedCache])
        let read = try await bridge.handle("read", input: [:])
        let restored = read["cache"] as? NSDictionary
        precondition(restored?.isEqual(to: cache) == true)

        let status = try JSONSerialization.jsonObject(with: Data(contentsOf: receipt)) as! [String: Any]
        // SHA-256 of ["entry/1","entry/2"] including the pending creation.
        let digest = "d746f8a17c51d94f8d25d3efca7c936822d92577e39b0fd58d188d5d142a8adb"
        precondition(status["events"] as? Int == 2 && status["revision"] as? Int == 6)
        precondition(status["idsSha256"] as? String == digest && status.count == 3)
        for (file, permissions) in [(folder, 0o700), (journal, 0o600), (receipt, 0o600)] {
            let attributes = try manager.attributesOfItem(atPath: file.path)
            precondition(attributes[.posixPermissions] as? Int == permissions)
        }

        let badBytes = Data("corrupt".utf8)
        try badBytes.write(to: journal)
        do {
            _ = try await bridge.handle("read", input: [:])
            preconditionFailure("Accepted a corrupt cache")
        } catch {}
        try await checkWriteBlocked(bridge, cache: cache)
        let retained = try Data(contentsOf: journal)
        precondition(retained == badBytes, "Replaced a corrupt file")
    }

    private static func checkWriteBlocked(_ bridge: JournalBridge, cache: [String: Any]) async throws {
        do {
            _ = try await bridge.handle("write", input: ["cache": cache])
            preconditionFailure("Allowed a write without a successful read")
        } catch JournalError.invalid {}
    }
}
