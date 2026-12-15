import SwiftUI
import ImageIO

private enum CollectionTab: String, CaseIterable {
    case trip = "Shopping list", all = "All items", later = "Later"
}

private struct Filters: Equatable {
    var store = ""
    var category = ""
    var brand = ""
    var country = ""
    var weekly = false
    var organic = false
    var priceOrder = false

    func includes(_ product: GroceryItem) -> Bool {
        (store.isEmpty || product.info.storeList.contains(store))
        && (brand.isEmpty || product.info.brand == brand)
        && (country.isEmpty || product.info.madeIn == country)
        && (category.isEmpty || product.category.group == category)
        && (!weekly || product.weekly) && (!organic || product.organic)
    }
}

private enum GrocerySheet: String, Identifiable {
    case sync, filters, add
    var id: Self { self }
}

struct GroceryHome: View {
    let store: GroceryStore
    @State private var tab: CollectionTab = .trip
    @State private var query = ""
    @State private var filters = Filters()
    @State private var sheet: GrocerySheet?
    @State private var finishing = false
    @FocusState private var searching: Bool

    private var bought: Int { store.items.filter { $0.status == .bought }.count }
    private var needed: Int { store.items.filter { $0.status == .needed }.count }
    private var filtered: Bool { filters != Filters() }
    private var alertSync: Bool { store.needsReview || store.syncError != nil }

