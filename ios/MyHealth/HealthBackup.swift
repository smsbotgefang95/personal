import Foundation
import CryptoKit
import Darwin
import Security

enum BackupIssue: String, LocalizedError {
    case invalid = "This backup is incomplete, damaged or from an unsupported version."
    case key = "Couldn’t unlock the backup. Check the recovery key and file."
    case unavailable = "Unlock this device to access the recovery key."
    case oversized = "The backup exceeds the 128 MB limit. Your saved data is unchanged."
    case different = "This installation has different records. Restore on a fresh installation to keep both sets safe."
    case busy = "Finish the current save, then try again."
    case changed = "The records changed during verification. Make a new backup."
    case empty = "There are no saved records to back up."
    var errorDescription: String? { rawValue }
}

extension Data {
    var backupDigest: String { SHA256.hash(data: self).map { String(format: "%02x", $0) }.joined() }
}

struct BackupSummary: Equatable {
    let reports, rows, originals, readings, days, drinks, visits, pending: Int
    let dailyFingerprint: String
    var description: String {
        "\(reports) reports · \(rows) results · \(originals) originals\n\(readings) manual readings · \(days) Daily dates\n\(drinks) water · \(visits) urine · \(pending) unfinished"
    }
}

/// The encrypted payload preserves source files byte for byte. No arbitrary path from
/// a file is ever written. Only these names and validated report UUIDs may be restored.
struct HealthBackup: Codable {
    static let magic = Data("MyHealthBackup/1\n".utf8)
    static let limit = 128 * 1024 * 1024
    static let fixed = ["private.json", "daily-v1.json", "daily-history-v1.json", "scan-index-v1.plist", "periods-v1.json"]
    let created: Date
    let files: [String: Data]

    static func read(_ url: URL, limit: Int = limit) throws -> Data {
        let info = try url.resourceValues(forKeys: [.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey])
        guard info.isRegularFile == true, info.isSymbolicLink != true else { throw BackupIssue.invalid }
        guard let size = info.fileSize, size > 0, size <= limit else { throw BackupIssue.oversized }
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        var data = Data()
        while let part = try handle.read(upToCount: 256 * 1024), !part.isEmpty {
            guard data.count + part.count <= limit else { throw BackupIssue.oversized }
            data.append(part)
        }
        guard data.count == size else { throw BackupIssue.changed }
        return data
    }

