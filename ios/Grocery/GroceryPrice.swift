import Foundation

/// Keep the website's editable text, including currency, package descriptions and manual prices.
struct GroceryPrice: Codable, Equatable, Hashable {
    var price = ""
    var weight = ""
    var unitPrice = ""
    var salePrice = ""
    var discount = ""
    var saleUnitPrice = ""

    var fields: [String: String] {
        ["price": price, "weight": weight, "unitPrice": unitPrice, "salePrice": salePrice,
         "discount": discount, "saleUnitPrice": saleUnitPrice]
    }

    var hasPrice: Bool {
        [price, unitPrice, salePrice, saleUnitPrice].contains { !Self.clean($0).isEmpty }
    }

    var calculated: Self {
        var result = self
        let package = Self.quantity(weight)
        result.salePrice = discountedPrice ?? salePrice
        result.unitPrice = Self.unitText(price, package) ?? unitPrice
        result.saleUnitPrice = Self.unitText(result.salePrice, package) ?? saleUnitPrice
        return result
    }

    var formatted: Self {
        var result = Self(fields: fields)
        result.price = Self.withCurrency(result.price)
        let currency = Self.money(result.price)?.currency ?? "$"
        result.salePrice = Self.withCurrency(result.salePrice, currency)
        if let reduction = Self.reduction(result.discount, currency) {
            result.discount = Self.moneyText(reduction.amount, reduction.currency) + " off"
        }
        return result.calculated
    }

    var effectivePrice: String {
        let sale = discountedPrice ?? salePrice
        return sale.isEmpty ? price : sale
    }

    var effectiveUnitPrice: String {
        let result = calculated
        return result.salePrice.isEmpty && result.saleUnitPrice.isEmpty ? result.unitPrice : result.saleUnitPrice
    }

    /// Compare unrounded values within a single currency and dimension. A manual unit price
    /// is useful when the shopper knows the shelf rate but not the package size.
    var comparison: (unit: String, amount: Double)? {
        let sale = discountedPrice ?? salePrice
        let useSale = !sale.isEmpty || !saleUnitPrice.isEmpty
        if let pack = Self.quantity(weight), !pack.unit.isEmpty,
           let cost = Self.money(useSale ? sale : price) {
            let amount = cost.amount / pack.amount
            guard amount.isFinite && amount > 0 else { return nil }
            return ("\(cost.currency)::\(pack.unit)", amount)
        }
        guard let manual = Self.money(useSale ? saleUnitPrice : unitPrice), manual.suffix.hasPrefix("/"),
              let measure = Self.measure(Self.clean(String(manual.suffix.dropFirst())).lowercased()) else { return nil }
        let amount = manual.amount / measure.amount
        guard amount.isFinite && amount > 0 else { return nil }
        return ("\(manual.currency)::\(measure.unit)", amount)
    }
}

extension GroceryPrice {
    init(fields: [String: String]) {
        let values = fields.mapValues(Self.clean)
        self.init(price: values["price"] ?? "", weight: values["weight"] ?? "",
                  unitPrice: values["unitPrice"] ?? "", salePrice: values["salePrice"] ?? "",
                  discount: values["discount"] ?? "", saleUnitPrice: values["saleUnitPrice"] ?? "")
    }

    private static func clean(_ text: String) -> String {
        let value = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return value == "Not listed" ? "" : value
    }

    private static func withCurrency(_ value: String, _ currency: String = "$") -> String {
        guard let first = value.first, first.isNumber || first == "." else { return value }
        return currency + value
    }

    private typealias Money = (currency: String, amount: Double, suffix: String)
    private static let amountPattern = #/([$€£]?)\s*([0-9]+(?:\.[0-9]+)?|\.[0-9]+)\s*(.*)/#

    private static func money(_ value: String, _ currency: String = "$") -> Money? {
        guard !value.isEmpty else { return nil }
        let raw = clean(value).replacingOccurrences(of: ",", with: "")
        guard let match = raw.wholeMatch(of: amountPattern),
              let amount = Double(match.2), amount.isFinite, amount > 0 else { return nil }
        return (match.1.isEmpty ? currency : String(match.1), amount, String(match.3))
    }

    private static func reduction(_ value: String, _ currency: String) -> Money? {
        guard let result = money(value, currency),
              ["", "off", "discount"].contains(result.suffix.lowercased()) else { return nil }
        return result
    }

