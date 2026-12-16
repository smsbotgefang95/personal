import Foundation

/// Derived only from reviewed fields in this row. Do not save a classification,
/// apply a later report's limits, or assume a general target for an analyte.
enum LabAssessment: Equatable, Sendable {
    case high, low, flagged, conflict, inRange, reportedNormal, unassessed

    var isFlagged: Bool {
        switch self {
        case .high, .low, .flagged, .conflict: true
        case .inRange, .reportedNormal, .unassessed: false
        }
    }

    var title: String {
        switch self {
        case .high: "High"
        case .low: "Low"
        case .flagged: "Lab flag"
        case .conflict: "Check original"
        case .inRange: "In range"
        case .reportedNormal: "Lab marked normal"
        case .unassessed: "Not assessed"
        }
    }

    private static func printed(_ text: String) -> Self? {
        let flag = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "()[]"))
            .uppercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")
        switch flag {
        case "H", "HH", "AH", "HIGH", "HIGH PANIC", "CRITICAL HIGH", "↑", "↑↑", "▲", "⬆", "H*": return .high
        case "L", "LL", "AL", "LOW", "LOW PANIC", "CRITICAL LOW", "↓", "↓↓", "▼", "⬇", "L*": return .low
        case "A", "AB", "ABNORMAL", "*", "**", "CRITICAL", "PANIC": return .flagged
        case "N", "NORMAL", "WNL": return .reportedNormal
        case "", "-", "—": return nil
        default: return .unassessed
        }
    }

    static func evaluate(_ row: LabRow) -> Self {
        let indication = printed(row.flag)
        if row.isUrineGradeTest {
            // A grade is categorical. Preserve the lab's call including an
            // explicit Abnormal, never interpret a plus sign as a number.
            if let indication { return indication }
            if row.reference.caseInsensitiveCompare("Negative") == .orderedSame {
                if row.value.caseInsensitiveCompare("Negative") == .orderedSame { return .inRange }
                if ["1+", "2+", "3+", "4+"].contains(row.value) { return .flagged }
            }
        }
        guard let value = Interval.result(row.value),
              let reference = Interval.reference(row.reference, unit: row.unit) else {
            return indication ?? .unassessed
        }
        let comparison = value.compare(to: reference)
        guard let indication else { return comparison }
        if comparison == .unassessed { return indication }
        switch indication {
        case .high, .low: return comparison == indication ? indication : .conflict
        case .flagged: return comparison == .inRange ? .conflict : comparison
        case .reportedNormal: return comparison == .inRange ? .inRange : .conflict
        case .unassessed: return comparison.isFlagged ? comparison : .unassessed
        case .inRange, .conflict: return .unassessed
        }
    }

    /// A qualified measurement is a set of possible numbers. Only label it high,
    /// low or in range when *every* possible number gives the same answer.
    private struct Interval {
        struct Bound {
            let number: Decimal
            let inclusive: Bool

            func entirelyBefore(_ other: Bound) -> Bool {
                number < other.number || (number == other.number && (!inclusive || !other.inclusive))
            }
        }

        let lower: Bound?
        let upper: Bound?

        func compare(to range: Interval) -> LabAssessment {
            if let upper, let minimum = range.lower, upper.entirelyBefore(minimum) { return .low }
            if let lower, let maximum = range.upper, maximum.entirelyBefore(lower) { return .high }
            if let minimum = range.lower {
                guard let lower, lower.number > minimum.number ||
                    (lower.number == minimum.number && (!lower.inclusive || minimum.inclusive)) else { return .unassessed }
            }
            if let maximum = range.upper {
                guard let upper, upper.number < maximum.number ||
                    (upper.number == maximum.number && (!upper.inclusive || maximum.inclusive)) else { return .unassessed }
            }
            return .inRange
        }

        private static let number = #"([+\-−]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+))"#
        private static let measurement = try! NSRegularExpression(pattern: #"^([<>]=?|[≤≥])?\s*"# + number + #"\z"#)
        private static let pair = try! NSRegularExpression(pattern: "^" + number + #"\s*(?:[-–—−]|\bto\b)\s*"# + number + #"\z"#, options: .caseInsensitive)
        private static let limit = try! NSRegularExpression(pattern: #"^([<>](?:\s*(?:or\s*)?=)?|[≤≥])\s*"# + number + #"\z"#, options: .caseInsensitive)

        private static func captures(_ expression: NSRegularExpression, in text: String) -> (String, String)? {
            guard let match = expression.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
                  let last = Range(match.range(at: 2), in: text) else { return nil }
            return (Range(match.range(at: 1), in: text).map { String(text[$0]) } ?? "", String(text[last]))
        }

        private static func decimal(_ raw: String) -> Decimal? {
            guard raw.count <= 38 else { return nil }
            return Decimal(string: raw.replacingOccurrences(of: "−", with: "-"), locale: Locale(identifier: "en_US_POSIX"))
        }

        private static func single(_ captures: (String, String)?) -> Interval? {
            guard let (op, digits) = captures, let value = decimal(digits) else { return nil }
            let bound = Bound(number: value, inclusive: op != "<" && op != ">")
            switch op.first {
            case "<", "≤": return Interval(lower: nil, upper: bound)
            case ">", "≥": return Interval(lower: bound, upper: nil)
            default: return Interval(lower: bound, upper: bound)
            }
        }

        static func result(_ raw: String) -> Interval? {
            guard raw.utf8.count <= 64 else { return nil }
            return single(captures(measurement, in: raw.trimmingCharacters(in: .whitespacesAndNewlines)))
        }

        static func reference(_ raw: String, unit: String) -> Interval? {
            guard !raw.isEmpty, raw.utf8.count <= 160 else { return nil }
            var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            if text.hasPrefix("("), text.hasSuffix(")") {
                text = String(text.dropFirst().dropLast()).trimmingCharacters(in: .whitespaces)
            }
            let suffix = unit.trimmingCharacters(in: .whitespacesAndNewlines)
            // Units that don't match the recorded value require review. Never convert them.
            if !suffix.isEmpty, text.hasSuffix(suffix),
               suffix.contains(where: \.isLetter) || suffix == "%" {
                text = String(text.dropLast(suffix.count)).trimmingCharacters(in: .whitespaces)
            }
            if let (a, b) = captures(pair, in: text), let low = decimal(a), let high = decimal(b), low <= high {
                return Interval(lower: Bound(number: low, inclusive: true), upper: Bound(number: high, inclusive: true))
            }
            return single(captures(limit, in: text))
        }
    }
}

extension LabRow {
    var assessment: LabAssessment { LabAssessment.evaluate(self) }

    var assessmentTitle: String {
        if assessment == .flagged && ["A", "AB", "ABNORMAL"].contains(flag
            .trimmingCharacters(in: CharacterSet(charactersIn: "()[] \t")).uppercased()) {
            return "Abnormal"
        }
        return assessment.title
    }
}

extension LabSeries {
    var latestAssessment: LabAssessment { points.first?.row.assessment ?? .unassessed }
}

extension LabReport {
    var flaggedCount: Int { rows.filter { $0.assessment.isFlagged }.count }
}
