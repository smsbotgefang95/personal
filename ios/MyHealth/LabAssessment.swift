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
        guard let comparison = compareWithReport(row) else { return indication ?? .unassessed }
        guard let indication else { return comparison }
        if comparison == .unassessed { return indication }
        switch indication {
        case .high, .low: return comparison == indication || comparison == .flagged ? indication : .conflict
        case .flagged:
            if comparison == .inRange { return .conflict }
            // Keep the printed Abnormal label on categorical and binned results.
            return Interval.result(row.value) == nil ? .flagged : comparison
        case .reportedNormal: return comparison == .inRange ? .inRange : .conflict
        case .unassessed: return comparison.isFlagged ? comparison : .unassessed
        case .inRange, .conflict: return .unassessed
        }
    }

    private static func compareWithReport(_ row: LabRow) -> Self? {
        let reference = row.reference.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !reference.isEmpty else { return nil }
        if let value = Interval.result(row.value) {
            var limit = reference
            // Compare only against the report's own assay cutoff. This does
            // not establish vaccination status or clinical immunity.
            if row.name == "Hepatitis B surface antibody, quantitative",
               row.unit == "mIU/mL", reference.lowercased().hasPrefix("immunity") {
                limit = String(reference.dropFirst("immunity".count)).trimmingCharacters(in: .whitespaces)
                guard limit.hasPrefix(">") || limit.hasPrefix("≥") else { return nil }
            }
            return Interval.reference(limit, unit: row.unit).map { value.compare(to: $0) }
        }

        let urine = row.isUrineTest
        guard urine || ["Hep A Ab, Total", "HBsAg Screen", "Hep B Surface Ab, Qual"].contains(row.name)
        else { return nil }
        func term(_ raw: String) -> String {
            raw.lowercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")
                .replacingOccurrences(of: " /", with: "/").replacingOccurrences(of: "/ ", with: "/")
        }
        let value = term(row.value)
        let expected = term(reference)
        let field = urine && ["hpf", "/hpf", "lpf", "/lpf"].contains(row.unit.lowercased())
        if field, let limits = Interval.reference(reference, unit: row.unit) {
            // A count interval must fit in its entirety. Overlap is inconclusive.
            if ["none", "none seen"].contains(value) {
                let zero = Interval.Bound(number: 0, inclusive: true)
                return Interval(lower: zero, upper: zero).compare(to: limits)
            }
            if value.range(of: #"^\d+\s*[-–—]\s*\d+$"#, options: .regularExpression) != nil,
               let counts = Interval.reference(value, unit: row.unit) {
                return counts.compare(to: limits)
            }
        }
        guard field || row.displayUnit.isEmpty else { return nil }
        switch expected {
        case "negative", "negative/trace":
            if value == "negative" || (value == "trace" && expected == "negative/trace") { return .inRange }
            if value == "positive" || (urine && ["trace", "1+", "2+", "3+", "4+"].contains(value)) {
                return .flagged
            }
        case "none", "none seen", "none seen/few", "<=few", "≤few":
            guard urine else { return nil }
            if ["none", "none seen"].contains(value) { return .inRange }
            if expected.hasSuffix("few") && ["few", "<few"].contains(value) { return .inRange }
        case "yellow", "clear":
            if urine && value == expected { return .inRange }
        default: break
        }
        return nil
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

    func referenceLabel(chinese: Bool) -> String? {
        let printed = reference.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !printed.isEmpty else { return nil }
        return "Reference " + LabChinese.both(printed, enabled: chinese)
    }

    var assessmentTitle: String {
        if flag.isEmpty && !isHPV && assessment == .flagged { return "Outside reference" }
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
        let grade = unit == "Unitless" && ["trace", "1+", "2+", "3+", "4+"].contains(row.value.lowercased())
        let perField = ["hpf", "/hpf"].contains(unit.lowercased())
        switch (row.name, row.assessment) {
        case ("Appearance (urine)", .flagged) where unit == "Unitless" && row.value.lowercased() == "cloudy":
            return LabGuide(row: row,
                meaning: chinese ? "尿液浑浊可能是因为其中有细胞或结晶。仅凭外观无法判断当时是否有感染。" : "Cloudy urine can contain cells or crystals. Appearance alone cannot tell whether you had an infection.",
                context: related(["WBC (urine)", "Bacteria (urine)"]),
                action: chinese ? "回想留取尿样时是否有排尿不适。" : "Check whether you had urinary symptoms when you gave the sample.",
                question: chinese ? "显微镜检查能帮助解释尿液浑浊的原因吗？" : "Did the microscope exam help explain the cloudiness?",
                urgent: seekCare, links: [("MedlinePlus • Urinalysis", "https://medlineplus.gov/ency/article/003579.htm"), urinary])
        case ("Bacteria (urine)", .flagged) where unit == "Unitless" && ["few","many","moderate","1+","2+","3+","4+"].contains(row.value.lowercased()):
            return LabGuide(row: row,
                meaning: chinese ? "尿样中可见细菌。留取尿样时也可能混入细菌，单凭这一项不能确诊感染。" : "Bacteria were seen in the sample. They can enter during collection, so this finding alone cannot confirm an infection.",
                context: related(["WBC (urine)", "Nitrite (urine)"]),
                action: chinese ? "告诉医生当时是否有症状，以及如何留取尿样。" : "Tell your clinician about symptoms at the time and how you collected the urine.",
                question: chinese ? "重新留取清洁中段尿或做尿培养有帮助吗？" : "Would a clean-catch sample or urine culture help clarify this result?",
                urgent: seekCare, links: [("MedlinePlus • Urinalysis", "https://medlineplus.gov/ency/article/003579.htm"), urinary])
        case ("Epithelial Cells (urine)", .flagged) where unit == "Unitless",
             ("Epithelial Cells (urine)", .high) where unit == "Unitless":
            return LabGuide(row: row,
                meaning: chinese ? "泌尿道内壁有上皮细胞。留尿时，周围皮肤的细胞也可能混入尿样。解读时要看细胞类型。" : "Epithelial cells line the urinary tract. Some types can also enter the cup from nearby skin during collection. The cell type matters.",
                context: related(["Bacteria (urine)", "WBC (urine)"]),
                action: chinese ? "查看原报告是否注明上皮细胞的类型。" : "Check whether the original report identifies the type of epithelial cell.",
                question: chinese ? "我需要重新留取清洁中段尿复查吗？" : "Should I repeat the test with a clean-catch sample?",
                urgent: seekCare, links: [("MedlinePlus • Urine epithelial cells", "https://medlineplus.gov/lab-tests/epithelial-cells-in-urine/"), urinary])
        case ("Occult blood (urine)", .flagged) where grade:
            return LabGuide(row: row,
                meaning: chinese ? "尿试纸检测到了血色素反应。显微镜检查可以确认尿中是否有红细胞。" : "The urine strip reacted to a blood pigment. A microscope exam can check whether red blood cells were present.",
                context: related(["RBC (urine)", "Protein (urine)"]),
                action: chinese ? "查看后续复查结果。如果留尿时正值经期或此前做过剧烈运动，请告诉医生。" : "Review any follow-up testing. Mention menstrual bleeding or strenuous exercise around collection if applicable.",
                question: chinese ? "显微镜检查是否确认有红细胞？我还需要复查尿液吗？" : "Was this confirmed by microscopy, and do I need another urine test?",
                urgent: seekCare, links: [("MedlinePlus • Blood in urine", "https://medlineplus.gov/lab-tests/blood-in-urine/"), urinary])
        case ("RBC (urine)", .high) where perField,
             ("RBC (urine)", .flagged) where perField:
            return LabGuide(row: row,
                meaning: chinese ? "尿样中可见红细胞，可能来自肾脏或尿路。经血也可能混入尿样。" : "Red blood cells were seen in the urine. Possible sources include the kidneys or urinary tract. Menstrual blood can also enter a sample.",
                context: related(["Occult blood (urine)", "Protein (urine)"]),
                action: chinese ? "即使当时没有疼痛，也请和医生讨论，并查看之后的尿检是否仍有红细胞。" : "Review this with your clinician even if you had no pain. Check whether later urine tests still showed red cells.",
                question: chinese ? "结合历次尿检结果，我需要进一步检查吗？" : "Does the pattern over time warrant further evaluation?",
                urgent: seekCare, links: [("MedlinePlus • Blood in urine", "https://medlineplus.gov/lab-tests/blood-in-urine/"), urinary])
        case ("WBC (urine)", .high) where perField,
             ("WBC (urine)", .flagged) where perField:
            return LabGuide(row: row,
                meaning: chinese ? "尿中白细胞可提示炎症，感染是可能的原因之一。单凭计数无法确定原因。" : "White blood cells in urine can reflect inflammation. Infection is one possible cause. This count alone cannot identify the cause.",
                context: related(["WBC esterase (urine)", "Nitrite (urine)", "Bacteria (urine)"]),
                action: chinese ? "回顾当时是否有排尿不适，并查看同期尿培养结果。" : "Review any urinary symptoms and urine culture results from that time.",
                question: chinese ? "结合症状和其他尿检结果，我需要做尿培养吗？" : "Would my symptoms and other urine results justify a culture?",
                urgent: seekCare, links: [("MedlinePlus • Urinalysis", "https://medlineplus.gov/ency/article/003579.htm"), urinary])
        case ("Protein (urine)", .flagged) where grade:
            return LabGuide(row: row,
                meaning: chinese ? "尿中检出了蛋白质。剧烈运动或脱水后可能暂时出现尿蛋白，持续出现则可能提示肾脏问题。" : "Protein was detected in the urine. This can be temporary after hard exercise or dehydration. Persistent protein can indicate a kidney problem.",
                context: related(["Specific gravity (urine)", "Creatinine"]),
                action: chinese ? "查看之后的尿检是否仍有尿蛋白。如反复出现，请与医生讨论。" : "Check later urine tests for protein and discuss repeated findings with your clinician.",
                question: chinese ? "需要检测尿白蛋白与肌酐比值来评估尿白蛋白的量吗？" : "Would a urine albumin-to-creatinine ratio help measure the amount?",
                urgent: seekCare, links: [("MedlinePlus • Urine protein", "https://medlineplus.gov/lab-tests/protein-in-urine/"), urinary])
        case ("HbA1c", .high) where unit == "%":
            return LabGuide(row: row,
                meaning: chinese ? "糖化血红蛋白反映约三个月的平均血糖。这次结果高于实验室参考范围，需要结合病史和复查结果解读。" : "A1c reflects average blood sugar over about three months. This result was above the lab’s range. Your history and repeat tests help interpret it.",
                context: related(["Glucose"]),
                action: chinese ? "与医生一起查看近期的糖化血红蛋白和血糖结果。" : "Review newer A1c and glucose results with your clinician.",
                question: chinese ? "何时应复查？适合我的目标值是多少？" : "When should I repeat this test and what target fits me?",
                urgent: nil, links: [("MedlinePlus • HbA1c", "https://medlineplus.gov/lab-tests/hemoglobin-a1c-hba1c-test/")])
        case ("RDW", .high) where unit == "%":
            return LabGuide(row: row,
                meaning: chinese ? "红细胞大小的差异超过了实验室参考范围。仅凭这一项无法诊断贫血。" : "Your red blood cells varied more in size than the lab’s usual range. RDW alone cannot diagnose anemia.",
                context: related(["Hemoglobin", "MCV"]),
                action: chinese ? "结合这次血常规中的血红蛋白和平均红细胞体积（MCV）一起看。" : "Review hemoglobin and average red cell size (MCV) from the same blood count.",
                question: chinese ? "其他血常规结果提示我需要检查铁代谢吗？" : "Do my other blood counts suggest I need iron studies?",
                urgent: nil, links: [("MedlinePlus • RDW", "https://medlineplus.gov/lab-tests/rdw-red-cell-distribution-width/")])
        case ("Calcium", .low) where ["mg/dL","mmol/L"].contains(unit):
            return LabGuide(row: row,
                meaning: chinese ? "血钙低于实验室参考范围。部分钙与白蛋白结合，因此白蛋白水平会影响总钙。" : "Blood calcium was below the lab’s range. Some calcium binds to albumin, so albumin levels can affect total calcium.",
                context: related(["Albumin", "Vitamin D, 25-hydroxy"]),
                action: chinese ? "调整补充剂剂量前，请与医生一起查看后续血钙结果和补充剂清单。" : "Review later calcium tests and your supplement list with your clinician before changing doses.",
                question: chinese ? "需要复查血钙或检测离子钙吗？" : "Should we repeat the test or measure ionized calcium?",
                urgent: nil, links: [("MedlinePlus • Blood calcium", "https://medlineplus.gov/lab-tests/calcium-blood-test/")])
        case ("WBC", .low) where ["10^3/uL","10^9/L"].contains(unit):
            return LabGuide(row: row,
                meaning: chinese ? "血液中的白细胞计数偏低。白细胞帮助抵抗感染。需要结合哪些细胞减少以及持续时间来判断。" : "Your blood white cell count was low. These cells help fight infections. The types of cells affected and how long the count stays low matter.",
                context: related(["Absolute neutrophils", "Neutrophils", "Lymphocytes"]),
                action: chinese ? "与医生一起查看后续血常规、当时的患病情况和用药记录。" : "Review later blood counts, recent illnesses and medicines with your clinician.",
                question: chinese ? "当时的中性粒细胞绝对计数是多少？需要复查吗？" : "What was my absolute neutrophil count, and should we recheck it?",
                urgent: nil, links: [("MedlinePlus • White blood count", "https://medlineplus.gov/lab-tests/white-blood-count-wbc/")])
        case ("Eosinophils", .high) where unit == "%":
            return LabGuide(row: row,
                meaning: chinese ? "嗜酸性粒细胞占白细胞的比例偏高。比例偏高并不一定意味着绝对计数也高。" : "Eosinophils made up a higher share of white cells than usual. A high percentage does not always mean the absolute count is high.",
                context: related(["WBC", "Absolute eosinophils"]),
                action: chinese ? "查看嗜酸性粒细胞绝对计数，并告诉医生当时是否有过敏、哮喘或新用药。" : "Look for the absolute count and mention allergies, asthma or new medicines at the time.",
                question: chinese ? "这次或后续检查的绝对计数是否偏高？" : "Was the absolute count elevated on this or later tests?",
                urgent: nil, links: [("MedlinePlus • Eosinophils", "https://medlineplus.gov/ency/article/003649.htm")])
        case ("HPV Aptima", .flagged) where row.value.lowercased() == "positive":
            return LabGuide(row: row,
                meaning: chinese ? "这份样本检出了高危型人乳头瘤病毒（HPV）。阳性结果不代表确诊癌症。后续安排取决于宫颈细胞学结果和筛查史。" : "The test detected high-risk HPV in this sample. A positive result does not diagnose cancer. Follow-up depends on cervical cell findings and screening history.",
                context: related(["Pap cytology", "HPV Genotype 16", "HPV Genotype 18,45"]),
                action: chinese ? "请确认是否已按建议完成后续检查。如不确定，请尽快联系筛查机构。" : "Check whether you completed the recommended follow-up. If you are unsure, contact your screening clinic promptly.",
                question: chinese ? "根据我的筛查记录，我还需要做什么检查？何时做？" : "Based on my screening history, what follow-up is due and when?",
                urgent: nil, links: [("MedlinePlus • HPV testing", "https://medlineplus.gov/lab-tests/human-papillomavirus-hpv-test/")])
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
            var detail = chinese ? "这次维生素D水平低于报告所列参考范围。维生素D能帮助身体吸收钙，维持骨骼健康。" : "Your vitamin D level was below the reference range on this report. Vitamin D helps your body absorb calcium for bone health."
            if let number = Double(row.value), number.isFinite, number >= 0, number < threshold * 2.5 {
                let comparison = number >= threshold ? "at or above" : "below"
                detail += chinese ? " 你的结果\(number >= threshold ? "达到或超过" : "低于") \(Int(threshold)) \(unit)。美国国立卫生研究院（NIH）指出，达到 \(Int(threshold)) \(unit) 通常就能满足大多数人的需要。你的个人目标可能有所不同。" : " Your result was \(comparison) \(Int(threshold)) \(unit), the level NIH considers adequate for most people. Your personal target may differ."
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
                meaning: chinese ? "尿试纸检测到了与白细胞有关的酶。“微量”或加号表示试纸反应的强度。感染或标本污染都可能导致阳性。仅凭这项结果不能确诊尿路感染。" : "This urine strip detected an enzyme associated with white blood cells. “Trace” or plus signs describe the strength of the strip reaction. Infection or sample contamination can cause a positive reading. It cannot confirm a UTI on its own.",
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

/// Evidence from a reviewed In Range column. A changed row or original invalidates it.
struct LabColumnEvidence: Codable, Equatable, Sendable {
    let fingerprint: String
    let reportID: UUID
    let row: LabRow

    func matches(_ reports: [LabReport]) -> Bool {
        !fingerprint.isEmpty && reports.contains {
            $0.id == reportID && $0.fingerprint == fingerprint && $0.rows.contains(row)
        }
    }
}

/// Context for display only. Never assign the absolute count's limits to a percentage.
struct LabContext: Sendable {
    let title: String
    let chineseTitle: String
    let detail: String
    let chineseDetail: String
    var confirmed = false

    static func index(_ reports: [LabReport], columns: [LabColumnEvidence]) -> [UUID: Self] {
        var result = [UUID: Self]()
        let confirmedIDs = Set(columns.filter { $0.matches(reports) }.map { $0.row.id })
        for report in reports {
            for row in report.rows where row.flag.isEmpty &&
                ["", "not estab.", "not estab"].contains(row.reference.lowercased()) &&
                row.assessment == .unassessed {
                let value = row.value.lowercased()
                if confirmedIDs.contains(row.id) {
                    result[row.id] = Self(title: "In range", chineseTitle: "In range",
                        detail: "The lab listed this result in its In Range column.",
                        chineseDetail: "原报告将此结果列在参考范围内一栏。", confirmed: true)
                } else if row.unit == "%", ["Neutrophils", "Lymphocytes", "Monocytes", "Eosinophils",
                    "Basophils", "Immature granulocytes"].contains(row.name) {
                    let counts = report.rows.filter { $0.name == "Absolute " + row.name.lowercased() }
                    guard counts.count == 1, let count = counts.first,
                          ["10^3/uL", "10^9/L", "K/uL"].contains(LabParser.unitKey(count.unit)),
                          count.assessment == .inRange, !count.reference.isEmpty,
                          report.rows.filter({ $0.name == row.name }).count == 1 else { continue }
                    let measurement = "\(count.displayValue) (\(count.reference))"
                    result[row.id] = Self(title: "Absolute count in range", chineseTitle: "绝对计数在参考范围内",
                        detail: "Same report · \(measurement). The lab gave no range for the percentage.",
                        chineseDetail: "同一报告中的绝对计数为 \(measurement)。实验室未提供百分比参考范围。")
                } else if row.name == "Culture (urine)", value == "no growth" {
                    result[row.id] = Self(title: "Negative culture", chineseTitle: "培养阴性",
                        detail: "The urine culture showed no growth.", chineseDetail: "此次尿培养未见生长。", confirmed: true)
                } else if row.name == "Mucus Threads (urine)", value == "present" {
                    result[row.id] = Self(title: "Amount unknown", chineseTitle: "未注明数量",
                        detail: "Mucus was present. The report gives no amount to assess.",
                        chineseDetail: "尿中可见黏液丝。报告未注明数量，无法判断是否超出范围。")
                } else if row.name == "Hep B Surface Ab, Qual", ["non reactive", "non-reactive"].contains(value),
                          let day = report.date {
                    let later = reports.compactMap { other -> (Date, LabRow)? in
                        guard let date = other.date, date > day else { return nil }
                        let rows = other.rows.filter { $0.name == "Hepatitis B surface antibody, quantitative" }
                        guard rows.count == 1, let test = rows.first, test.unit == "mIU/mL",
                              test.assessment != .conflict else { return nil }
                        return (date, test)
                    }.sorted { $0.0 < $1.0 }
                    guard !later.isEmpty else { continue }
                    func history(_ zh: Bool) -> String {
                        later.map { date, test in
                            let dateText = date.formatted(date: .abbreviated, time: .omitted)
                            let ref = test.reference.isEmpty ? "" : " (\(test.reference))"
                            let label = zh ? ref.replacingOccurrences(of: "Immunity", with: "免疫阈值 ") : ref
                            return "\(dateText) · \(test.displayValue)\(label)"
                        }.joined(separator: "\n")
                    }
                    result[row.id] = Self(title: "Historical result", chineseTitle: "历史结果",
                        detail: "This qualitative result applies to the original sample. Later antibody measurements\n" + history(false),
                        chineseDetail: "这项定性结果仅反映当时的样本。后续表面抗体定量结果\n" + history(true))
                }
            }
        }
        return result
    }
}