    static func capture(_ root: URL) throws -> HealthBackup {
        var files = [String: Data]()
        var remaining = limit
        let urls: [URL]
        do { urls = try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil) }
        catch CocoaError.fileReadNoSuchFile { throw BackupIssue.empty }
        for url in urls {
            let name = url.lastPathComponent
            if name == DailyDisk.marker { continue }
            guard fixed.contains(name) || (name.hasPrefix("lab-") && name.hasSuffix(".original")) else {
                throw BackupIssue.invalid
            }
            let bytes = try read(url, limit: remaining)
            remaining -= bytes.count
            files[name] = bytes
        }
        guard !files.isEmpty else { throw BackupIssue.empty }
        let result = Self(created: .now, files: files)
        _ = try result.validate()
        return result
    }

    func validate() throws -> BackupSummary {
        guard !files.isEmpty, files.count <= 4096, files.values.reduce(0, { $0 + $1.count }) <= Self.limit
        else { throw BackupIssue.invalid }
        let decoder = JSONDecoder()
        let archive = try files["private.json"].map { try decoder.decode(HealthArchive.self, from: $0) } ?? HealthArchive()
        let reports = archive.labReports ?? []
        guard Set(reports.map(\.id)).count == reports.count,
              Set(archive.manual.map(\.id)).count == archive.manual.count else { throw BackupIssue.invalid }
        var allowed = Set(Self.fixed)
        var originals = 0
        for report in reports {
            guard Set(report.rows.map(\.id)).count == report.rows.count else { throw BackupIssue.invalid }
            if report.attachment != nil {
                let name = "lab-\(report.id.uuidString).original"
                guard let data = files[name], !data.isEmpty, data.count <= 20 * 1024 * 1024,
                      report.fingerprint == nil || report.fingerprint == data.backupDigest else { throw BackupIssue.invalid }
                allowed.insert(name)
                originals += 1
            }
        }
        guard Set(files.keys).isSubset(of: allowed) else { throw BackupIssue.invalid }
        if let periods = files["periods-v1.json"] { _ = try PeriodHistory.decode(periods) }
        if let index = files["scan-index-v1.plist"] {
            _ = try PropertyListDecoder().decode([Data].self, from: index)
        }
        let recovery = try files["daily-v1.json"].map { try decoder.decode(DailyRecovery.self, from: $0) }
        let daily = try files["daily-history-v1.json"].map { try decoder.decode(DailyJournal.self, from: $0) }
        if let daily {
            guard recovery != nil, daily.owner.count == 32 else { throw BackupIssue.invalid }
            try daily.history.validate()
        }
        let events = daily?.history.events ?? []
        let drinks = events.filter { $0.kind == .water }.count
        let pending = (daily?.queue.count ?? 0) + (recovery?.draft == nil ? 0 : 1) + (recovery?.pending == nil ? 0 : 1)
        return BackupSummary(reports: reports.count, rows: reports.reduce(0) { $0 + $1.rows.count },
                             originals: originals, readings: archive.manual.count, days: daily?.history.days.count ?? 0,
                             drinks: drinks, visits: events.count - drinks, pending: pending,
                             dailyFingerprint: daily?.history.fingerprint ?? "")
    }

    func seal(key: Data) throws -> Data {
        guard key.count == 32 else { throw BackupIssue.key }
        _ = try validate()
        let encoder = PropertyListEncoder()
        encoder.outputFormat = .binary
        let bytes = try encoder.encode(self)
        guard bytes.count + Self.magic.count + 28 <= Self.limit else { throw BackupIssue.oversized }
        let sealed = try AES.GCM.seal(bytes, using: SymmetricKey(data: key), authenticating: Self.magic)
        guard let combined = sealed.combined else { throw BackupIssue.invalid }
        return Self.magic + combined
    }

    static func open(_ bytes: Data, key: Data) throws -> HealthBackup {
        guard bytes.starts(with: magic), bytes.count <= limit else { throw BackupIssue.invalid }
        guard key.count == 32, let box = try? AES.GCM.SealedBox(combined: bytes.dropFirst(magic.count)),
              let clear = try? AES.GCM.open(box, using: SymmetricKey(data: key), authenticating: magic)
        else { throw BackupIssue.key }
        let restored = try PropertyListDecoder().decode(Self.self, from: clear)
        _ = try restored.validate()
        return restored
    }

    static func folder(_ url: URL) throws {
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        #if os(iOS)
        var folder = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        #endif
    }

    // An identical restore is a no-op. The entire installation is staged and read
    // back before one same-volume rename. Never append, upsert or silently replace.
    @discardableResult
    func restore(into root: URL) throws -> Bool {
        _ = try validate()
        let manager = FileManager.default
        let parent = root.deletingLastPathComponent()
        let stage = parent.appending(path: "MyHealthStage-\(UUID().uuidString)", directoryHint: .isDirectory)
        try Self.folder(stage)
        defer { try? manager.removeItem(at: stage) }
        for (name, bytes) in files {
            try bytes.write(to: stage.appending(path: name), options: [.atomic, .completeFileProtection])
        }
        if files["daily-v1.json"] != nil {
            try Data([1]).write(to: stage.appending(path: DailyDisk.marker), options: [.atomic, .completeFileProtection])
        }
        guard try Self.capture(stage).files == files else { throw BackupIssue.invalid }
        let exists = manager.fileExists(atPath: root.path)
        if exists {
            let names = try manager.contentsOfDirectory(atPath: root.path)
            if !names.isEmpty {
                let current = try Self.capture(root)
                if current.files == files { return false }
                // A first launch may have persisted an empty default profile.
                guard names == ["private.json"], try HealthFile(directory: root).load() == HealthArchive()
                else { throw BackupIssue.different }
            }
        }
        let flags = UInt32(exists ? RENAME_SWAP : RENAME_EXCL)
        guard renamex_np(stage.path, root.path, flags) == 0 else { throw CocoaError(.fileWriteUnknown) }
        return true
    }

    /// Exercise the same recovery path twice without touching the live store or the network.
    func rehearse(parent: URL) throws -> BackupSummary {
        let root = parent.appending(path: "MyHealthCheck-\(UUID().uuidString)", directoryHint: .isDirectory)
        defer { try? FileManager.default.removeItem(at: root) }
        guard try restore(into: root), try !restore(into: root),
              try Self.capture(root).files == files else { throw BackupIssue.invalid }
        let stored = try HealthFile(directory: root).load()
        let expected = try files["private.json"].map { try JSONDecoder().decode(HealthArchive.self, from: $0) } ?? HealthArchive()
        guard stored == expected else { throw BackupIssue.invalid }
        for report in stored.labReports ?? [] where report.attachment != nil {
            let data = try HealthFile(directory: root).loadOriginal(report.id)
            guard data == files["lab-\(report.id.uuidString).original"] else { throw BackupIssue.invalid }
        }
        if let data = files["daily-history-v1.json"] {
            let history = try JSONDecoder().decode(DailyJournal.self, from: data).history
            let trends = try history.trends()
            guard trends.rows.count == history.days.count, trends.events.count == history.events.count
            else { throw BackupIssue.invalid }
        }
        return try validate()
    }
}