    private var results: [GroceryItem] {
        var found = store.items.filter { item in
            if tab == .later && !item.later { return false }
            if tab == .trip && item.status == .saved { return false }
            return filters.includes(item) && item.matches(query)
        }
        if filters.priceOrder {
            found.sort {
                let left = $0.info.facts.comparison ?? ("~", .infinity)
                let right = $1.info.facts.comparison ?? ("~", .infinity)
                return (left.0, left.1) < (right.0, right.1)
            }
        } else {
            let ranks = Dictionary(uniqueKeysWithValues: store.categories.enumerated().map { ($1.name, $0) })
            found.sort { (ranks[$0.category.name] ?? 999) < (ranks[$1.category.name] ?? 999) }
        }
        return found
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                header
                Picker("Collection", selection: $tab) {
                    ForEach(CollectionTab.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.bottom, 12)
                searchBar
                if alertSync {
                    Button(store.needsReview ? "Review sync conflicts" : "Sync needs attention", systemImage: "exclamationmark.triangle") {
                        sheet = .sync
                    }.font(.subheadline.weight(.medium)).padding(.top, 8)
                }
                let visible = results
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 0) {
                        if tab == .trip && bought + needed > 0 { progress }
                        if visible.isEmpty { emptyState }
                        ForEach(ShoppingStatus.allCases) { status in
                            let rows = visible.filter { $0.status == status }
                            if !rows.isEmpty { section(status, rows) }
                        }
                        if tab == .trip && query.trimmed.isEmpty && !filtered {
                            Button {
                                tab = .all
                            } label: {
                                Label("Browse all \(store.items.count) items", systemImage: "square.grid.2x2")
                                    .font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 52)
                            }
                            .padding(.top, 8)
                        }
                    }
                    .padding(.horizontal, 16).padding(.bottom, 28)
                }
                .scrollDismissesKeyboard(.interactively)
                .refreshable { await store.sync() }
                .id(tab)
            }
            .background(Color.canvas.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: String.self) { id in GroceryDetail(store: store, id: id) }
            .sheet(item: $sheet) { selected in
                switch selected {
                case .add: GroceryEditor(store: store, later: tab == .later, initialName: query.trimmed)
                case .filters: FilterView(store: store, filters: $filters)
                case .sync: GrocerySyncView(store: store)
                }
            }
            .confirmationDialog("Finish shopping?", isPresented: $finishing, titleVisibility: .visible) {
                Button("Finish trip") { store.finishTrip() }
            } message: {
                Text("All \(bought) bought items are included, even those hidden by filters. Weekly staples return to To buy. Other items move to Saved.")
            }
            .groceryErrors(store)
        }
    }

    private var header: some View {
        HStack(spacing: 10) {
            Image(systemName: "basket.fill").font(.title2).foregroundStyle(Color.market)
            Text("Grocery").font(.system(.largeTitle, design: .rounded, weight: .bold))
                .minimumScaleFactor(0.65).lineLimit(1)
            Spacer()
            Button { sheet = .sync } label: {
                Group {
                    if store.busy { ProgressView() }
                    else { Image(systemName: store.connected ? "arrow.triangle.2.circlepath" : "icloud") }
                }.frame(width: 44, height: 44).background(Color.surface, in: Circle())
            }.accessibilityLabel(store.connected ? "Sync devices" : "Connect to website")
            Button { sheet = .add } label: {
                Image(systemName: "plus").font(.title3.bold()).frame(width: 44, height: 44)
                    .foregroundStyle(Color.canvas).background(Color.market, in: Circle())
            }.accessibilityLabel("Add item")
        }.padding(.horizontal, 18).padding(.vertical, 14)
    }

    private var searchBar: some View {
        HStack(spacing: 10) {
            HStack {
                Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                TextField("Search items or stores", text: $query).focused($searching)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.search)
                if !query.isEmpty {
                    Button { query = "" } label: {
                        Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary).frame(width: 40, height: 44)
                    }.accessibilityLabel("Clear search")
                }
            }
            .padding(.leading, 14).frame(minHeight: 46)
            .background(Color.surface, in: RoundedRectangle(cornerRadius: 15))
            Button { sheet = .filters } label: {
                Image(systemName: "slider.horizontal.3").font(.title3)
                    .foregroundStyle(filtered ? Color.canvas : .market)
                    .frame(width: 46, height: 46)
                    .background(filtered ? Color.market : .surface, in: RoundedRectangle(cornerRadius: 15))
            }.accessibilityLabel(filtered ? "Filters applied" : "Filters and sort")
        }.padding(.horizontal, 16).padding(.bottom, 3)
    }

    private var progress: some View {
        VStack(spacing: 3) {
            HStack {
                Text("\(bought) of \(bought + needed) bought").font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
                Spacer()
                Button("Finish trip") { finishing = true }
                    .font(.subheadline.bold()).frame(minHeight: 44).disabled(bought == 0)
            }
            ProgressView(value: Double(bought), total: Double(max(1, bought + needed))).tint(.market)
        }.padding(.top, 6).padding(.horizontal, 3)
    }

    private func section(_ status: ShoppingStatus, _ rows: [GroceryItem]) -> some View {
        Section {
            ForEach(rows) { product in
                let first = product.id == rows.first?.id
                let last = product.id == rows.last?.id
                VStack(alignment: .leading, spacing: 0) {
                    GroceryRow(store: store, product: product)
                    if !last { Divider().padding(.leading, 60) }
                }
                .background(Color.surface, in: UnevenRoundedRectangle(topLeadingRadius: first ? 20 : 0,
                    bottomLeadingRadius: last ? 20 : 0, bottomTrailingRadius: last ? 20 : 0, topTrailingRadius: first ? 20 : 0))
            }
        } header: {
            HStack(spacing: 8) {
                Text(status.label).font(.system(.title3, design: .rounded, weight: .bold))
                Text("\(rows.count)").font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
                Spacer()
                if filtered && status == results.first(where: { $0.status == .needed })?.status {
                    Button("Clear filters") { filters = Filters() }.font(.subheadline)
                }
            }.padding(.top, 19).padding(.bottom, 9).padding(.horizontal, 3)
        }
    }

    private var emptyState: some View {
        ContentUnavailableView {
            Label(filtered || !query.isEmpty ? "No matching items" : "Your list is clear", systemImage: "basket")
        } description: {
            if filtered { Text("Try clearing the filters.") }
            else if tab == .trip { Text("Choose from the catalog or add a new item.") }
        } actions: {
            if filtered { Button("Clear filters") { filters = Filters() } }
            if tab != .all { Button("Search all items") { tab = .all } }
            Button("Add item") { sheet = .add }
        }.padding(.top, 20)
    }
}

private struct GroceryRow: View {
    let store: GroceryStore
    let product: GroceryItem
    @Environment(\.dynamicTypeSize) private var typeSize

    private var symbol: String {
        switch product.status {
        case .bought: return "checkmark.circle.fill"
        case .needed: return "circle"
        case .saved: return "plus.circle"
        }
    }

    private var action: String {
        switch product.status {
        case .bought: return "Mark to buy"
        case .needed: return "Mark bought"
        case .saved: return "Add to shopping list"
        }
    }