    private static func moneyText(_ amount: Double, _ currency: String) -> String {
        var text = String(format: "%.2f", amount)
        while text.last == "0" { text.removeLast() }
        if text.last == "." { text.removeLast() }
        return currency + text
    }

    private var discountedPrice: String? {
        guard !discount.isEmpty, let cost = Self.money(price),
              let reduction = Self.reduction(discount, cost.currency), reduction.currency == cost.currency,
              reduction.amount < cost.amount else { return nil }
        let sale = Self.moneyText(cost.amount - reduction.amount, cost.currency)
        return cost.suffix.isEmpty ? sale : sale + " " + cost.suffix
    }

    private typealias Quantity = (unit: String, amount: Double)

    // Use the same basis as the website for mass and US liquid volume. Keep counts distinct.
    private static func measure(_ unit: String) -> Quantity? {
        switch unit {
        case "lb", "lbs", "pound", "pounds": return ("lb", 1)
        case "oz", "ounce", "ounces": return ("lb", 1 / 16)
        case "g", "gram", "grams": return ("lb", 1 / 453.59237)
        case "kg", "kilogram", "kilograms": return ("lb", 1000 / 453.59237)
        case "fl oz", "floz", "fluid ounce", "fluid ounces": return ("fl oz", 1)
        case "gal", "gallon", "gallons": return ("fl oz", 128)
        case "qt", "quart", "quarts": return ("fl oz", 32)
        case "pt", "pint", "pints": return ("fl oz", 16)
        case "l", "liter", "liters", "litre", "litres": return ("fl oz", 1000 / 29.5735295625)
        case "ml", "milliliter", "milliliters", "millilitre", "millilitres": return ("fl oz", 1 / 29.5735295625)
        case "egg", "eggs", "each egg": return ("egg", 1)
        case "each", "item", "items", "piece", "pieces", "pc", "pcs", "count", "ct": return ("each", 1)
        case "box", "boxes": return ("box", 1)
        case "bunch", "bunches": return ("bunch", 1)
        case "bag", "bags", "bottle", "bottles", "can", "cans", "pack", "packs", "bundle", "bundles":
            return (unit.hasSuffix("s") ? String(unit.dropLast()) : unit, 1)
        case "个", "根", "枚", "只", "颗", "条", "袋", "盒", "瓶", "包", "把", "罐", "片", "卷", "顿", "块", "箱":
            return (unit, 1)
        default: return nil
        }
    }

    // A multipack can be written as "2/40 oz" or "40 oz × 2 count".
    private static let packagePattern = #/([0-9]+(?:\.[0-9]+)?)\s*(?:[/x×]\s*([0-9]+(?:\.[0-9]+)?)\s*)?(fl\s?oz|fluid ounces?|[a-z]+|[个根枚只颗条袋盒瓶包把罐片卷顿块箱])(?:\s*[×x]\s*([0-9]+)\s*(?:count|ct)?)?/#

    private static func quantity(_ value: String) -> Quantity? {
        guard !value.isEmpty else { return nil }
        let raw = clean(value).lowercased().replacingOccurrences(of: ",", with: "")
        if let amount = Double(raw), amount.isFinite, amount > 0 { return ("", amount) }
        guard !raw.hasPrefix("-") else { return nil }
        var first: Quantity?
        for match in raw.matches(of: packagePattern) {
            guard let size = Double(match.1), let measure = measure(String(match.3)) else { continue }
            let count = Double(match.2 ?? match.4 ?? "1") ?? 1
            let amount = size * count * measure.amount
            guard amount.isFinite, amount > 0 else { continue }
            // Egg cartons often list both weight and egg count.
            if measure.unit == "egg" { return ("egg", amount) }
            if first == nil { first = (measure.unit, amount) }
        }
        return first
    }

    private static func unitText(_ price: String, _ package: Quantity?) -> String? {
        guard let package, let cost = money(price) else { return nil }
        let amount = cost.amount / package.amount
        guard amount.isFinite && amount > 0 else { return nil }
        let text = String(format: amount < 0.01 ? "%.3f" : "%.2f", amount)
        return cost.currency + text + (package.unit.isEmpty ? "" : " / " + package.unit)
    }
}
