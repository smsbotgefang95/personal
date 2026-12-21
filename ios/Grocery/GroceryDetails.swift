import SwiftUI

struct GroceryDetail: View {
    let store: GroceryStore
    let id: String
    @Environment(\.dismiss) private var dismiss
    @State private var editing = false
    @State private var addingPrice = false
    @State private var deleting = false

    var body: some View {
        Group {
            if let product = store.item(id) {
                List {
                    Section {
                        VStack(spacing: 6) {
                            GroceryPhoto(product: product, size: 132)
                            Text(product.title).font(.title2.bold())
                            if !product.subtitle.isEmpty { Text(product.subtitle).foregroundStyle(.secondary) }
                            if !product.info.brand.isEmpty { Text(product.info.brand).font(.subheadline.bold()).foregroundStyle(Color.market) }
                        }.multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.vertical, 6)
                        Picker("Shopping status", selection: Binding(get: { product.status }, set: { store.setStatus($0, for: product) })) {
                            ForEach(ShoppingStatus.allCases) { Text($0.label).tag($0) }
                        }.pickerStyle(.segmented)
                        Toggle("Weekly staple", isOn: Binding(get: { product.weekly }, set: { _ in store.toggleWeekly(product) }))
                    } footer: {
                        Text("After you finish a trip, bought staples return to To buy.")
                    }
                    Section("Item details") {
                        LabeledContent("Category", value: product.category.label)
                        if !product.info.madeIn.isEmpty { LabeledContent("Made in", value: product.info.madeIn) }
                        if !product.info.stores.isEmpty { LabeledContent("Stores", value: product.info.stores) }
                        ForEach(product.storeNumbers.keys.sorted(), id: \.self) { name in
                            LabeledContent("\(name.capitalized) item #", value: product.storeNumbers[name] ?? "")
                        }
                        if !product.info.facts.weight.isEmpty { LabeledContent("Package", value: product.info.facts.weight) }
                    }
                    prices(product)
                    if !product.nutrition.isEmpty || !product.glycemicIndex.isEmpty {
                        Section("Nutrition") {
                            ForEach(product.nutrition, id: \.label) { LabeledContent($0.label, value: $0.value) }
                            if !product.glycemicIndex.isEmpty { LabeledContent("Glycemic index", value: product.glycemicIndex) }
                        }
                    }
                    Section {
                        Toggle("In Later collection", isOn: Binding(get: { product.later }, set: { _ in store.move(product) }))
                    } footer: {
                        Text("Later is a collection. The shopping list includes every item marked To buy or Bought, even items in Later.")
                    }
                    Button("Delete item", role: .destructive) { deleting = true }
                        .confirmationDialog("Delete \(product.title) from all lists?", isPresented: $deleting, titleVisibility: .visible) {
                            Button("Delete item", role: .destructive) {
                                store.remove(product)
                                if store.item(id) == nil { dismiss() }
                            }
                        }
                }
                .navigationTitle("Item").navigationBarTitleDisplayMode(.inline)
                .toolbar { Button("Edit") { editing = true } }
                .sheet(isPresented: $editing) { GroceryEditor(store: store, product: product) }
                .sheet(isPresented: $addingPrice) { StorePriceEditor(store: store, product: product) }
            } else {
                ContentUnavailableView("Item removed", systemImage: "basket")
            }
        }.groceryErrors(store)
    }

    @ViewBuilder private func prices(_ product: GroceryItem) -> some View {
        let current = product.info.facts
        let comparisons = ([current] + product.history.map(\.facts)).compactMap(\.comparison)
        Section("Price comparison") {
            if current.hasPrice {
                PriceLine(facts: current, title: "Current price", detail: product.info.stores,
                          comparisons: comparisons)
            }
            Button("Record a store price", systemImage: "plus.circle") { addingPrice = true }
        }
        if !product.history.isEmpty {
            Section("Price history") {
                ForEach(product.history) { observation in
                    let stores = observation.stores.joined(separator: ", ")
                    let detail = [observation.date.isEmpty ? "Date unknown" : observation.date, observation.facts.weight]
                        .filter { !$0.isEmpty }.joined(separator: " · ")
                    PriceLine(facts: observation.facts, title: stores.isEmpty ? "Store unknown" : stores,
                              detail: detail, comparisons: comparisons)
                }
            }
        }
    }
}

