import Foundation

@main
struct LabAssessmentTests {
    static func check(_ value: String, _ reference: String, _ expected: LabAssessment,
                      flag: String = "", unit: String = "mg/dL") {
        let row = LabRow(name: "Synthetic assay", value: value, unit: unit, reference: reference, flag: flag)
        let actual = row.assessment
        precondition(actual == expected,
                     "Expected \(expected), got \(actual) for \(value) against \(reference) with flag \(flag)")
        let flagged: [LabAssessment] = [.high, .low, .flagged, .conflict]
        precondition(actual.isFlagged == flagged.contains(expected))
    }

    static func testFullPanel() throws {
        let text = """
        Alkaline Phosphatase 02 88 129* 03/05/2023 IU/L 41-116
        Urinalysis, Routine
        Specific Gravity 02 1.017 1.020 03/05/2023 1.005-1.030
        Urine-Color 02 Straw Yellow 03/05/2023 Yellow
        Appearance 02 Cloudy Abnormal Clear 03/05/2023 Clear
        Protein 02 Trace Negative 03/05/2023 Negative/Trace
        Glucose 02 Negative 2+ 03/05/2023 Negative
        Occult Blood 02 Negative Negative 03/05/2023 Negative
        Bilirubin 02 Negative Trace 03/05/2023 Negative
        Urobilinogen,Semi-Qn 02 0.6 0.3 03/05/2023 mg/dL 0.2-1.0
        Nitrite, Urine 02 Negative Positive 03/05/2023 Negative
        Microscopic Examination 02 See below: See below: 03/05/2023
        WBC 02 1-3 None seen 03/05/2023 /hpf 0-5
        RBC 02 None seen 2-4 03/05/2023 /hpf 0-2
        Epithelial Cells (non renal) 02 1-5 5-10 03/05/2023 /hpf 0-10
        Casts 02 None seen None seen 03/05/2023 /lpf None seen
        Bacteria 02 None seen Few 03/05/2023 None seen/Few
        Hepatitis B Surf Ab Quant 02 43.1 87.2 03/05/2023 mIU/mL Immunity>10
        """
        let scan = LabExtraction(pages: [text])
        precondition(scan.rows.count == 16 && scan.rows.allSatisfy { $0.validationMessage == nil })
        precondition(scan.rows.first?.value == "88" && scan.rows.first?.flag == "")
        precondition(scan.rows.last?.reference == "Immunity>10")
        precondition(scan.rows.filter { $0.assessment.isFlagged }.map(\.name) == ["Appearance (urine)"])
        let blood = LabRow(name: "Glucose", value: "88", unit: "mg/dL")
        let saved = LabReport(collectionDay: DateComponents(year: 2023, month: 6, day: 2), rows: [blood])
        let review = try ReportReview(saved: saved, scan: scan, reports: [saved])
        let merged = try review.applying(Set(review.suggestions.map(\.id))).checked(against: [saved])
        precondition(merged.rows.count == 17 && merged.rows.first == blood)
        precondition(merged.rows.contains { $0.name == "Glucose (urine)" && $0.value == "Negative" })
        let again = try ReportReview(saved: merged, scan: scan, reports: [merged])
        precondition(again.suggestions.isEmpty && again.conflicts.isEmpty)
        precondition(LabParser.rows(in: ["WBC 02 1-3 None seen 03/05/2023 /hpf 0-5"]).isEmpty)
    }

