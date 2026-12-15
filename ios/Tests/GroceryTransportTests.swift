import Foundation

// All URLs, including attempted redirects, stay inside this stub.
private final class GroceryStub: URLProtocol {
    static let document = #"{"itemPurchases":{"买菜::a":{"status":"to-buy"}},"priceHistory":{},"other":true}"#
    static let saved = #"{"itemPurchases":{"买菜::a":{"status":"to-buy"}},"priceHistory":{"a":[{"id":"server"}]},"other":true}"#

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        precondition(request.url?.absoluteString == "https://personal.homehomehooray.com/api/smart-shopping")
        precondition(request.value(forHTTPHeaderField: "Cache-Control") == "no-store")
        precondition(request.value(forHTTPHeaderField: "Accept") == "application/json")
        guard let key = request.value(forHTTPHeaderField: "X-Smart-Shopping-Admin-Key") else {
            fatalError("Missing sync header")
        }
        var status = 200
        var body = ""
        if request.httpMethod == "POST" {
            precondition(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
            precondition(requestBody() == Data(Self.document.utf8))
            switch key {
            case "save": body = #"{"ok":true,"payload":\#(Self.saved)}"#
            case "no": body = #"{"ok":false,"payload":{}}"#
            case "numeric": body = #"{"ok":1,"payload":{}}"#
            case "missing": body = #"{"ok":true}"#
            case "array": body = #"{"ok":true,"payload":[]}"#
            case "broken": body = "missing JSON"
            case "400", "413": status = Int(key)!
            default: fatalError("Unexpected upload")
            }
        } else {
            precondition(request.httpMethod == "GET" && request.httpBody == nil)
            switch key {
            case "read": body = Self.document
            case "401", "403", "503": status = Int(key)!
            case "offline":
                client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
                return
            case "redirect":
                let target = URL(string: "https://example.invalid/redirect")!
                let response = HTTPURLResponse(url: request.url!, statusCode: 307, httpVersion: nil,
                                               headerFields: ["Location": target.absoluteString])!
                client?.urlProtocol(self, wasRedirectedTo: URLRequest(url: target), redirectResponse: response)
                client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
                client?.urlProtocolDidFinishLoading(self)
                return
            default: fatalError("Unexpected download")
            }
        }
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil,
                                       headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }

    private func requestBody() -> Data {
        if let body = request.httpBody { return body }
        guard let stream = request.httpBodyStream else { fatalError("Missing upload body") }
        stream.open()
        defer { stream.close() }
        var data = Data()
        var bytes = [UInt8](repeating: 0, count: 256)
        while true {
            let count = stream.read(&bytes, maxLength: bytes.count)
            precondition(count >= 0)
            if count == 0 { return data }
            data.append(contentsOf: bytes.prefix(count))
        }
    }
}

@main
enum GroceryTransportTests {
    static func main() async throws {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [GroceryStub.self]
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }
        let transport = GroceryTransport(session: session)
        let document = try await transport.download(key: "read")
        precondition(document == Data(GroceryStub.document.utf8))
        let response = try await transport.upload(document, key: "save")
        let result = try JSONSerialization.jsonObject(with: response) as! NSDictionary
        let expected = try JSONSerialization.jsonObject(with: Data(GroceryStub.saved.utf8)) as! NSDictionary
        precondition(result == expected)

        let reads: [String: GroceryTransportError] = [
            "": .invalidKey, "  ": .invalidKey, "bad\r\nkey": .invalidKey, "401": .invalidKey, "403": .invalidKey,
            "503": .unavailable, "offline": .unavailable, "redirect": .unavailable
        ]
        for (key, expected) in reads {
            do {
                _ = try await transport.download(key: key)
                fatalError("Download should have failed")
            } catch let error as GroceryTransportError {
                precondition(error == expected)
            }
        }
        let writes: [String: GroceryTransportError] = [
            "no": .invalidResponse, "numeric": .invalidResponse, "missing": .invalidResponse,
            "array": .invalidResponse, "broken": .invalidResponse, "400": .rejected, "413": .tooLarge
        ]
        for (key, expected) in writes {
            do {
                _ = try await transport.upload(document, key: key)
                fatalError("Upload should have failed")
            } catch let error as GroceryTransportError {
                precondition(error == expected)
            }
        }
        print("Grocery transport passed offline request, response, redirect and error checks.")
    }
}
