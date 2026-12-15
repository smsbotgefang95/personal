import Foundation
import Observation

@MainActor @Observable
final class GroceryStore {
    private let url: URL
    private let transport: GroceryTransporting
    private let catalog: GroceryCatalog
    private var library: GroceryLibrary
    private var review: GroceryDocument?
    private var debounce: Task<Void, Never>?
    private(set) var items: [GroceryItem]
    private(set) var connected = false
    private(set) var busy = false
    private(set) var syncError: String?
    var saveError: String?

    var lastSync: Date? { library.lastSync }
    var hasChanges: Bool { !library.pending.isEmpty }
    var categories: [GroceryCategory] { catalog.categories }
    var needsReview: Bool { review != nil }
    var conflicts: [String: Set<String>] {
        review?.conflicts(since: library.server, changes: library.pending) ?? [:]
    }
    var conflictNames: [String] {
        Set(conflicts.values.flatMap { $0 }).map { item($0)?.title ?? $0 }.sorted()
    }

    init(catalog: GroceryCatalog, url: URL, transport: GroceryTransporting = GroceryTransport()) throws {
        self.url = url
        self.catalog = catalog
        self.transport = transport
        let saved = try GroceryLibrary.load(from: url)
        self.library = saved
        items = catalog.products(saved.current)
        guard !items.isEmpty || !saved.current["itemRemovals"].isEmpty else { throw GroceryFailure.invalidLibrary }
    }

    static func open() throws -> GroceryStore {
        guard let json = Bundle.main.url(forResource: "grocery", withExtension: "json") else {
            throw GroceryFailure.invalidLibrary
        }
        let catalog = try JSONDecoder().decode(GroceryCatalog.self, from: Data(contentsOf: json))
        let store = try GroceryStore(catalog: catalog, url: URL.applicationSupportDirectory.appending(path: "grocery-v1.json"))
        do { store.connected = try GroceryKeychain.read() != nil }
        catch { store.syncError = error.localizedDescription }
        return store
    }

    func item(_ id: String) -> GroceryItem? { items.first { $0.id == id } }

    private func commit(_ next: GroceryLibrary) throws {
        try next.save(to: url)
        library = next
        items = catalog.products(next.current)
    }

    @discardableResult
    private func change(_ edit: (inout GroceryDocument) -> Void) -> Bool {
        var next = library
        edit(&next.pending)
        do {
            try commit(next)
            scheduleSync()
            return true
        } catch {
            saveError = error.localizedDescription
            return false
        }
    }

    func setStatus(_ status: ShoppingStatus, for product: GroceryItem) {
        change { $0.purchase(product.id, status, weekly: product.weekly) }
    }

    func toggleWeekly(_ product: GroceryItem) {
        let weekly = !product.weekly
        let status = weekly && product.status == .saved ? ShoppingStatus.needed : product.status
        change { $0.purchase(product.id, status, weekly: weekly) }
    }

    func finishTrip() {
        change { pending in
            for product in items where product.status == .bought {
                pending.purchase(product.id, product.weekly ? .needed : .saved, weekly: product.weekly)
            }
        }
    }

    func remove(_ product: GroceryItem) {
        change { $0["itemRemovals"][product.id] = true }
    }

    func move(_ product: GroceryItem) {
        change { $0["itemMoves"][product.id] = product.later ? "买菜" : "备选" }
    }

    func addStorePrice(_ facts: GroceryPrice, store: String, for id: String, date: Date) -> Bool {
        guard !store.trimmed.isEmpty, facts.hasPrice, item(id) != nil else { return false }
        return change { $0.record(facts.formatted, stores: [store.trimmed], for: id, date: date, storeOnly: true) }
    }

    func save(_ draft: GroceryDraft, original: GroceryItem?, later: Bool, weekly: Bool, date: Date) -> Bool {
        guard !draft.name.isEmpty else { return false }
        var info = draft
        if original?.info.facts != draft.facts { info.facts = draft.facts.formatted }
        if let product = original {
            guard let fresh = item(product.id), fresh.info == product.info else {
                saveError = GroceryFailure.stale.localizedDescription
                return false
            }
            let previous = library.current["itemEdits"][product.id] as? Fields ?? [:]
            return change { pending in
                let old = product.info.facts
                let updated = info.facts
                if old.price != updated.price || old.salePrice != updated.salePrice || old.discount != updated.discount {
                    let stores = product.info.storeList
                    if !product.history.contains(where: { $0.facts == old && $0.stores.sorted() == stores.sorted() }) {
                        pending.record(old, stores: stores, for: product.id, date: nil)
                    }
                    pending.record(updated, stores: info.storeList, for: product.id, date: date)
                }
                pending["itemEdits"][product.id] = info.record(over: previous, originalName: product.originalName)
            }
        }
        let source = later ? "备选" : "买菜"
        let key = "added::" + UUID().uuidString
        let id = source + "::" + key
        let record = info.record(over: ["key": key, "meta": [String](), "added": true], originalName: info.name)
        return change { pending in
            pending.append(record, to: "itemAdds", for: source)
            pending.purchase(id, later && !weekly ? .saved : .needed, weekly: weekly)
            pending.record(info.facts, stores: info.storeList, for: id, date: date)
        }
    }

    private func scheduleSync() {
        guard connected, !busy, !needsReview else { return }
        debounce?.cancel()
        debounce = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(800))
            guard !Task.isCancelled else { return }
            await self?.sync()
        }
    }

    func disconnect() {
        guard !busy else { return }
        do {
            try GroceryKeychain.remove()
            debounce?.cancel()
            connected = false
            syncError = nil
            review = nil
        } catch { syncError = error.localizedDescription }
    }

    func resolve(keepPhone: Bool) async {
        guard !busy, let review else { return }
        var next = library
        if !keepPhone {
            for (field, ids) in conflicts {
                for id in ids { next.pending[field].removeValue(forKey: id) }
            }
        }
        next.server = review
        do {
            try commit(next)
            self.review = nil
            await sync()
        } catch { syncError = error.localizedDescription }
    }

    func sync(connecting key: String? = nil) async {
        guard !busy, !needsReview, connected || key != nil else { return }
        busy = true
        defer { busy = false }
        do {
            guard let credential = try key?.trimmed ?? GroceryKeychain.read() else {
                throw GroceryTransportError.invalidKey
            }
            try await exchange(key: credential, onVerified: {
                if key != nil {
                    try GroceryKeychain.write(credential)
                    connected = true
                }
            })
            if hasChanges && !needsReview {
                busy = false
                scheduleSync()
            }
        } catch is CancellationError {
            // The protected pending changes will be retried when the app is active again.
        } catch {
            syncError = error.localizedDescription
        }
    }

    // Capture changes after GET so edits during the download travel with this pass.
    // The request takes a copy. A later tap must survive acknowledgement of that copy.
    func exchange(key: String, onVerified: () throws -> Void = {}) async throws {
        let remote = try GroceryDocument(data: await transport.download(key: key))
        try onVerified()
        syncError = nil
        let sent = library.pending
        if !remote.conflicts(since: library.server, changes: sent).isEmpty {
            review = remote
            return
        }
        var saved = remote
        if !sent.isEmpty {
            let full = try remote.applying(sent).data()
            saved = try GroceryDocument(data: await transport.upload(full, key: key))
            guard saved.acknowledges(sent) else { throw GroceryFailure.format }
        }
        try commit(GroceryLibrary(server: saved, pending: library.pending.subtracting(sent), lastSync: Date()))
    }
}