private struct PriceLine: View {
    let facts: GroceryPrice
    let title: String
    let detail: String
    let comparisons: [(unit: String, amount: Double)]

    var best: Bool {
        guard let value = facts.comparison else { return false }
        let like = comparisons.filter { $0.unit == value.unit }
        return like.contains { $0.amount > value.amount } && !like.contains { $0.amount < value.amount }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(title).font(.headline)
            if !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(.secondary) }
            if !facts.salePrice.isEmpty && !facts.price.isEmpty {
                Text("Regular \(facts.price)   \(facts.discount)").font(.caption).foregroundStyle(.secondary)
            }
            let label = [facts.salePrice.isEmpty ? "" : "Sale", facts.effectivePrice, facts.effectiveUnitPrice]
                .filter { !$0.isEmpty }.joined(separator: "  ")
            Text(label).font(.body.weight(.semibold)).foregroundStyle(Color.market)
            if best { Label("Lowest unit price", systemImage: "checkmark.seal.fill").font(.caption.bold()).foregroundStyle(Color.market) }
        }.padding(.vertical, 4)
    }
}

struct GroceryEditor: View {
    let store: GroceryStore
    let product: GroceryItem?
    @State private var draft: GroceryDraft
    @State private var later: Bool
    @State private var weekly = false
    @State private var date = Date()
    @State private var duplicate: GroceryItem?

    private var storeOptions: [String] {
        var seen = Set<String>()
        let names = draft.storeList + store.items.flatMap { $0.info.storeList }
        return names.filter { seen.insert($0.lowercased()).inserted }
            .sorted { $0.localizedStandardCompare($1) == .orderedAscending }
    }

    private func selection(for name: String) -> Binding<Bool> {
        Binding {
            draft.storeList.contains { $0.lowercased() == name.lowercased() }
        } set: { selected in
            var names = draft.storeList.filter { $0.lowercased() != name.lowercased() }
            if selected { names.append(name) }
            draft.stores = names.joined(separator: ", ")
        }
    }
    @Environment(\.dismiss) private var dismiss

    init(store: GroceryStore, product: GroceryItem? = nil, later: Bool = false, initialName: String = "") {
        self.store = store
        self.product = product
        let isChinese = initialName.range(of: #"[一-鿿]"#, options: .regularExpression) != nil
        _draft = State(initialValue: product?.info ?? GroceryDraft(english: isChinese ? "" : initialName, chinese: isChinese ? initialName : ""))
        _later = State(initialValue: later)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Product") {
                    TextField("English name", text: $draft.english)
                    TextField("Chinese name", text: $draft.chinese)
                    TextField("Brand", text: $draft.brand)
                    Picker("Category", selection: $draft.category) {
                        ForEach(store.categories.filter { $0.name == draft.category || !["Uncategorized Items", "加工食品_干货"].contains($0.name) }) { group in
                            Text("\(group.emoji) \(group.label)").tag(group.name)
                        }
                    }.pickerStyle(.navigationLink)
                    TextField("Made in", text: $draft.madeIn)
                    Menu {
                        ForEach(storeOptions, id: \.self) { name in
                            Toggle(name, isOn: selection(for: name))
                        }
                        if storeOptions.isEmpty { Text("Enter a store below") }
                    } label: {
                        HStack {
                            Text("Stores")
                            Spacer()
                            Text(draft.storeList.isEmpty ? "Choose" : "\(draft.storeList.count) selected")
                            Image(systemName: "chevron.down")
                        }.contentShape(Rectangle())
                    }
                    .menuActionDismissBehavior(.disabled)
                    TextField("Type store names separated by commas", text: $draft.stores, axis: .vertical)
                        .accessibilityLabel("Store names")
                }
                if product == nil {
                    Section {
                        Picker("Add to", selection: $later) {
                            Text("Shopping list").tag(false)
                            Text("Later").tag(true)
                        }
                        Toggle("Weekly staple", isOn: $weekly)
                    } footer: {
                        if weekly && later { Text("Weekly staples in Later also appear on the shopping list.") }
                    }
                }
                PriceFields(facts: $draft.facts, date: $date)
            }
            .navigationTitle(product == nil ? "Add item" : "Edit item")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save() }.disabled(draft.name.isEmpty || draft == product?.info)
                }
            }
            .alert("Already in your catalog", isPresented: Binding(get: { duplicate != nil }, set: { if !$0 { duplicate = nil } }),
                   presenting: duplicate) { existing in
                Button("Add existing to list") {
                    store.setStatus(.needed, for: existing)
                    if store.saveError == nil { dismiss() }
                }
                Button("Keep editing", role: .cancel) {}
            } message: { item in
                Text("Use \(item.info.name) with its saved details, or change the name or brand to add another item.")
            }
            .groceryErrors(store)
        }
    }

    private func save() {
        if product == nil, let existing = store.items.first(where: {
            $0.info.name.lowercased() == draft.name.lowercased() && $0.info.brand.lowercased() == draft.brand.trimmed.lowercased()
        }) {
            duplicate = existing
            return
        }
        if store.save(draft, original: product, later: later, weekly: weekly, date: date) { dismiss() }
    }
}