    var body: some View {
        HStack(spacing: 5) {
            Button {
                store.setStatus(product.status == .needed ? .bought : .needed, for: product)
            } label: {
                Image(systemName: symbol).font(.system(size: 26, weight: .medium))
                    .foregroundStyle(product.status == .needed ? Color.secondary.opacity(0.65) : Color.market)
                    .frame(width: 46, height: 54).contentShape(Rectangle())
            }
            .accessibilityLabel("\(action), \(product.title)")
            .sensoryFeedback(.selection, trigger: product.status)
            NavigationLink(value: product.id) {
                HStack(spacing: 11) {
                    if !typeSize.isAccessibilitySize { GroceryPhoto(product: product, size: 55) }
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 4) {
                            Text(product.title).font(.headline).strikethrough(product.status == .bought)
                            if product.weekly {
                                Image(systemName: "repeat").font(.caption.bold()).foregroundStyle(Color.market)
                                    .accessibilityLabel("Weekly staple")
                            }
                        }
                        if !product.subtitle.isEmpty {
                            Text(product.subtitle).font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                        }
                        let detail = [product.info.stores, product.info.facts.weight].filter { !$0.isEmpty }.joined(separator: " · ")
                        if !detail.isEmpty { Text(detail).font(.caption).foregroundStyle(.secondary) }
                        let price = product.info.facts
                        if price.hasPrice {
                            ViewThatFits(in: .horizontal) {
                                HStack(spacing: 7) { priceLabels(price) }
                                VStack(alignment: .leading, spacing: 2) { priceLabels(price) }
                            }
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(.tertiary)
                }.contentShape(Rectangle()).opacity(product.status == .bought ? 0.62 : 1)
            }
            .buttonStyle(.plain)
            .contextMenu {
                ForEach(ShoppingStatus.allCases.filter { $0 != product.status }) { choice in
                    Button(choice.label) { store.setStatus(choice, for: product) }
                }
                Button(product.weekly ? "Remove weekly staple" : "Make weekly staple", systemImage: "repeat") {
                    store.toggleWeekly(product)
                }
            }
        }.padding(.leading, 4).padding(.trailing, 14).padding(.vertical, 13)
    }

    @ViewBuilder private func priceLabels(_ price: GroceryPrice) -> some View {
        if !price.effectivePrice.isEmpty {
            Text(price.effectivePrice).font(.subheadline.bold()).foregroundStyle(Color.market)
        }
        if !price.effectiveUnitPrice.isEmpty {
            Text(price.effectiveUnitPrice).font(.caption.weight(.medium)).foregroundStyle(.secondary)
        }
    }
}

struct GroceryPhoto: View {
    let product: GroceryItem
    let size: CGFloat
    @State private var image: UIImage?

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().scaledToFit()
            } else { Text(product.category.emoji).font(.system(size: size * 0.55)) }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
        .task(id: product.photoFile + product.customPhoto) {
            let file = product.photoFile, photo = product.customPhoto
            let result = await Task.detached(priority: .userInitiated) {
                Self.load(file: file, photo: photo)
            }.value
            if !Task.isCancelled { image = result }
        }
    }

    private nonisolated static func load(file: String, photo: String) -> UIImage? {
        var data: Data?
        if photo.hasPrefix("data:image/"), let start = photo.range(of: ";base64,") {
            data = Data(base64Encoded: String(photo[start.upperBound...]))
        }
        if data == nil, !file.isEmpty, let url = Bundle.main.url(forResource: file, withExtension: nil, subdirectory: "food") {
            data = try? Data(contentsOf: url)
            if file.hasSuffix(".svg"), let dataString = data.flatMap({ String(data: $0, encoding: .utf8) }),
               let start = dataString.range(of: ";base64,"), let end = dataString[start.upperBound...].firstIndex(of: "\"") {
                data = Data(base64Encoded: String(dataString[start.upperBound..<end]), options: .ignoreUnknownCharacters)
            }
        }
        guard let data, let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                        kCGImageSourceCreateThumbnailWithTransform: true,
                                        kCGImageSourceThumbnailMaxPixelSize: 440]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary).map { UIImage(cgImage: $0) }
    }
}

private struct FilterView: View {
    let store: GroceryStore
    @Binding var filters: Filters
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    options("Store", store.items.flatMap { $0.info.storeList }, $filters.store)
                    options("Category", store.items.map { $0.category.group }, $filters.category)
                    options("Brand", store.items.map { $0.info.brand }, $filters.brand)
                    options("Made in", store.items.map { $0.info.madeIn }, $filters.country)
                }
                Toggle("Weekly staples", isOn: $filters.weekly)
                Toggle("Organic only", isOn: $filters.organic)
                Section {
                    Toggle("Lowest unit price first", isOn: $filters.priceOrder)
                } footer: { Text("Prices are grouped by currency and unit. Items without a comparable price appear last.") }
                Button("Clear filters") { filters = Filters() }.disabled(filters == Filters())
            }
            .navigationTitle("Filters and sort").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }
    }

    private func options(_ title: String, _ values: [String], _ selection: Binding<String>) -> some View {
        Picker(title, selection: selection) {
            Text("All").tag("")
            ForEach(Set(values).filter { !$0.isEmpty }.sorted(), id: \.self) { Text($0).tag($0) }
        }
    }
}