    static func testGuidance() {
        let mchc = LabRow(name: "MCHC", value: "30", unit: "g/dL", reference: "32-36", flag: "Low")
        let vitamin = LabRow(name: "Vitamin D, 25-hydroxy", value: "23", unit: "ng/mL", reference: "30-90", flag: "Low")
        let ph = LabRow(name: "Urine pH", value: "8.8", unit: "Unitless", flag: "High")
        let esterase = LabRow(name: "WBC esterase (urine)", value: "2+", unit: "Unitless", flag: "Abnormal")
        let ketones = LabRow(name: "Ketones (urine)", value: "2+", unit: "Unitless", flag: "Abnormal")
        let glucose = LabRow(name: "Glucose", value: "93", unit: "mg/dL", reference: "70-99")
        let report = LabReport(collectionDay: DateComponents(year: 2024, month: 4, day: 4),
                               rows: [mchc, vitamin, ph, esterase, ketones, glucose])
        let guides = report.rows.compactMap { LabGuide.make($0, report: report, age: 40) }
        let translated = report.rows.compactMap { LabGuide.make($0, report: report, age: 40, chinese: true) }
        precondition(translated.count == 5)
        for (original, zh) in zip(guides, translated) {
            precondition(original.row == zh.row && original.meaning != zh.meaning && original.action != zh.action)
            precondition(original.question != zh.question && (original.urgent == nil) == (zh.urgent == nil))
        }
        precondition(translated[1].action.contains("600 IU") && translated[1].meaning.contains("达到或超过"))
        precondition(translated[4].context.contains("血糖 93 mg/dL") && translated[4].urgent!.contains("急救"))
        precondition(guides.count == 5 && guides.allSatisfy { !$0.action.isEmpty && !$0.links.isEmpty })
        precondition(guides[1].meaning.contains("at or above") && guides[1].action.contains("600 IU"))
        precondition(LabGuide.make(vitamin, report: report, age: 71)!.action.contains("800 IU"))
        precondition(!LabGuide.make(vitamin, report: report, age: nil)!.action.contains("IU"))
        precondition(guides[2].context.contains("2+") && guides[4].context.contains("93 mg/dL"))
        precondition(guides[4].urgent != nil && guides[0].context.isEmpty)
        var other = report
        other.rows = [glucose]
        precondition(LabGuide.make(ketones, report: other, age: nil) == nil)
        var changed = vitamin
        changed.unit = "mg/dL"
        other.rows = [changed]
        precondition(LabGuide.make(changed, report: other, age: 22) == nil)
        changed.unit = "ng/mL"
        changed.value = "45"
        other.rows = [changed]
        precondition(changed.assessment == .conflict && LabGuide.make(changed, report: other, age: 22) == nil)
        changed.value = "14"
        other.rows = [changed]
        precondition(LabGuide.make(changed, report: other, age: 22)!.meaning.contains("below"))
    }

    static func testScreeningPanel() throws {
        let page = """
        Date collected: 04/15/2022
        Date reported: 04/20/2022
        IGP, Aptima HPV, rfx 16/18,45
        INTERPRETATION    HPV RESULTS
        NIL   NEGATIVE FOR INTRAEPITHELIAL LESION OR MALIGNANCY. [a], (01)    HPV Aptima [c], (01)
        Positive
        Specimen Adequacy (01)
        Satisfactory for evaluation.
        HPV Genotype Reflex
        Criteria met, see HPV Genotype results.
        HPV Genotype 16 (01)
        Positive
        HPV Genotype 18, 45 (01)
        Negative
        [a] HPV Genotype 16 Negative
        """
        let scan = LabExtraction(pages: [page])
        precondition(scan.rows.map(\.name) == ["Pap cytology", "HPV Aptima", "HPV Genotype 16", "HPV Genotype 18,45"])
        precondition(scan.rows.map(\.assessment.isFlagged) == [false, true, true, false])
        precondition(scan.rows[0].specimenNote == "Satisfactory for evaluation.")
        precondition(LabLine.candidates([page]).isEmpty)
        var original = LabReport(attachment: .pdf, fingerprint: "synthetic")
        let pending = original
        original.date = scan.date
        original.rows = scan.rows
        let reviewed = try original.checked(against: [pending])
        precondition(reviewed.collectionDay?.day == 15 && reviewed.id == pending.id)
        let loaded = try JSONDecoder().decode(LabReport.self, from: JSONEncoder().encode(reviewed))
        precondition(loaded == reviewed && loaded.flaggedCount == 2)
        precondition(LabSeries.grouped([loaded]).flatMap(\.points).allSatisfy { $0.exactValue == nil })
        let gap = "INTERPRETATION HPV RESULTS\nHPV Aptima\nHPV Genotype 16 (02)\nNegative\nHPV Genotype 18,45\nnot performed"
        let found = LabParser.rows(in: [gap])
        precondition(found.map(\.name) == ["HPV Genotype 16"])
        precondition(LabParser.rows(in: ["Previous results\nHPV Aptima Positive"]).isEmpty)
        precondition(LabParser.rows(in: ["INTERPRETATION HPV RESULTS\nHPV Aptima Negative"]).first?.assessment == .reportedNormal)
    }

