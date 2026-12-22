// Private helper for the QuickBooks sandbox worker. Only encrypted state and
// plaintext JSON travel on anonymous pipes. The key never leaves this process.
import CryptoKit
import Foundation
import LocalAuthentication
import Security

let service = "com.homehomehooray.financial-compass.quickbooks.sandbox"
let binding = Data((service + ".state.v1").utf8)
let item: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: service,
    kSecAttrAccount as String: "state-key-v1",
]

enum VaultError: Error { case unavailable, invalidOperation }

func loadKey(create: Bool) throws -> SymmetricKey {
    var query = item
    let context = LAContext()
    context.interactionNotAllowed = true
    query[kSecUseAuthenticationContext as String] = context
    query[kSecReturnData as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    if status == errSecSuccess, let data = result as? Data, data.count == 32 {
        return SymmetricKey(data: data)
    }
    guard create && status == errSecItemNotFound else { throw VaultError.unavailable }
    let key = SymmetricKey(size: .bits256)
    var attributes = item
    attributes[kSecAttrLabel as String] = "Financial Compass · QuickBooks Sandbox"
    attributes[kSecValueData as String] = key.withUnsafeBytes { Data($0) }
    guard SecItemAdd(attributes as CFDictionary, nil) == errSecSuccess else {
        throw VaultError.unavailable
    }
    return key
}

do {
    // A background retry must never open an authentication dialog.
    guard CommandLine.arguments.count == 2 else { throw VaultError.unavailable }
    let operation = CommandLine.arguments[1]
    let key = try loadKey(create: operation == "initialize")
    if operation == "initialize" { exit(0) }
    let input = FileHandle.standardInput.readDataToEndOfFile()
    let output: Data
    switch operation {
    case "seal":
        let box = try AES.GCM.seal(input, using: key, authenticating: binding)
        guard let combined = box.combined else { throw VaultError.unavailable }
        output = combined
    case "open":
        let box = try AES.GCM.SealedBox(combined: input)
        output = try AES.GCM.open(box, using: key, authenticating: binding)
    default:
        throw VaultError.invalidOperation
    }
    try FileHandle.standardOutput.write(contentsOf: output)
} catch {
    // Do not print data or underlying errors, even for a malformed record.
    exit(1)
}
