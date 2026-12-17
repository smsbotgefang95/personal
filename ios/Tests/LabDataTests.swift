import Foundation

@main
struct LabDataTests {
    static func rejected(_ report: LabReport, against others: [LabReport] = []) -> Bool {
        do { _ = try report.checked(against: others); return false }
        catch is LabIssue { return true }
        catch { return false }
    }

    static func testTrendUnits() {
        let day = DateComponents(year: 2022, month: 4, day: 7)
        for (name, first, second) in [
            ("Hemoglobin","G/DL","g/dL"), ("RBC","MILL/CMM","x10E6/uL"),
            ("WBC","THDS/CMM","x10E3/uL"), ("Platelets","THOUS/CMM","K/uL"),
            ("RBC (urine)","HPF","/hpf"), ("WBC (urine)","HPF","/hpf"),
            ("A/G ratio","RATIO","Unitless"), ("BUN/creatinine ratio","RATIO","Unitless"),
            ("AST","U/L","IU/L"), ("ALT","U/L","IU/L"), ("ALP","U/L","IU/L"),
            ("eGFR","mL/min/1.73","mL/min/1.73m²"),
            ("eGFR Non-African Amer","mL/min/1.73","mL/min/1.73m2")
        ] {
            let a = LabRow(name: name, value: "1", unit: first)
            let b = LabRow(name: name, value: "2", unit: second)
            precondition(a.seriesID == b.seriesID, name)
            precondition(rejected(LabReport(collectionDay: day, rows: [a,b])))
        }
        let legacy = LabRow(name: "eGFR African Amer", value: "90", unit: "Unitless", reference: ">59", page: 2)
        var partner = LabRow(name: "eGFR Non-African Amer", value: "80", unit: "mL/min/1.73m2", reference: ">59", page: 2)
        let explicit = LabRow(name: legacy.name, value: "95", unit: "mL/min/1.73")
        precondition(legacy.seriesID != explicit.seriesID)
        precondition(legacy.seriesID(in: [legacy,partner]) == explicit.seriesID)
        precondition(explicit.seriesID != partner.seriesID && partner.seriesID != LabRow(name:"eGFR",unit:partner.unit).seriesID)
        partner.page = 1
        precondition(legacy.seriesID(in: [legacy,partner]) == legacy.seriesID)
        partner.page = 2
        partner.reference = ">65"
        precondition(legacy.seriesID(in: [legacy,partner]) == legacy.seriesID)
        precondition(LabRow(name:"RBC",unit:"MILL/CMM").seriesID != LabRow(name:"RBC",unit:"K/uL").seriesID)
        precondition(LabRow(name:"TSH",unit:"mIU/mL").seriesID != LabRow(name:"TSH",unit:"µIU/mL").seriesID)
    }