private struct StorePriceEditor: View {
    let store: GroceryStore
    let product: GroceryItem
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var facts = GroceryPrice()
    @State private var date = Date()

    var body: some View {
        NavigationStack {
            Form {
                Section(product.title) { TextField("Store name", text: $name) }
                PriceFields(facts: $facts, date: $date)
            }
            .onAppear { facts.weight = product.info.facts.weight }
            .navigationTitle("Record price").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        if store.addStorePrice(facts, store: name, for: product.id, date: date) { dismiss() }
                    }.disabled(name.trimmed.isEmpty || !facts.hasPrice)
                }
            }
            .groceryErrors(store)
        }
    }
}

private struct PriceFields: View {
    @Binding var facts: GroceryPrice
    @Binding var date: Date

    var body: some View {
        Section("Pricing") {
            field("Price", "5.99", $facts.price)
            field("Package", "2 lb or 12 eggs", $facts.weight)
            field("Discount", "1.00 off", $facts.discount)
            if facts.discount.trimmed.isEmpty {
                field("Sale price", "4.99", $facts.salePrice)
            } else if !facts.formatted.salePrice.isEmpty {
                LabeledContent("Sale price", value: facts.formatted.salePrice)
            }
            let automatic = GroceryPrice(price: facts.price, weight: facts.weight, salePrice: facts.salePrice,
                                         discount: facts.discount).formatted
            if !automatic.unitPrice.isEmpty { LabeledContent("Unit price", value: automatic.unitPrice) }
            else { field("Unit price", "$2.50 / lb", $facts.unitPrice) }
            if !automatic.saleUnitPrice.isEmpty { LabeledContent("Sale unit price", value: automatic.saleUnitPrice) }
            else if !facts.salePrice.isEmpty || !facts.saleUnitPrice.isEmpty {
                field("Sale unit price", "$2.10 / lb", $facts.saleUnitPrice)
            }
            DatePicker("Price date", selection: $date, displayedComponents: .date)
        }
        .onChange(of: facts.discount) { _, _ in
            facts.salePrice = ""
            facts.saleUnitPrice = ""
        }
        .onChange(of: facts.salePrice) { _, _ in facts.saleUnitPrice = "" }
        .onChange(of: facts.price) { _, _ in
            facts.unitPrice = ""
            if !facts.discount.isEmpty { facts.salePrice = ""; facts.saleUnitPrice = "" }
        }
        .onChange(of: facts.weight) { _, _ in facts.unitPrice = ""; facts.saleUnitPrice = "" }
    }

    private func field(_ label: String, _ hint: String, _ value: Binding<String>) -> some View {
        LabeledContent(label) {
            TextField(hint, text: value).multilineTextAlignment(.trailing).autocorrectionDisabled()
                .textInputAutocapitalization(.never).accessibilityLabel(label)
        }
    }
}