enum RecoveryKey {
    static func encode(_ key: Data) -> String {
        key.map { String(format: "%02x", $0) }.joined()
    }

    static func decode(_ code: String) throws -> Data {
        let bytes = Array(code.utf8.filter { ![9,10,13,32,45].contains($0) })
        guard bytes.count == 64 else { throw BackupIssue.key }
        var data = Data()
        for i in stride(from: 0, to: 64, by: 2) {
            let pair = String(decoding: bytes[i...i+1], as: UTF8.self)
            guard pair.allSatisfy(\.isHexDigit), let value = UInt8(pair, radix: 16) else { throw BackupIssue.key }
            data.append(value)
        }
        return data
    }

    static let wrapping: SecKeyAlgorithm = .eciesEncryptionCofactorX963SHA256AESGCM
    static func wrap(_ key: Data, for request: Data) throws -> Data {
        let attributes: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
                                        kSecAttrKeyClass as String: kSecAttrKeyClassPublic,
                                        kSecAttrKeySizeInBits as String: 256]
        guard request.count == 65,
              let pub = SecKeyCreateWithData(request as CFData, attributes as CFDictionary, nil),
              let wrapped = SecKeyCreateEncryptedData(pub, wrapping, key as CFData, nil) else { throw BackupIssue.key }
        return wrapped as Data
    }

    #if os(iOS)
    static func device(create: Bool = false) throws -> Data {
        var item: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                   kSecAttrService as String: "com.homehomehooray.personal.MyHealth.backup.v1",
                                   kSecAttrAccount as String: "Recovery"]
        var query = item
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecSuccess, let key = result as? Data, key.count == 32 { return key }
        guard status == errSecItemNotFound, create else { throw BackupIssue.unavailable }
        let key = SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) }
        item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        item[kSecValueData as String] = key
        guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess, try device() == key
        else { throw BackupIssue.unavailable }
        return key
    }
    #endif
}

struct BackupVault {
    let root: URL
    var directory: URL { root.deletingLastPathComponent().appending(path: "MyHealthBackups", directoryHint: .isDirectory) }
    var latest: URL { directory.appending(path: "latest.mhbackup") }
    var request: URL { root.deletingLastPathComponent().appending(path: "myhealth-request.pub") }
    var response: URL { directory.appending(path: "recovery.wrapped") }

    func make(key: Data) throws -> Data {
        let original = try HealthBackup.capture(root)
        let bytes = try original.seal(key: key)
        try HealthBackup.folder(directory)
        let candidate = directory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: candidate) }
        try bytes.write(to: candidate, options: [.atomic, .completeFileProtection])
        let saved = try HealthBackup.read(candidate)
        let decoded = try HealthBackup.open(saved, key: key)
        guard saved == bytes, decoded.files == original.files else { throw BackupIssue.changed }
        _ = try decoded.rehearse(parent: directory)
        guard try HealthBackup.capture(root).files == decoded.files else { throw BackupIssue.changed }
        guard rename(candidate.path, latest.path) == 0 else { throw CocoaError(.fileWriteUnknown) }
        return saved
    }
}

struct AutomaticCopy: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let created: Date
    var valid: Bool { id.utf8.count == 64 && id.utf8.allSatisfy { (48...57).contains($0) || (97...102).contains($0) } }
}

