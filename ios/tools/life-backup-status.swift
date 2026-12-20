// Inspect metadata only. A file in the Drive directory may still be waiting for upload.
import Foundation

let root = FileManager.default.homeDirectoryForCurrentUser
let local = root.appendingPathComponent("Library/Application Support/LifeEventsBackups")
let cloud = root.appendingPathComponent("Library/Mobile Documents/com~apple~CloudDocs/Life Compass Backups")
let keys: Set<URLResourceKey> = [.isUbiquitousItemKey, .ubiquitousItemIsUploadedKey,
    .ubiquitousItemUploadingErrorKey, .ubiquitousItemHasUnresolvedConflictsKey]
var expected = Set<String>()
for sub in ["Archives", "Full", "Full/Objects"] {
    for name in try FileManager.default.contentsOfDirectory(atPath: local.appendingPathComponent(sub).path)
        where [".sealed", ".lebackup", ".lcindex"].contains(where: { name.hasSuffix($0) }) {
        expected.insert((sub == "Full/Objects" ? "Objects/" : "") + name)
    }
}
var uploaded = 0, errors = 0, conflicts = 0
for name in expected {
    let file = cloud.appendingPathComponent(name)
    guard let values = try? file.resourceValues(forKeys: keys), values.isUbiquitousItem == true else {
        errors += 1
        continue
    }
    if values.ubiquitousItemHasUnresolvedConflicts == true { conflicts += 1 }
    if values.ubiquitousItemUploadingError != nil { errors += 1 }
    if values.ubiquitousItemIsUploaded == true { uploaded += 1 }
}
print("expected=\(expected.count) uploaded=\(uploaded) errors=\(errors) conflicts=\(conflicts)")
guard !expected.isEmpty, uploaded == expected.count, errors == 0, conflicts == 0 else { exit(1) }
