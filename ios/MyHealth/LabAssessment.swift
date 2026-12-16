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

    static func make(_ row: LabRow, report: LabReport, age: Int?, chinese: Bool = false) -> LabGuide? {
        guard report.date != nil, report.rows.contains(row), row.assessment.isFlagged,
              row.assessment != .conflict, row.validationMessage == nil else { return nil }
        let unit = LabParser.unitKey(row.unit)
        func related(_ names: [String]) -> String {
            names.compactMap { name -> String? in
                let matches = report.rows.filter { $0.name == name && $0.assessment != .conflict }
                guard matches.count == 1, let other = matches.first else { return nil }
                if chinese {
                    let label = LabChinese.names[other.name] ?? other.name
                    let ref = LabChinese.term(other.reference) ?? other.reference
                    let limits = ref.isEmpty ? "" : "（参考范围 \(ref)）"
                    return "\(label) \(other.resultText(true))\(limits)"
                }
                let label = other.name == "Glucose" ? "Blood glucose" : other.name
                let limits = other.reference.isEmpty ? "" : " (lab reference \(other.reference))"
                return "\(label) \(other.displayValue)\(limits)"
            }.joined(separator: "\n")
        }
        let urinary = ("NIDDK • Urinary symptoms", "https://www.niddk.nih.gov/health-information/urologic-diseases/bladder-infection-uti-in-adults/symptoms-causes")
        let seekCare = chinese ? "如果现在排尿时有灼痛或出现尿频，请在今天联系医生。若伴有发热、寒战、腰背部或侧腹部疼痛或呕吐，请尽快就医。" : "Contact a clinician today for burning or frequent urination. Seek urgent care for urinary symptoms with fever, chills, side or back pain, or vomiting."
        switch (row.name, row.assessment) {
        case ("MCHC", .low) where ["g/dL", "g/L"].contains(unit):
            return LabGuide(row: row,
                meaning: chinese ? "MCHC 表示红细胞内血红蛋白的平均浓度。这次结果低于实验室参考范围，缺铁是可能的原因之一。仅凭这一项无法诊断贫血或缺铁。" : "MCHC measures how concentrated hemoglobin is inside red blood cells. Yours was below the lab’s range. Low iron is one possible cause. This result alone can’t diagnose anemia or iron deficiency.",
                context: related(["Hemoglobin", "MCV", "Ferritin"]),
                action: chinese ? "吃扁豆等富含铁的豆类时，可以搭配番茄或橙子等富含维生素C的食物。开始补铁前请先咨询医生。" : "Pair a plant source of iron, such as lentils or beans, with a vitamin C source like tomatoes or an orange. Check with your clinician before starting iron supplements.",
                question: chinese ? "结合其他血常规指标，我是否需要复查血常规或检测铁蛋白，了解体内的铁储备？" : "Do my other blood counts suggest I need a repeat blood count or ferritin test to check my iron stores?",
                urgent: nil,
                links: [("MedlinePlus • Red blood cell indices", "https://medlineplus.gov/lab-tests/red-blood-cell-rbc-indices/"),
                        ("NHLBI • Checking iron levels", "https://www.nhlbi.nih.gov/health/anemia/iron-deficiency-anemia"),
                        ("NIH • Iron in food", "https://ods.od.nih.gov/factsheets/Iron-Consumer/")])
        case ("Vitamin D, 25-hydroxy", .low) where ["ng/mL", "nmol/L"].contains(unit):
            let threshold = unit == "ng/mL" ? 20.0 : 50.0
            var detail = chinese ? "实验室将这次维生素D水平标为偏低。维生素D能帮助身体吸收钙，维持骨骼健康。" : "The lab marked your vitamin D level low. Vitamin D helps your body absorb calcium for bone health."
            if let number = Double(row.value), number.isFinite, number >= 0, number < threshold * 2.5 {
                let comparison = number >= threshold ? "at or above" : "below"
                detail += chinese ? " 你的结果\(number >= threshold ? "达到或超过" : "低于") \(Int(threshold)) \(unit)。美国国立卫生研究院（NIH）认为这一水平对大多数人来说已经足够。你的个人目标可能有所不同。" : " Your result was \(comparison) \(Int(threshold)) \(unit), the level NIH considers adequate for most people. Your personal target may differ."
            }
            var intake = chinese ? "可以查看牛奶或植物奶的营养标签，选择添加了维生素D的产品，也可以吃三文鱼等富含脂肪的鱼类。" : "Look for vitamin D on fortified milk or plant milk labels, or include oily fish such as salmon."
            if let age, (19...120).contains(age) {
                let daily = age > 70 ? "800 IU (20 mcg)" : "600 IU (15 mcg)"
                intake += chinese ? " 根据你目前的年龄，NIH 建议每天从食物和补充剂中总共摄入 \(daily) 维生素D。使用补充剂前请先咨询医生。" : " For your current age group, NIH recommends \(daily) daily in total from food and supplements. Ask your clinician before adding a supplement."
            }
            return LabGuide(row: row, meaning: detail, context: related(["Calcium"]), action: intake,
                question: chinese ? "结合我的骨骼健康状况和目前使用的补充剂，我需要复查维生素D或调整摄入量吗？" : "Given my bone health and current supplements, should I repeat this test or change my intake?",
                urgent: nil, links: [("NIH • Vitamin D", "https://ods.od.nih.gov/factsheets/VitaminD-Consumer/")])
        case ("Urine pH", .high) where unit == "Unitless":
            return LabGuide(row: row,
                meaning: chinese ? "这次尿液的 pH 值高于实验室参考范围，尿液偏碱。饮食、药物以及某些尿路感染都可能使 pH 值升高。仅凭这个数值无法确定原因。" : "Your urine was more alkaline than the lab’s range. Diet, medicines and sometimes a urinary infection can raise pH. This number alone can’t identify the cause.",
                context: related(["WBC esterase (urine)", "Nitrite (urine)"]),
                action: chinese ? "请勿为了降低尿液 pH 值而自行服用补充剂或停吃水果和蔬菜。请与医生讨论正在使用的药物和排尿方面的症状。" : "Avoid trying to acidify your urine with supplements or cutting out fruits and vegetables. Review your medicines and any urinary symptoms with your clinician.",
                question: chinese ? "重新留取一份新鲜的清洁中段尿，是否有助于明确原因？" : "Would a fresh clean-catch urine sample help clarify these results?",
                urgent: seekCare, links: [("MedlinePlus • Urine pH", "https://medlineplus.gov/ency/article/003583.htm"), urinary])
        case ("WBC esterase (urine)", .flagged) where ["1+", "2+", "3+", "4+", "Trace"].contains(row.value):
            return LabGuide(row: row,
                meaning: chinese ? "尿试纸检测到了与白细胞有关的酶。加号表示试纸反应的强度。感染或标本污染都可能导致阳性。仅凭这项结果不能确诊尿路感染。" : "This urine strip detected an enzyme associated with white blood cells. The grade describes the strip reaction. Infection or sample contamination can cause a positive reading. It cannot confirm a UTI on its own.",
                context: related(["WBC (urine)", "Nitrite (urine)", "Bacteria (urine)"]),
                action: chinese ? "告诉医生，采样时是否有排尿灼痛或尿急，以及现在是否仍有症状。复查时可请医护人员指导如何留取清洁中段尿。" : "Tell your clinician whether you had burning or urgency when the sample was collected and whether you have symptoms now. Ask for clean-catch instructions if you repeat the test.",
                question: chinese ? "结合尿白细胞计数和亚硝酸盐结果，我是否需要做尿培养？" : "How do the white cell count and nitrite result affect whether I need a urine culture?",
                urgent: seekCare, links: [("MedlinePlus • Leukocyte esterase", "https://medlineplus.gov/ency/article/003584.htm"), urinary])
        case ("Ketones (urine)", .flagged) where ["1+", "2+", "3+", "4+", "Trace"].contains(row.value):
            return LabGuide(row: row,
                meaning: chinese ? "身体利用脂肪供能时会产生酮体。进食过少、限制碳水化合物、呕吐或胰岛素不足都可能使尿中出现酮体。仅凭这次尿检无法判断具体原因。" : "Your body makes ketones when it uses fat for fuel. Eating very little, restricting carbohydrates, vomiting or insufficient insulin can cause urine ketones. This sample alone can’t tell which applied.",
                context: related(["Glucose", "HbA1c", "Glucose (urine)"]),
                action: chinese ? "回想采样当天是否漏餐、生病或摄入很少的碳水化合物。如果经常无意中漏餐，可在身体状况良好时安排规律进餐。如果你患有糖尿病且现在测出酮体，请按生病期间的管理计划处理，并尽快联系医疗团队。" : "Think back to whether you skipped meals, were ill or ate very few carbohydrates that day. If you were unintentionally missing meals, plan regular meals when well. If you have diabetes and detect ketones now, follow your sick-day plan and contact your care team promptly.",
                question: chinese ? "结合血糖结果和检查前的饮食情况，我什么时候需要复查酮体？" : "Given my glucose results and what I ate before the test, when should I check ketones again?",
                urgent: chinese ? "如果现在测得的酮体水平很高，或出现呼气有水果味、呼吸困难、呕吐到喝下的液体也无法留住等情况，请立即寻求急救。" : "Seek emergency care now for high ketones on a current test, fruity breath, trouble breathing or vomiting that prevents you from keeping fluids down.",
                links: [("MedlinePlus • Urine ketones", "https://medlineplus.gov/lab-tests/ketones-in-urine/"),
                        ("CDC • Ketoacidosis warning signs", "https://www.cdc.gov/diabetes/about/diabetic-ketoacidosis.html")])
        default: return nil
        }
    }
}