    static func main() throws {
        testTrendUnits()
        var old = HealthArchive()
        old.profile.name = "Fictional"
        old.lockEnabled = true
        old.useHealth = true
        let legacy = try JSONEncoder().encode(old)
        precondition(!String(decoding: legacy, as: UTF8.self).contains("labReports"))
        let decoded = try JSONDecoder().decode(HealthArchive.self, from: legacy)
        precondition(decoded == old && decoded.labReports == nil)

        let jan = DateComponents(year: 2024, month: 1, day: 27)
        let may = DateComponents(year: 2024, month: 5, day: 15)
        let a1c = LabRow(name: "Hemoglobin A1c", value: " 5.6 ", unit: " % ")
        let lipid = LabRow(name: "Cholesterol, total", value: "155", unit: "mg/dL")
        let first = try LabReport(lab: " Lab ", collectionDay: jan, rows: [lipid, a1c]).checked(against: [])
        precondition(first.lab == "Lab" && first.rows.last?.value == "5.6" && first.rows.last?.name == "HbA1c")
        var second = LabReport(collectionDay: may, rows: [
            LabRow(name: "A1c", value: "<5.0", unit: "%"),
            LabRow(name: "Total cholesterol", value: "161", unit: "mg/dl"),
            LabRow(name: "LDL direct", value: "96", unit: "mg/dL"),
            LabRow(name: "LDL calc", value: "98", unit: "mg/dL")
        ])
        second = try second.checked(against: [first])
        let separate = try LabReport(collectionDay: jan, rows: [
            LabRow(name: "Total cholesterol", value: "4.0", unit: "mmol/L"),
            LabRow(name: "HbA1c", value: "38", unit: "mmol/mol")
        ]).checked(against: [first])
        let series = LabSeries.grouped([first, second, separate])
        precondition(series.count == 6 && series.first?.name == "HbA1c")
        let a1cs = series.first { $0.name == "HbA1c" && $0.unit == "%" }!
        precondition(a1cs.points.map(\.reportID) == [second.id, first.id])
        precondition(a1cs.points.first?.exactValue == nil && a1cs.points.last?.exactValue == 5.6)
        precondition(series.first { $0.id == lipid.seriesID }?.points.map(\.exactValue) == [161, 155])
        precondition(!rejected(second, against: [first, second]))
        precondition(rejected(LabReport(rows: [a1c])))
        precondition(rejected(LabReport(collectionDay: .init(year: 2024, month: 2, day: 31), rows: [lipid])))
        precondition(rejected(LabReport(collectionDay: .init(year: 2999, month: 2, day: 9), rows: [lipid])))
        precondition(rejected(LabReport(collectionDay: jan)))
        precondition(rejected(LabReport(collectionDay: jan, rows: [lipid, second.rows[1]])))
        precondition(rejected(LabReport(collectionDay: jan, rows: [second.rows[1]]), against: [first]))
        for row in [LabRow(name: "", value: "1", unit: "g"), LabRow(name: "x", value: "5,3", unit: "%"),
                    LabRow(name: "x", value: "2"), LabRow(name: "x", value: "1–9", unit: "mg/dL")] {
            precondition(rejected(LabReport(collectionDay: jan, rows: [row])))
        }

        let raw = "Cystatin C 0.93 H mg/L 0.52-1.25"
        let pages = ["Patient: 125\nCollected: 01/27/2024\nHemoglobin A1c 5.6 %", raw]
        let candidates = LabLine.candidates(pages)
        precondition(candidates.count == 2 && candidates.last?.page == 2)
        let line = candidates.last!
        let suggestion = line.backedRow(name: "Cystatin C", value: "0.93", unit: "mg/L",
                                        reference: "0.52-1.25", flag: "H")!
        precondition(suggestion.evidence == raw && suggestion.reference == "0.52-1.25" && suggestion.flag == "H")
        let repeatedUnit = line.backedRow(name: "Cystatin C", value: "0.93 mg/L", unit: "mg/L",
                                          reference: "", flag: "")
        precondition(repeatedUnit?.value == "0.93" && repeatedUnit?.unit == "mg/L")
        let invalidExtras = line.backedRow(name: "Cystatin C", value: "0.93", unit: "mg/L",
                                          reference: "0.52", flag: "L")
        precondition(invalidExtras?.reference == "" && invalidExtras?.flag == "")
        for (text, name, value, unit) in [
            (raw, "Cystatin C", "0.9", "mg/L"), (raw, "Cystatin C", "0.93", "mg/dL"),
            ("Glucose 109 97 mg/dL", "Glucose 109", "97", "mg/dL"),
            ("Glucose 01 mg/dL", "Glucose", "01", "mg/dL"),
            ("Glucose >90 mg/dL", "Glucose", "90", "mg/dL"),
            ("Glucose 70-90 mg/dL", "Glucose", "70", "mg/dL"),
            ("Target 80 mg/dL", "Target", "80", "mg/dL")
        ] {
            precondition(LabLine(page: 1, text: text).backedRow(name: name, value: value, unit: unit,
                                                              reference: "", flag: "") == nil)
        }
        var output = LabExtraction(pages: pages)
        precondition(output.date == first.date && output.rows.count == 1)
        output.integrate(suggestion)
        output.integrate(output.rows[0])
        precondition(output.aiChecked == 2 && output.rows.count == 2)
        var conflict = suggestion
        conflict.value = "2"
        output.integrate(conflict)
        precondition(output.rows.count == 2 && !output.notes.isEmpty && output.rows.last?.value == "0.93")
        print("Lab data tests passed for legacy storage, dates, deduplication, trends and AI source verification")
    }
}
