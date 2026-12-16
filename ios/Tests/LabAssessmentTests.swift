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

    static func main() throws {
        try testUrineReview()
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

    static func testUrineReview() throws {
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
        WBC 9.3 K/uL
        """])
        let change = try UrineReview(saved: saved, scan: scan, reports: [saved])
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
        let repeated = try UrineReview(saved: complete, scan: scan, reports: [complete])
        precondition(repeated.suggestions.isEmpty && repeated.conflicts.isEmpty)
        var conflict = scan
        conflict.rows[0].value = "6.1"
        let guarded = try UrineReview(saved: saved, scan: conflict, reports: [saved])
        precondition(guarded.conflicts == ["Urine pH"] && !guarded.suggestions.contains(where: { $0.id == ph.id }))
        conflict.date = Date(timeIntervalSince1970: 0)
        do {
            _ = try UrineReview(saved: saved, scan: conflict, reports: [saved])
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