    static func testChineseDisplay() {
        precondition(LabChinese.matches("HbA1c", "糖化"))
        precondition(LabChinese.matches("Glucose (urine)", "尿糖"))
        precondition(!LabChinese.matches("Glucose", "尿糖"))
        precondition(LabChinese.names["HPV Genotype 18,45"] == "HPV 18型和45型（合并检测）")
        precondition(LabChinese.both("Positive", enabled: true) == "Positive · 阳性")
        precondition(LabChinese.both("Negative", enabled: true) == "Negative · 阴性")
        precondition(LabChinese.both("Negative", enabled: false) == "Negative")
        precondition(LabChinese.term("Negative for intraepithelial lesion or malignancy") == "未见上皮内病变或恶性肿瘤")
        precondition(LabChinese.term("Satisfactory for evaluation.") == "标本符合评估要求。")
        precondition(LabChinese.term("None seen/Few") == "未见或少量")
        for literal in ["3+", "<0.3", "0-5", "Invalid", "Not positive", "9.4 %"] {
            precondition(LabChinese.both(literal, enabled: true) == literal)
        }
        let row = LabRow(name: "RBC (urine)", value: "None seen", unit: "/hpf")
        precondition(row.resultText(true) == "None seen /hpf · 未见")
        precondition(row.resultText(false) == "None seen /hpf")
        precondition(row.value == "None seen" && row.cleaned() == row)
    }

    static func main() throws {
        testChineseDisplay()
        try testScreeningPanel()
        testGuidance()
        try testFullPanel()
        try testReportReview()
        // Closed intervals include both endpoints, including signed and fractional limits.
        check("2", "2-8", .inRange)
        check("8", "2 – 8", .inRange)
        check("1.99", "2 to 8", .low)
        check("8.01", "2.00–8.00 mg/dL", .high)
        check("-3.5", "-3.5 to -1.5", .inRange)
        check("-4", "-3.5 - -1.5", .low)
        check("+1.5", "-1.0–+1.0", .high)
        check("0.5", "0.25-0.5 %", .inRange, unit: "%")

        // Equality changes classification at strict and inclusive limits.
        check("4", "<4", .high)
        check("4", "≤ 4", .inRange)
        check("4", "<=4", .inRange)
        check("4", "> 4", .low)
        check("4", "≥4", .inRange)
        check("4", ">= 4", .inRange)
        check("4", "> OR = 4 mg/dL", .inRange)
        check("3.99", "> OR = 4", .low)
        check("8.9", "(2-8)", .high)
        check("4", "< = 4", .inRange)
        check("5", "2–8", .conflict, flag: "[HH]")
        check("5", "Not Estab.", .unassessed)
        check("5", "", .reportedNormal, flag: "N")
        check("1", "2-8", .low, flag: "AB")
        check("5", "", .high, flag: "↑↑")

        // A censored measurement represents all possible values on its side of the bound.
        check("<2", "2-8", .low)
        check("≤2", "2-8", .unassessed)
        check(">8", "2-8", .high)
        check("≥8", "2-8", .unassessed)
        check("<5", "2-8", .unassessed)
        check(">5", "2-8", .unassessed)
        check("<4", "<4", .inRange)
        check("≤4", "<4", .unassessed)
        check("≥4", "<4", .high)
        check(">4", "≥4", .inRange)
        check("≥4", ">4", .unassessed)
        check("≤4", ">4", .low)

        for reference in ["", "unknown", "8-2", "2-8 or 10-12", "2-8 mg/L", "2-8 (adult) 3-7 (child)"] {
            check("5", reference, .unassessed)
        }
        for flag in ["H", "HH", "AH", "↑", "High Panic", "(H)"] {
            check("5", "", .high, flag: flag)
        }
        for flag in ["L", "LL", "AL", "↓", "[L]"] {
            check("5", "", .low, flag: flag)
        }
        for flag in ["A", "AB"] { check("5", "", .flagged, flag: flag) }
        check("9", "2-8", .high, flag: "H")
        check("1", "2-8", .conflict, flag: "H")
        check("5", "2-8", .conflict, flag: "L")
        check("9", "2-8", .conflict, flag: "Normal")

        // Historical lab flags are verbatim source data. Reassessing must not normalize
        // the stored flag or freeze a derived assessment into the archive.
        let original = LabRow(name: "Synthetic assay", value: "9.00", unit: "mg/dL",
                              reference: "2–8", flag: "[L]", page: 3)
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        let before = try encoder.encode(original)
        let restored = try JSONDecoder().decode(LabRow.self, from: before)
        precondition(restored.assessment == .conflict && restored == original)
        let after = try encoder.encode(restored)
        precondition(before == after && !String(decoding: after, as: UTF8.self).contains("assessment"))

        // An older report keeps its own limits, even if the same number has a
        // different interpretation in a more recent report.
        let rows = LabParser.rows(in: ["HbA1c 5.9H% 4.8–5.6\nHDL 35 mg/dL [L] ≥ 40\nLDL 100 mg/dL"])
        precondition(rows.map(\.assessment) == [.high, .low, .unassessed])
        let early = LabReport(collectionDay: .init(year: 2023, month: 2, day: 8), rows: rows)
        var newer = LabReport(collectionDay: .init(year: 2024, month: 8, day: 2), rows: [
            LabRow(name: "HbA1c", value: "5.9", unit: "%", reference: "4.0–6.0")
        ])
        let archive = try JSONEncoder().encode([newer, early])
        let reports = try JSONDecoder().decode([LabReport].self, from: archive)
        let series = LabSeries.grouped(reports)
        precondition(reports.map(\.flaggedCount) == [0, 2])
        precondition(series.first?.points.map(\.row.assessment) == [.inRange, .high])
        precondition(series.filter { $0.latestAssessment.isFlagged }.map(\.name) == ["HDL cholesterol"])
        newer.rows[0].reference = "4.0–5.6"
        precondition(LabSeries.grouped([early, newer]).first?.latestAssessment == .high)
        precondition(LabSeries.grouped([early]).first?.latestAssessment == .high)
        print("Lab assessment tests passed")
    }