extension HealthBackup {
    // A sync can reorder JSON keys and advance the fetch timestamp without changing any data.
    func sameRecords(as other: Self) throws -> Bool {
        guard files.keys == other.files.keys else { return false }
        for (name, bytes) in files {
            guard let prior = other.files[name] else { return false }
            if bytes == prior { continue }
            guard name.hasSuffix(".json"),
                  var left = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
                  var right = try JSONSerialization.jsonObject(with: prior) as? [String: Any] else { return false }
            if name == "daily-history-v1.json" {
                left["refreshed"] = nil
                right["refreshed"] = nil
            }
            if !(left as NSDictionary).isEqual(right as NSDictionary) { return false }
        }
        return true
    }
}

extension BackupVault {
    var automatic: URL { directory.appending(path: "Automatic", directoryHint: .isDirectory) }
    var index: URL { automatic.appending(path: "index.json") }

    func copies() throws -> [AutomaticCopy] {
        guard FileManager.default.fileExists(atPath: index.path) else { return [] }
        let list = try JSONDecoder().decode([AutomaticCopy].self, from: HealthBackup.read(index, limit: 4096))
        guard list.count <= 7, list.allSatisfy(\.valid), Set(list.map(\.id)).count == list.count
        else { throw BackupIssue.invalid }
        return list
    }

    func automaticBytes(_ item: AutomaticCopy) throws -> Data {
        guard item.valid else { throw BackupIssue.invalid }
        let data = try HealthBackup.read(automatic.appending(path: item.id + ".mhbackup"))
        guard data.backupDigest == item.id else { throw BackupIssue.invalid }
        return data
    }

    // Only publish a new version after decrypting the saved bytes, restoring twice
    // in isolation, and checking the source again. The old index remains usable on failure.
    func updateAutomatic(key: Data) throws -> [AutomaticCopy] {
        let original = try HealthBackup.capture(root)
        let previous = try copies()
        var retained = previous
        if let newest = previous.first {
            do {
                let data = try automaticBytes(newest)
                let last = try HealthBackup.open(data, key: key)
                if try original.sameRecords(as: last) { return previous }
            } catch BackupIssue.invalid {
                retained.removeFirst()
            } catch CocoaError.fileReadNoSuchFile {
                retained.removeFirst()
            }
        }
        if original.files.count == 1, original.files["private.json"] != nil,
           try HealthFile(directory: root).load() == HealthArchive() { return previous }
        try Task.checkCancellation()
        let bytes = try original.seal(key: key)
        let item = AutomaticCopy(id: bytes.backupDigest, created: original.created)
        try HealthBackup.folder(directory)
        try HealthBackup.folder(automatic)
        let target = automatic.appending(path: item.id + ".mhbackup")
        try bytes.write(to: target, options: [.atomic, .completeFileProtection])
        var committed = false
        defer { if !committed { try? FileManager.default.removeItem(at: target) } }
        let opened = try HealthBackup.open(automaticBytes(item), key: key)
        guard opened.files == original.files else { throw BackupIssue.changed }
        try Task.checkCancellation()
        _ = try opened.rehearse(parent: automatic)
        guard try HealthBackup.capture(root).files == opened.files else { throw BackupIssue.changed }
        let list = [item] + retained.prefix(6)
        try Task.checkCancellation()
        try JSONEncoder().encode(list).write(to: index, options: [.atomic, .completeFileProtection])
        committed = true
        for expired in previous where !list.contains(expired) {
            try? FileManager.default.removeItem(at: automatic.appending(path: expired.id + ".mhbackup"))
        }
        return list
    }
}

extension HealthBackup {
    func comparison(to current: HealthBackup) throws -> String {
        if files == current.files { return "Exact match · \(files.count) files" }
        if try sameRecords(as: current) { return "All saved records match" }
        guard let before = files["daily-history-v1.json"], let now = current.files["daily-history-v1.json"]
        else { return "Saved records differ" }
        let decoder = JSONDecoder()
        let old = try decoder.decode(DailyJournal.self, from: before)
        let live = try decoder.decode(DailyJournal.self, from: now)
        guard old.owner == live.owner else { return "Different Daily account" }
        let original = old.history.events
        let added = live.history.events.filter { old.history.match($0) == nil }
        let missing = original.filter { live.history.match($0) == nil }.count
        let changed = original.filter { live.history.match($0) != $0 }.count - missing
        let water = added.filter { $0.kind == .water }.count
        return "Records differ. Since this backup, Daily has \(water) new water and \(added.count - water) new urine IDs, \(changed) edited and \(missing) removed."
    }
}
