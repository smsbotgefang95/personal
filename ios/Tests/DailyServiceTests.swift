import Foundation

@main @MainActor enum DailyServiceTests {
    static func main() async throws {
        let root = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let directory = root.appending(path: "MyHealth")
        let disk = DailyDisk(directory: directory)
        let store = DailyStore(storage: disk)
        await store.open(demo: false)
        precondition(store.local?.ready == true && store.events.isEmpty)
        precondition(!FileManager.default.fileExists(atPath: directory.path))
        let now = Date()
        let water = DailyKind.water.event(150, at: now)
        let urine = DailyKind.urine.event(125, at: now)
        for kind in [DailyKind.water, .urine] {
            precondition(!kind.event(0, at: now).validForLogging)
            precondition(!kind.event(5001, at: now).validForLogging)
        }
        await store.log(water)
        await store.log(water)
        await store.log(urine)
        store.edit("stretch","Yes")
        let success = await store.save()
        precondition(success && store.events.count == 2 && store.draft?["water"] == "150")
        let packet: [String: Any] = ["fingerprint": store.local!.checksum, "stops": [water.date: "08:00"]]
        let url = root.appending(path: "daily-legacy-stops-v1.json")
        try JSONSerialization.data(withJSONObject: packet).write(to: url)
        store.suspend()
        await store.open(demo: false)
        precondition(store.local?.stopCount == 1 && !FileManager.default.fileExists(atPath: url.path))
        precondition(store.draft?["stretch"] == "Yes" && store.events.count == 2)
        let removed = await store.delete(water)
        precondition(removed && store.draft?["water"] == "" && store.draft?["stopWaterTime"] == "")
        store.suspend()
        await store.open(demo: false)
        precondition(store.events == [urine])
        print("Standalone setup, independent saves, stop-time import and last-drink deletion passed")
    }
}
