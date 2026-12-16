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
        if row.isHPV {
            let positive = row.value.lowercased() == "positive"
            guard positive || row.value.lowercased() == "negative" else { return .unassessed }
            if let indication, indication.isFlagged != positive { return .conflict }
            return positive ? .flagged : .reportedNormal
        }
        if row.name == "Pap cytology", row.value.lowercased() == "negative for intraepithelial lesion or malignancy" {
            return indication?.isFlagged == true ? .conflict : .reportedNormal
        }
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
        if isScreening && assessment == .reportedNormal { return "Negative" }
        if isHPV && assessment == .flagged { return "Flagged" }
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

/// Educational text is computed from the selected report, never persisted.
/// Only support the exact analyte and direction that the guidance covers.
struct LabGuide: Identifiable {
    let row: LabRow
    let meaning: String
    let context: String
    let action: String
    let question: String
    let urgent: String?
    let links: [(String, String)]
    var id: UUID { row.id }

    static func make(_ row: LabRow, report: LabReport, age: Int?) -> LabGuide? {
        guard report.date != nil, report.rows.contains(row), row.assessment.isFlagged,
              row.assessment != .conflict, row.validationMessage == nil else { return nil }
        let unit = LabParser.unitKey(row.unit)
        func related(_ names: [String]) -> String {
            names.compactMap { name -> String? in
                let matches = report.rows.filter { $0.name == name && $0.assessment != .conflict }
                guard matches.count == 1, let other = matches.first else { return nil }
                let label = other.name == "Glucose" ? "Blood glucose" : other.name
                let limits = other.reference.isEmpty ? "" : " (lab reference \(other.reference))"
                return "\(label) \(other.displayValue)\(limits)"
            }.joined(separator: "\n")
        }
        let urinary = ("NIDDK • Urinary symptoms", "https://www.niddk.nih.gov/health-information/urologic-diseases/bladder-infection-uti-in-adults/symptoms-causes")
        let seekCare = "Contact a clinician today for burning or frequent urination. Seek urgent care for urinary symptoms with fever, chills, side or back pain, or vomiting."
        switch (row.name, row.assessment) {
        case ("MCHC", .low) where ["g/dL", "g/L"].contains(unit):
            return LabGuide(row: row,
                meaning: "MCHC measures how concentrated hemoglobin is inside red blood cells. Yours was below the lab’s range. Low iron is one possible cause. This result alone can’t diagnose anemia or iron deficiency.",
                context: related(["Hemoglobin", "MCV", "Ferritin"]),
                action: "Pair a plant source of iron, such as lentils or beans, with a vitamin C source like tomatoes or an orange. Check with your clinician before starting iron supplements.",
                question: "Do my other blood counts suggest I need a repeat blood count or ferritin test to check my iron stores?",
                urgent: nil,
                links: [("MedlinePlus • Red blood cell indices", "https://medlineplus.gov/lab-tests/red-blood-cell-rbc-indices/"),
                        ("NHLBI • Checking iron levels", "https://www.nhlbi.nih.gov/health/anemia/iron-deficiency-anemia"),
                        ("NIH • Iron in food", "https://ods.od.nih.gov/factsheets/Iron-Consumer/")])
        case ("Vitamin D, 25-hydroxy", .low) where ["ng/mL", "nmol/L"].contains(unit):
            let threshold = unit == "ng/mL" ? 20.0 : 50.0
            var detail = "The lab marked your vitamin D level low. Vitamin D helps your body absorb calcium for bone health."
            if let number = Double(row.value), number.isFinite, number >= 0, number < threshold * 2.5 {
                let comparison = number >= threshold ? "at or above" : "below"
                detail += " Your result was \(comparison) \(Int(threshold)) \(unit), the level NIH considers adequate for most people. Your personal target may differ."
            }
            var intake = "Look for vitamin D on fortified milk or plant milk labels, or include oily fish such as salmon."
            if let age, (19...120).contains(age) {
                let daily = age > 70 ? "800 IU (20 mcg)" : "600 IU (15 mcg)"
                intake += " For your current age group, NIH recommends \(daily) daily in total from food and supplements. Ask your clinician before adding a supplement."
            }
            return LabGuide(row: row, meaning: detail, context: related(["Calcium"]), action: intake,
                question: "Given my bone health and current supplements, should I repeat this test or change my intake?",
                urgent: nil, links: [("NIH • Vitamin D", "https://ods.od.nih.gov/factsheets/VitaminD-Consumer/")])
        case ("Urine pH", .high) where unit == "Unitless":
            return LabGuide(row: row,
                meaning: "Your urine was more alkaline than the lab’s range. Diet, medicines and sometimes a urinary infection can raise pH. This number alone can’t identify the cause.",
                context: related(["WBC esterase (urine)", "Nitrite (urine)"]),
                action: "Avoid trying to acidify your urine with supplements or cutting out fruits and vegetables. Review your medicines and any urinary symptoms with your clinician.",
                question: "Would a fresh clean-catch urine sample help clarify these results?",
                urgent: seekCare, links: [("MedlinePlus • Urine pH", "https://medlineplus.gov/ency/article/003583.htm"), urinary])
        case ("WBC esterase (urine)", .flagged) where ["1+", "2+", "3+", "4+", "Trace"].contains(row.value):
            return LabGuide(row: row,
                meaning: "This urine strip detected an enzyme associated with white blood cells. The grade describes the strip reaction. Infection or sample contamination can cause a positive reading. It cannot confirm a UTI on its own.",
                context: related(["WBC (urine)", "Nitrite (urine)", "Bacteria (urine)"]),
                action: "Tell your clinician whether you had burning or urgency when the sample was collected and whether you have symptoms now. Ask for clean-catch instructions if you repeat the test.",
                question: "How do the white cell count and nitrite result affect whether I need a urine culture?",
                urgent: seekCare, links: [("MedlinePlus • Leukocyte esterase", "https://medlineplus.gov/ency/article/003584.htm"), urinary])
        case ("Ketones (urine)", .flagged) where ["1+", "2+", "3+", "4+", "Trace"].contains(row.value):
            return LabGuide(row: row,
                meaning: "Your body makes ketones when it uses fat for fuel. Eating very little, restricting carbohydrates, vomiting or insufficient insulin can cause urine ketones. This sample alone can’t tell which applied.",
                context: related(["Glucose", "HbA1c", "Glucose (urine)"]),
                action: "Think back to whether you skipped meals, were ill or ate very few carbohydrates that day. If you were unintentionally missing meals, plan regular meals when well. If you have diabetes and detect ketones now, follow your sick-day plan and contact your care team promptly.",
                question: "Given my glucose results and what I ate before the test, when should I check ketones again?",
                urgent: "Seek emergency care now for high ketones on a current test, fruity breath, trouble breathing or vomiting that prevents you from keeping fluids down.",
                links: [("MedlinePlus • Urine ketones", "https://medlineplus.gov/lab-tests/ketones-in-urine/"),
                        ("CDC • Ketoacidosis warning signs", "https://www.cdc.gov/diabetes/about/diabetic-ketoacidosis.html")])
        default: return nil
        }
    }
}
