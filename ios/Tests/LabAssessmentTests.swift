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
}
