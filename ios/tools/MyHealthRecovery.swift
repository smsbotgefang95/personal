import Foundation
import Security
import Darwin

// Run in a private working directory. Only the ephemeral public key and
// ciphertext cross the device boundary. Never print a key or a health value.
@main enum MyHealthRecovery {
    static func main() throws {
        umask(0o077)
        let work = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        let request = work.appending(path: "request")
        let response = work.appending(path: "response")
        let backup = work.appending(path: "verified.mhbackup")
        let options: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
                                      kSecAttrKeySizeInBits as String: 256]
        guard let secret = SecKeyCreateRandomKey(options as CFDictionary, nil),
              let pub = SecKeyCopyPublicKey(secret),
              let challenge = SecKeyCopyExternalRepresentation(pub, nil) as Data? else { throw BackupIssue.key }
        try challenge.write(to: request, options: .withoutOverwriting)
        print("Match Mac request \(challenge.backupDigest.prefix(16))")
        fflush(stdout)
        let end = Date().addingTimeInterval(1200)
        while !FileManager.default.fileExists(atPath: response.path) {
            if Date() > end { throw BackupIssue.unavailable }
            Thread.sleep(forTimeInterval: 1)
        }
        let wrapped = try HealthBackup.read(response, limit: 512)
        guard let key = SecKeyCreateDecryptedData(secret, RecoveryKey.wrapping, wrapped as CFData, nil) as Data?
        else { throw BackupIssue.key }
        let bytes = try HealthBackup.read(backup)
        let archive = try HealthBackup.open(bytes, key: key)
        let label = "My Health Recovery " + key.backupDigest.prefix(10)
        let match: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                    kSecAttrService as String: String(label),
                                    kSecAttrAccount as String: "My Health"]
        var item = match
        item[kSecAttrLabel as String] = String(label)
        item[kSecValueData as String] = Data(RecoveryKey.encode(key).utf8)
        let result = SecItemAdd(item as CFDictionary, nil)
        guard result == errSecSuccess || result == errSecDuplicateItem else {
            print("Keychain write status \(result)")
            throw BackupIssue.unavailable
        }
        var query = match
        query[kSecReturnData as String] = true
        var read: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &read) == errSecSuccess,
              let stored = read as? Data else { throw BackupIssue.unavailable }
        let savedKey = try RecoveryKey.decode(String(decoding: stored, as: UTF8.self))
        guard key == savedKey else { throw BackupIssue.key }
        let dest = FileManager.default.homeDirectoryForCurrentUser.appending(path: "Backups/My Health", directoryHint: .isDirectory)
        try HealthBackup.folder(dest)
        let filename = "My-Health-\(DailyDate.day(archive.created))-\(bytes.backupDigest.prefix(8)).mhbackup"
        let url = dest.appending(path: filename)
        try bytes.write(to: url, options: .withoutOverwriting)
        let copy = try HealthBackup.read(url)
        let audit = try HealthBackup.open(copy, key: savedKey)
        guard copy == bytes, audit.files == archive.files else { throw BackupIssue.changed }
        let summary = try audit.validate()
        print("Mac login Keychain verified \(label)")
        print("Verified \(url.path) SHA256 \(copy.backupDigest)")
        print("\(audit.files.count) files. " + summary.description)
        print("Daily digest \(summary.dailyFingerprint)")
    }
}
