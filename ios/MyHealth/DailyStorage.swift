import Foundation
import Security

struct DailyRecovery: Codable {
    var draft: DailyDraft?
    var pending: DailyEvent?
}

protocol DailyStorage {
    func read() throws -> DailyRecovery?
    func persist(_ data: DailyRecovery) throws
    func remove() throws
}

struct DailyDisk: DailyStorage {
    let directory: URL
    private var file: URL { directory.appending(path: "daily-v1.json") }
    static let marker = "daily-detached" // Older restored installations may have this flag.

    func read() throws -> DailyRecovery? {
        do { return try JSONDecoder().decode(DailyRecovery.self, from: Data(contentsOf: file)) }
        catch CocoaError.fileReadNoSuchFile { return nil }
    }

    // This is the retired Personal credential only. The recovery key has its own service.
    func retireCredential() throws {
        #if os(iOS)
        guard directory.standardizedFileURL.path == URL.applicationSupportDirectory.appending(path: "MyHealth").path else { return }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.homehomehooray.personal.MyHealth.daily",
            kSecAttrAccount as String: "personal-kpi"
        ]
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw CocoaError(.fileWriteNoPermission) }
        #endif
    }

    func persist(_ data: DailyRecovery) throws {
        if data.draft == nil && data.pending == nil && !FileManager.default.fileExists(atPath: file.path) &&
            !FileManager.default.fileExists(atPath: directory.appending(path: "daily-history-v1.json").path) { return }
        var dir = directory
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        #if os(iOS)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try dir.setResourceValues(values)
        #endif
        try JSONEncoder().encode(data).write(to: file, options: [.atomic, .completeFileProtection])
        NotificationCenter.default.post(name: .init("MyHealth.recordsSaved"), object: nil)
    }

    func remove() throws {
        for url in [file, directory.appending(path: "daily-history-v1.json"), directory.appending(path: Self.marker)] {
            do { try FileManager.default.removeItem(at: url) }
            catch CocoaError.fileNoSuchFile {}
        }
        try retireCredential()
        NotificationCenter.default.post(name: .init("MyHealth.recordsSaved"), object: nil)
    }
}
