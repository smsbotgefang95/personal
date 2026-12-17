// A user-session LaunchAgent. Only the named app's encrypted backup files and
// the index of ciphertext hashes cross the device boundary. No key access.
import Foundation
import CryptoKit
import Darwin

private enum CopyFailure: Error { case unavailable, invalid }
private struct Version: Codable, Equatable {
    let id: String
    let created: Date

    var valid: Bool {
        id.utf8.count == 64 && id.utf8.allSatisfy { (48...57).contains($0) || (97...102).contains($0) }
            && created.timeIntervalSince1970 > 0 && created.timeIntervalSince1970 < 4102444800
    }

    var name: String {
        let stamp = ISO8601DateFormatter().string(from: created).replacingOccurrences(of: ":", with: "-")
        return "My-Health-\(stamp)-\(id.prefix(12)).mhbackup"
    }

    func check(_ url: URL) throws {
        let attributes = try url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
        guard attributes.isRegularFile == true, attributes.isSymbolicLink != true,
              let size = attributes.fileSize, size <= 128 * 1024 * 1024 else { throw CopyFailure.invalid }
        let bytes = try Data(contentsOf: url, options: .mappedIfSafe)
        guard bytes.starts(with: Data("MyHealthBackup/1\n".utf8)),
              SHA256.hash(data: bytes).map({ String(format: "%02x", $0) }).joined() == id
        else { throw CopyFailure.invalid }
    }
}

private struct Mirror {
    let device: String
    let folder: URL
    let fm = FileManager.default
    var receipt: URL { folder.appending(path: "verified.json") }

    func fetch(_ name: String, to url: URL) throws {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/xcrun")
        process.arguments = ["devicectl", "device", "copy", "from", "--quiet", "--timeout", "60",
                             "--device", device, "--domain-type", "appDataContainer",
                             "--domain-identifier", "com.homehomehooray.personal.MyHealth",
                             "--source", "Library/Application Support/MyHealthBackups/Automatic/" + name,
                             "--destination", url.path]
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try process.run()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { throw CopyFailure.unavailable }
    }

    func read(_ url: URL, count: Int) throws -> [Version] {
        let info = try url.resourceValues(forKeys: [.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey])
        guard info.isRegularFile == true, info.isSymbolicLink != true,
              let size = info.fileSize, size <= 16384 else { throw CopyFailure.invalid }
        let list = try JSONDecoder().decode([Version].self, from: Data(contentsOf: url))
        guard !list.isEmpty, list.count <= count, list.allSatisfy(\.valid),
              Set(list.map(\.id)).count == list.count else { throw CopyFailure.invalid }
        return list
    }

    func sync() throws -> Int {
        try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let work = folder.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try fm.createDirectory(at: work, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        defer { try? fm.removeItem(at: work) }
        let index = work.appending(path: "index.json")
        try fetch("index.json", to: index)
        let phone = try read(index, count: 7)
        let old = fm.fileExists(atPath: receipt.path) ? try read(receipt, count: 30) : []
        var added = 0
        for version in phone {
            let file = folder.appending(path: version.name)
            if fm.fileExists(atPath: file.path), (try? version.check(file)) != nil { continue }
            let candidate = work.appending(path: version.name)
            try fetch(version.id + ".mhbackup", to: candidate)
            try version.check(candidate)
            try fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: candidate.path)
            if fm.fileExists(atPath: file.path) {
                // Never overwrite an unrecognized file.
                guard old.contains(version) else { throw CopyFailure.invalid }
                try fm.moveItem(at: file, to: folder.appending(path: "Damaged-\(UUID().uuidString).mhbackup"))
            }
            try fm.moveItem(at: candidate, to: file)
            try version.check(file)
            added += 1
        }
        let versions = phone + old.filter { entry in !phone.contains(where: { $0.id == entry.id }) }
        if versions != old {
            try JSONEncoder().encode(Array(versions.prefix(30))).write(to: receipt, options: .atomic)
            for version in versions.dropFirst(30) {
                let file = folder.appending(path: version.name)
                if (try? version.check(file)) != nil { try? fm.removeItem(at: file) }
            }
        }
        return added
    }
}

umask(0o077)
guard CommandLine.arguments.count == 2 else { exit(64) }
let folder = FileManager.default.homeDirectoryForCurrentUser.appending(path: "Backups/My Health/Automatic", directoryHint: .isDirectory)
do {
    let count = try Mirror(device: CommandLine.arguments[1], folder: folder).sync()
    print("Verified phone index and encrypted copies. New files \(count)")
} catch CopyFailure.unavailable {
    print("Phone unavailable or locked. Will retry on the next scheduled run.")
    exit(75)
} catch {
    print("Copy verification failed. Check device access and available storage.")
    exit(1)
}