    static func testReportReview() throws {
        let day = DateComponents(year: 2024, month: 1, day: 19)
        let blood = LabRow(name: "WBC", value: "6.8", unit: "K/uL")
        let ph = LabRow(name: "Urine pH", value: "9.0", unit: "Unitless")
        let saved = LabReport(lab: "Sample", collectionDay: day, rows: [blood, ph],
                              attachment: .pdf, fingerprint: "same source")
        let scan = LabExtraction(pages: ["""
        Collected: 01/19/2024
        Urinalysis
        Test Current Result and Flag Previous Result and Date
        pH 01 9.0 High 6.3 05/07/2022 5.0-7.5
        WBC Esterase 01 2+ Abnormal Negative 05/07/2022 Negative
        Ketones 01 4+ Abnormal Trace 05/07/2022 Negative
        WBC 6.8 K/uL
        """])
        let change = try ReportReview(saved: saved, scan: scan, reports: [saved])
        precondition(change.suggestions.count == 3 && change.conflicts.isEmpty)
        precondition(change.applying([]) == saved)
        precondition(change.applying([ph.id]).rows[1].flag == "High")
        let complete = try change.applying(Set(change.suggestions.map(\.id))).checked(against: [saved])
        precondition(complete.id == saved.id && complete.fingerprint == saved.fingerprint)
        precondition(complete.rows.first == blood && complete.rows[1].id == ph.id && complete.flaggedCount == 3)
        precondition(complete.rows.dropFirst().map(\.assessmentTitle) == ["High", "Abnormal", "Abnormal"])
        let series = LabSeries.grouped([complete])
        precondition(series.count == 4 && series.filter { $0.latestAssessment.isFlagged }.count == 3)
        for item in series where item.points.first!.row.isUrineGradeTest {
            precondition(item.points.first!.exactValue == nil)
            precondition(["2+", "4+"].contains(item.points.first!.row.displayValue))
        }
        let repeated = try ReportReview(saved: complete, scan: scan, reports: [complete])
        precondition(repeated.suggestions.isEmpty && repeated.conflicts.isEmpty)
        var conflict = scan
        conflict.rows[0].value = "6.1"
        let guarded = try ReportReview(saved: saved, scan: conflict, reports: [saved])
        precondition(guarded.conflicts == ["Urine pH"] && !guarded.suggestions.contains(where: { $0.id == ph.id }))
        conflict.date = Date(timeIntervalSince1970: 0)
        do {
            _ = try ReportReview(saved: saved, scan: conflict, reports: [saved])
            preconditionFailure("Incorrect collection date accepted")
        } catch is LabIssue {}
        let manual = LabRow(name: "Ketones", value: "2 +", flag: "Abnormal")
        precondition(manual.validationMessage == nil && manual.cleaned().unit == "Unitless" && manual.cleaned().value == "2+")
        precondition(LabRow(name: "HbA1c", value: "2+", unit: "%").validationMessage != nil)
        precondition(LabRow(name: "Ketones", value: "2").validationMessage != nil)
        precondition(LabRow(name: "Ketones", value: "Negative", reference: "Negative").assessment == .inRange)
        precondition(LabRow(name: "WBC esterase (urine)", value: "Trace").assessment == .unassessed)
        precondition(LabLine.candidates(["WBC Esterase 01 2+ Abnormal 7 K/uL\nKetones01 4+ Abnormal\nPH01 9.0 High"]).isEmpty)
    }
}
