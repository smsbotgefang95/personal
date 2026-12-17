import Foundation

@main
struct LabParserTests {
    static func main() {
        testScanTables()
        testDamagedScanLabels()
        testAnnualSummary()
        testCodedTable()
        testLabcorp()
        testLabcorpSiteColumn()
        testUrineResults()
        testUrineColumnBoundaries()
        testPortalCards()
        testQuest()
        testPrintedFlagsAndReferences()
        testAmbiguousRows()
        testUnitsAndValues()
        testCollectionDates()
        print("Lab parser tests passed")
    }

    static func testScanTables() {
        let sample = """
        Provider\tCollect Date & Time\tDate of Service
        Office\t04/05/2022 07:42\t04/06/2022
        Diagnostic Test / Results\tResults\tOut of Range\tFlag\tUnits\tRange\tSite\tStat
        Calcium\t9.1\tmg/dL\t8.5-10.5\tABC\tF
        Glucose\t112\tH\t71-99\tmg/dL\tABC\tF
        Creatinine\t0.5-1.2\tmg/dL\tABC\tF
        Potassium\t4-3\tmmol/L\t3.5-5.1\tABC\tF
        LDL Cholesterol Calc\t159mg/dL Borderline High\t-\t-
        UA W/RFLX MICROSCOPIC
        Glucose\tNegative\tNEGATIVE\tABC\tF
        """
        var scan = LabExtraction(pages: [sample])
        precondition(scan.date == LabParser.collectionDate(in: ["Collected 04/05/2022"]))
        precondition(scan.rows.map(\.value) == ["9.1", "112", "Negative"])
        precondition(scan.rows[1].flag == "H" && scan.rows[2].isUrineTest)
        let different = sample.replacingOccurrences(of: "112", with: "172")
            .replacingOccurrences(of: "04/05/2022", with: "04/08/2022")
        scan.reconcileScan(LabExtraction(pages: [different]), pages: [1])
        precondition(scan.date == nil && scan.rows.map(\.value) == ["9.1", "Negative"])
        precondition(!scan.notes.isEmpty)
    }

    static func testDamagedScanLabels() {
        let header = "Test Name\tIN Range\tOUT Range\tReference Range\tLab\n"
        let urine = header + "URINALYSIS\n"
        let sample = urine + """
        Specific Gravity\t1.014\t1.005-1.030\tABC
        H\t5.5\t4.5-8.0\tABC
        Protein\tTrace\tA\tNEGATIVE\tABC
        Red Blood Cells\t8\tH\t0-2\tBPF\tABC
        White Blood Cells\t3\t0-5\tHPE\tABC
        URINE CULTURE
        CULTURE:\tNO GROWIH
        """
        let rows = LabExtraction(pages: [sample]).rows
        precondition(rows.map(\.value) == ["1.014","5.5","Trace","8","3","NO GROWTH"])
        precondition(rows[1].name == "Urine pH" && rows[1].flag.isEmpty)
        precondition(rows[3].unit == "HPF" && rows[3].flag == "H" && rows[4].flag.isEmpty)
        let ambiguous = urine + """
        H\t5.5\t4.5-8.0\tABC
        Red Blood Cells\t8\tH\t0-2\tBPF\tABC
        White Blood Cells\t3\t0-5\tLPF\tABC
        CULTURE:\tNO GROWIH
        """
        precondition(LabExtraction(pages:[ambiguous]).rows.isEmpty)
        let lipid = ".DL Cholesterol\t75\t>=42 mg/dL\tABC\n"
        precondition(LabExtraction(pages:[header + lipid]).rows.isEmpty)
        let paired = header + lipid + "Risk Ratio (CHOL/HDL)\t3.1\t1.5-5.0\tABC"
        precondition(LabExtraction(pages:[paired]).rows.first?.name == "HDL cholesterol")
    }

    static func testAnnualSummary() {
        let pages = ["""
        Lab Tests and Results
        Requested by A on January 1, 2010
        Test: Lipid Panel
        TEST COMPONENT\tYOUR RESULT\tSTANDARD RANGE
        Cholesterol, Total\t210 mg/dL\t100-199
        Requested by B on January 2, 2012
        Test: Urinalysis, Routine
        Glucose\tNegative\tNegative
        """, """
        Protein\tTrace\tNegative/Tra
        ce
        Test: Lipid Panel
        Cholesterol, Total\t170 mg/dL\t100-199
        Test: Hep B Surface Ab
        Hep B Surface Ab, Qual\tNon Reactive
        Requested by C on January 3, 2011
        Test: Lipid Panel
        Cholesterol, Total\t180 mg/dL\t100-199
        """]
        let scan = LabExtraction(pages: pages)
        precondition(scan.requestDate == LabParser.collectionDate(in: ["Collected 01/02/2012"]))
        precondition(scan.date == nil && scan.fallbackDate == nil)
        precondition(scan.rows.map(\.value) == ["Negative","Trace","170","Non Reactive"])
        precondition(scan.rows[0].isUrineTest && scan.rows[1].reference == "Negative/Trace")
        precondition(scan.rows[2].page == 2)
        precondition(LabExtraction(pages: pages + ["Requested by D on unknown"]).rows.isEmpty)
    }

    static func testCodedTable() {
        let page = """
        Diagnostic Test / Result Results Out of Flag Units Range Site Stat
        Hemoglobin C1140 - 6.1 - % <5.7 SML F
        A1c
        MCH H1050 27 - - pg 26-
        33 SML F
        LDL Cholesterol C1640 95 - - mg/dL <130 SML F
        Calc
        LDL Cholesterol 129 Near/Above Optimal 130-
        Calc C1640 159mg/dL Borderline High - - - - - -
        Glucose C1000 90 110 - mg/dL 70-100 SML F
        """
        let rows = LabParser.rows(in: ["", page])
        precondition(rows.map(\.value) == ["6.1", "27", "95"])
        precondition(rows[0].name == "HbA1c" && rows[1].reference == "26-33")
        precondition(rows[2].name == "LDL cholesterol (calculated)" && rows[2].page == 2)
        precondition(LabLine.candidates([page]).isEmpty)
        let note = LabLine(page: 1, text: "Calc C1640 159mg/dL Borderline High")
        precondition(note.backedRow(name: "Calc C1640", value: "159", unit: "mg/dL", reference: "", flag: "") == nil)
    }

    static func testLabcorp() {
        let rows = LabParser.rows(in: ["Cover page", """
        Test Current Result and Flag Previous Result and Date Units Reference Interval
        Glucose 01 109 High 97 07/15/2024 mg/dL 70-99
        WBC01 5.6 6.4 12/03/2023 x10E3/uL 3.4-10.8
        RBC 01 4.51 x10E6/uL 4.14-5.80
        Hemoglobin 01 13.2 g/dL 13.0–17.7
        Hemoglobin A1c 01 5.9 High 5.6 12/03/2023 % 4.8-5.6
        LDL Chol Calc (NIH) 02 112 High mg/dL 0-99
        AST (SGOT) 01 20 IU/L 0-40
        ALT (SGPT) 01 21 IU/L 0-44
        eGFR 103 mL/min/1.73 >59
        Creatinine 0.79 mg/dL 0.76-1.27
        BUN/Creatinine Ratio 14 9-20
        Lymphs (Absolute) 01 2.5 x10E3/uL 0.7-3.1
        Platelets 01 254 x10E3/uL 150-450
        TSH 01 2.15 uIU/mL 0.450-4.500
        Vitamin B12 01 602 pg/mL 232-1245
        """])
        let expected = ["Glucose", "WBC", "RBC", "Hemoglobin", "HbA1c", "LDL cholesterol (calculated)",
                        "AST", "ALT", "eGFR", "Creatinine", "BUN/creatinine ratio", "Absolute lymphocytes",
                        "Platelets", "TSH", "Vitamin B12"]
        precondition(rows.map(\.name) == expected, "Labcorp: \(rows.map(\.name))")
        precondition(rows.allSatisfy { $0.page == 2 && $0.validationMessage == nil })
        precondition(rows[0].value == "109" && rows[0].flag == "High" && rows[0].reference == "70-99")
        precondition(rows[0].evidence == "Glucose 01 109 High 97 07/15/2024 mg/dL 70-99")
        precondition(rows[3].reference == "13.0–17.7")
        precondition(rows[4].value == "5.9" && rows[5].unit == "mg/dL")
        precondition(rows[8].unit == "mL/min/1.73" && rows[8].reference == ">59")
        precondition(rows[10].unit == "Unitless" && rows[10].reference == "9-20")
        precondition(rows.allSatisfy { LabParser.canonicalName($0.name) == $0.name })
        for value in ["0.1", "0.2", "<0.1", "≤ 0.2"] {
            let rows = LabParser.rows(in: ["Bilirubin, Direct \(value) 0.3 12/15/2025 mg/dL 0.0-0.4"])
            precondition(rows.count == 1 && rows[0].value == value)
        }
    }

    static func testLabcorpSiteColumn() {
        let lines = [
            "Hemoglobin A1c 4.9 % 4.8 - 5.6 01",
            "Glucose 70 mg/dL 70-99 01",
            "Creatinine 0.76 mg/dL 0.76-1.27 01",
            "Glucose 109 High 96 07/10/2025 mg/dL 70-99 03",
            "WBC03 6.1 5.8 09/10/2024 x10E3/uL 3.4-10.8",
            "Hemoglobin A1c 04 5.4 % 4.8-5.6",
            "Bilirubin, Direct⁰⁵ 0.1 0.2 03/04/2025 mg/dL 0.0-0.4",
            "Platelets [06] 211 x10E3/uL 150-450",
            "ALT (SGPT)07 23 IU/L 0-44",
            "Vitamin B1208 584 pg/mL 232-1245",
            "HDL Cholesterol 52 mg/dL >39 09"
        ]
        let rows = LabParser.rows(in: [lines.joined(separator: "\n")])
        precondition(rows.map(\.evidence) == lines, "Missing Labcorp rows: \(rows.map(\.evidence))")
        precondition(rows.map(\.value) == ["4.9", "70", "0.76", "109", "6.1", "5.4", "0.1", "211", "23", "584", "52"])
        precondition(rows[0].name == "HbA1c" && rows[0].reference == "4.8 - 5.6" && rows[0].unit == "%")
        precondition(rows[3].flag == "High" && rows[3].reference == "70-99")
        precondition(rows[9].name == "Vitamin B12")
        let scanned = [
            "Cholesterol, Total°s\t100\tmg/dL\t100-199",
            "Triglycerides °1\t75\tmg/dL\t0-149",
            "HDL Cholesterol°1\t60\tmg/dL\t>39"
        ]
        let lipid = LabParser.rows(in: [scanned.joined(separator: "\n")])
        precondition(lipid.map(\.name) == ["Total cholesterol", "Triglycerides", "HDL cholesterol"])
        precondition(lipid.map(\.value) == ["100", "75", "60"] && lipid.map(\.evidence) == scanned)
        precondition(lipid.allSatisfy { $0.unit == "mg/dL" })
        let incomplete = """
        Other Test°1 90 mg/dL 70-99
        Glucose°s mg/dL 70-99
        Glucose°2 90 mg/dL 70-99
        Chol/HDL Ratio°1 4.0
        Glucose 03 mg/dL 70-99
        Glucose 98 mg/dL 03
        Glucose 98 70-99 03
        Glucose 98 mg/dL 70-99 89
        Glucose 98 mg/dL 70-99 01 02
        Glucose 98 mg/dL 70-99 0.1
        Glucose 98 mg/dL 70-99 01/08/2025
        Glucose 03 96 07/10/2025 mg/dL 70-99 01
        """
        precondition(LabParser.rows(in: [incomplete]).isEmpty)
    }

    static func testUrineResults() {
        // Synthetic rows cover full Labcorp tables, a cropped previous-result
        // column, and screenshots without either a date or reference column.
        let samples = [
            ("pH 03 9.3 High 6.4 02/03/2023 4.5-8.0", "Urine pH", "9.3", "High", "4.5-8.0"),
            ("▲ PH01\t8.9\tHigh\t5.4", "Urine pH", "8.9", "High", ""),
            ("pH, UA 6.0 4.5 – 8.0 01", "Urine pH", "6.0", "", "4.5 – 8.0"),
            ("Urine pH 5.7", "Urine pH", "5.7", "", ""),
            ("WBC Esterase⁰¹ 4+ Abnormal Negative 02/03/2023 Negative",
             "WBC esterase (urine)", "4+", "Abnormal", "Negative"),
            ("WBC Esterase¹ Negative", "WBC esterase (urine)", "Negative", "", ""),
            ("△WBC Esterase °1\t3+\tAbnormal\tTrace", "WBC esterase (urine)", "3+", "Abnormal", ""),
            ("Leukocyte esterase, UA Trace", "WBC esterase (urine)", "Trace", "", ""),
            ("Urine WBC Esterase 2+ Abnormal Negative 01", "WBC esterase (urine)", "2+", "Abnormal", "Negative"),
            ("Ketones 01 3+ Abnormal 2+ Negative", "Ketones (urine)", "3+", "Abnormal", "Negative"),
            ("Ketones01 1 + Abnormal", "Ketones (urine)", "1+", "Abnormal", ""),
            ("Ketones, UA Negative 01", "Ketones (urine)", "Negative", "", ""),
            ("Urine Ketones Trace Reference Range: Negative", "Ketones (urine)", "Trace", "", "Negative"),
            ("Ketones 4+", "Ketones (urine)", "4+", "", "")
        ]
        for (source, name, value, flag, reference) in samples {
            let rows = LabParser.rows(in: ["", source])
            precondition(rows.count == 1, "Expected one urine result for \(source)")
            let row = rows[0]
            precondition(row.name == name && row.value == value && row.flag == flag && row.reference == reference,
                         "Unexpected fields in \(source)")
            precondition(row.unit == "Unitless" && row.page == 2 && row.evidence == source)
            precondition(LabParser.canonicalName(row.name) == name)
        }
        precondition(LabParser.canonicalName("pH, Urine") == "Urine pH")
        precondition(LabParser.canonicalName("Leukocyte Esterase") == "WBC esterase (urine)")
        precondition(LabParser.canonicalName("Ketones, UA") == "Ketones (urine)")
        precondition(LabParser.canonicalName("WBC") == "WBC")
        precondition(LabParser.canonicalName("Blood ketones") == "Blood ketones")
        precondition(LabParser.numericValue("2+") == nil)
    }

    static func testUrineColumnBoundaries() {
        for heading in ["Test Current Result and Flag Previous Result and Date Units Reference Interval",
                        "Current Result and Flag Previous", "Previous"] {
            let report = """
            \(heading)
            pH 01 6.9 8.6 High 11/16/2022 4.5-8.0
            WBC Esterase, UA 02 Negative 3+ Abnormal 11/16/2022 Negative
            Ketones01 Trace 1+ Abnormal
            Ketones 01 4+ Abnormal Negative
            WBC Esterase 01 1+ Abnormal Trace 11/16/2022 Negative
            WBC 02 5.6 x10E3/uL 3.5-11.0
            """
            let rows = LabParser.rows(in: [report])
            precondition(rows.map(\.value) == ["6.9", "Negative", "Trace", "4+", "1+", "5.6"])
            precondition(rows.map(\.flag) == ["", "", "", "Abnormal", "Abnormal", ""])
            precondition(rows.map(\.reference) == ["4.5-8.0", "Negative", "", "", "Negative", "3.5-11.0"])
            precondition(rows.last?.name == "WBC" && rows.last?.unit == "x10E3/uL")
        }
        let invalid = """
        pH 01
        pH 01 4.5-8.0
        pH 01 6.2 11/16/2022 4.5-8.0
        pH 8.4 High Low
        pH 7.4 mg/dL
        Ketones 01 3
        Ketones 01 5+ Abnormal
        Ketones 01 2++ Abnormal
        Ketones 01 Reference: Negative
        Ketones 01 Negative 11/16/2022 Negative
        Ketones, blood 2+ Abnormal
        WBC Esterase 01 4.4 x10E3/uL
        WBC Esterase 2+ x10E3/uL
        WBC Esterase 01
        2+ Abnormal
        WBC 01 3+ Abnormal Negative
        WBC 01 0-4 /hpf
        """
        let rejected = LabParser.rows(in: [invalid])
        precondition(rejected.isEmpty, "Unexpected urine rows: \(rejected.map(\.evidence))")
    }

    static func testPortalCards() {
        let cards = [
            "Glucose\nNormal range: 70 - 99 mg/dL\nValue\n95",
            "Hemoglobin A1c\nView trends\nNormal range: 4.8 - 5.6 %\nValue: 5.8 High",
            "HDL Cholesterol\nResult: 52 mg/dL\nReference range: >39 mg/dL",
            "WBC\nCurrent result\n6.2\nUnits: x10E3/uL\nStandard range: 3.4-10.8",
            "LDL cholesterol Normal value: <100 mg/dL Value: 119 mg/dL H",
            "Sodium\nValue: 140 mmol/L",
            "Vitamin D 25OH Value: <10 ng/mL"
        ]
        let rows = LabParser.rows(in: ["", cards.joined(separator: "\n")])
        precondition(rows.map(\.evidence) == cards, "Missing card results: \(rows.map(\.evidence))")
        precondition(rows.map(\.value) == ["95", "5.8", "52", "6.2", "119", "140", "<10"])
        precondition(rows.map(\.unit) == ["mg/dL", "%", "mg/dL", "x10E3/uL", "mg/dL", "mmol/L", "ng/mL"])
        precondition(rows.allSatisfy { $0.page == 2 })
        precondition(rows[0].reference == "70 - 99" && rows[1].flag == "High")
        precondition(rows[4].flag == "H" && rows[4].reference == "<100")

        let ambiguous = [
            "Glucose\nNormal range: 70 - 99 mg/dL\n70\n99",
            "Glucose\nNormal range: 70 - 99 mg/dL\nValue\nCholesterol\nValue: 150",
            "Glucose\nNormal range: 70 - 99 mg/dL\nValue: 5.0 mmol/L",
            "Glucose\nNormal range: 70 - 99 mg/dL\nValue: 06/02/2024",
            "Glucose\nValue: 70 - 99 mg/dL",
            "Glucose\nValue: 90 mg/dL\nValue: 120 mg/dL",
            "Glucose\nValue\n95\n99 mg/dL",
            "Glucose\nValue: 95\nNormal range: 65-99",
            "Glucose\nPrevious result: 98 mg/dL",
            "Glucose\nCollected 12/01/2025\nValue: 98 mg/dL",
            "Glucose\n\nValue: 95 mg/dL",
            "Glucose\n\(String(repeating: "a", count: 513))\nValue: 95 mg/dL",
            "HbA1c\n6.1 %"
        ]
        for text in ambiguous {
            precondition(LabParser.rows(in: [text]).isEmpty, "Ambiguous card: \(text)")
        }
        precondition(LabParser.rows(in: ["Glucose\nNormal range: 70-99 mg/dL\nValue", "95"]).isEmpty)
        let adjacent = LabParser.rows(in: ["Glucose\nNormal range: 70-99 mg/dL\nCholesterol\nValue: 150 mg/dL"])
        precondition(adjacent.count == 1 && adjacent[0].name == "Total cholesterol")
    }

    static func testQuest() {
        let rows = LabParser.rows(in: ["""
        CHOLESTEROL, TOTAL 204 H <200 mg/dL
        HDL CHOLESTEROL 50 > OR = 40 mg/dL
        TRIGLYCERIDES 90 <150 mg/dL
        LDL-CHOLESTEROL 136 H mg/dL (calc)
        LDL DIRECT 132 H Reference Range: <100 mg/dL
        CHOL/HDLC RATIO 4.1 <5.0 (calc)
        NON HDL CHOLESTEROL 154 H <130 mg/dL (calc)
        HEMOGLOBIN A1c 5.7 H <5.7 %
        WHITE BLOOD CELL COUNT 5.1 3.8-10.8 Thousand/uL
        RED BLOOD CELL COUNT 4.23 3.80-5.10 Million/uL
        ABSOLUTE NEUTROPHILS 2100 1500-7800 cells/uL
        EGFR ≥ 90 > OR = 60 mL/min/1.73m2
        VITAMIN D, 25-OH, TOTAL <10 L 30-100 ng/mL
        VITAMIN B12 > 2000 H 200-1100 pg/mL
        HbA1c: < 4.2 % (L)
        """])
        let expected = ["Total cholesterol", "HDL cholesterol", "Triglycerides", "LDL cholesterol (calculated)",
                        "LDL cholesterol (direct)", "Total cholesterol/HDL ratio", "Non-HDL cholesterol",
                        "HbA1c", "WBC", "RBC", "Absolute neutrophils", "eGFR", "Vitamin D, 25-hydroxy",
                        "Vitamin B12", "HbA1c"]
        precondition(rows.map(\.name) == expected, "Quest: \(rows.map(\.name))")
        precondition(rows[0].value == "204" && rows[0].flag == "H" && rows[0].reference == "<200")
        precondition(rows[1].reference == "> OR = 40" && rows[1].unit == "mg/dL")
        precondition(rows[4].reference == "<100")
        precondition(rows[11].value == "≥ 90" && rows[11].unit == "mL/min/1.73m2")
        precondition(rows[12].value == "<10" && rows[12].flag == "L")
        precondition(rows[13].value == "> 2000" && rows[14].value == "< 4.2")
        precondition(rows.allSatisfy { LabParser.canonicalName($0.name) == $0.name })
    }

    static func testPrintedFlagsAndReferences() {
        let samples = [
            // Printed row, result, unit, marker and reference, exactly as shown.
            ("Glucose 101H mg/dL 70 - 99", "101", "mg/dL", "H", "70 - 99"),
            ("Glucose 63L 70 to 99 mg/dL", "63", "mg/dL", "L", "70 to 99"),
            ("HbA1c 5.9H% 4.8–5.6", "5.9", "%", "H", "4.8–5.6"),
            ("HbA1c 5.9%H <5.7", "5.9", "%", "H", "<5.7"),
            ("HDL 35 mg/dL [L] ≥ 40", "35", "mg/dL", "[L]", "≥ 40"),
            ("Triglycerides 151 (H) < or = 150 mg/dL", "151", "mg/dL", "(H)", "< or = 150"),
            ("LDL-C 103 mg/dL Ref. Range: < = 100 ↑", "103", "mg/dL", "↑", "< = 100"),
            ("TSH ↓0.3 mIU/L (0.4-4.0)", "0.3", "mIU/L", "↓", "(0.4-4.0)"),
            ("ALT 47 IU/L↑ 0—44", "47", "IU/L", "↑", "0—44"),
            ("AST 42 IU/L 0-40H", "42", "IU/L", "H", "0-40"),
            ("WBC 3.2 3.4-10.8 ▼ x10E3/uL", "3.2", "x10E3/uL", "▼", "3.4-10.8"),
            ("RBC 5.9 4.14-5.80 x10E6/uL AH", "5.9", "x10E6/uL", "AH", "4.14-5.80"),
            ("HbA1c 5.8 % 4.8-5.6 Abnormal", "5.8", "%", "Abnormal", "4.8-5.6"),
            ("Glucose 109 mg/dL Reference interval: 70-99 [AB]", "109", "mg/dL", "[AB]", "70-99"),
            ("LDL <100 mg/dL", "<100", "mg/dL", "", ""),
            ("Glucose 108 mg/dL 70-99", "108", "mg/dL", "", "70-99")
        ]
        for (source, value, unit, flag, reference) in samples {
            let matches = LabParser.rows(in: [source])
            precondition(matches.count == 1, "Expected one row for \(source)")
            let row = matches[0]
            precondition(row.value == value && row.unit == unit && row.flag == flag
                         && row.reference == reference && row.evidence == source, "Check fields for \(source)")
        }
    }

    static func testAmbiguousRows() {
        let text = """
        Patient ID 0123456789
        Phone 555-555-0123
        HbA1c   Reference Range <5.7 %
        Hemoglobin A1c 01 4.8-5.6 %
        Glucose 01 07/10/2026 mg/dL
        Glucose 01 87 04/03/2026 mg/dL 70-99
        GLUCOSE 2026-02-20 98 mg/dL
        GLUCOSE 98 94 mg/dL
        GLUCOSE • 65-99 mg/dL
        GLUCOSE 999-000-1234 mg/dL
        GLUCOSE 98.5.3 mg/dL
        GLUCOSE 98.5 mg/dL 70-99 DOB 01/02/1970
        WBC 01 x10E3/uL 3.4-10.8
        Glucose 01 Canceled mg/dL
        Glucose 01 1,234 mg/dL
        Glucose 12:30 mg/dL
        Glucose 95(H mg/dL 70-99
        Glucose 95 [L) mg/dL
        Glucose 118 H mg/dL 70-99 L
        Glucose 111 ↑↓ mg/dL
        Glucose 11l mg/dL
        Glucose 1O1H mg/dL
        Glucose 108 mg/dL Ref Range: 7O-99
        Glucose 108 mg/dL 70-99-120
        Glucose 108 mg/dL 70-99 and 75-110
        Glucose 108 mg/dL 70-99?
        HbA1c Reference Range: < or = 5.6 %
        ALT (0-44) IU/L
        HDL High Reference: ≥40 mg/dL
        Hgb 12.0–15.5 g/dL L
        LDL DIRECT 120 mg/dL (calc)
        LDL< 100 mg/dL
        Cholesterol 70 - 100 mg/dL
        HbA1c
        6.1 %
        LDL-CHOLESTEROL SEE NOTE mg/dL (calc)
        Normal HbA1c is <5.7 %
        Not a real test 100 mg/dL
        \(String(repeating: "A", count: 4096)) 5 mg/dL
        """
        let unexpected = LabParser.rows(in: [text])
        precondition(unexpected.isEmpty, "Unexpected rows: \(unexpected.map(\.evidence))")
        precondition(LabParser.canonicalName("  Other 1, test  ") == "Other 1, test")
        precondition(LabParser.canonicalName("Hgb A1C") == "HbA1c")
        precondition(LabParser.canonicalName("Hemoglobin A1c 01") == "HbA1c")
        precondition(LabParser.canonicalName("Glucose 0.1") == "Glucose 0.1")
        precondition(LabParser.canonicalName("Hgb") == "Hemoglobin")
        precondition(LabParser.canonicalName("LDL-C") == "LDL cholesterol")
    }

    static func testUnitsAndValues() {
        let key = LabParser.unitKey
        precondition(key("mg / dl") == key("mg/dL"))
        precondition(key("µg/mL") == key("μg/ml") && key("ug/mL") == key("µg/mL"))
        precondition(key("mg/dL") != key("mg/L") && key("g/dL") != key("mg/dL"))
        precondition(key("mIU/mL") != key("µIU/mL") && key("mIU/L") != key("MIU/L"))
        precondition(key("x10E3/uL") == key("10³/µL") && key("x10E3/uL") != key("x10E6/uL"))
        precondition(key("mL/min/1.73m²") == key("mL/min/1.73m2"))
        precondition(key("10¹²/L") == key("x10^12/L"))
        for (source, expected) in [("5.30", 5.3), ("< 0.5", 0.5), ("≤.25", 0.25),
                                   (" ≥ 90 ", 90.0), (">=100", 100.0), ("−1.7", -1.7)] {
            precondition(LabParser.numericValue(source) == expected, "Invalid decimal: \(source)")
        }
        for source in ["5.1%", ".1.0", "<", "", "1.2.3", "4-7", "1/2", "5,4", "1,234", "5 1", "1e99",
                       "NaN", "Infinity", "0x12", "≥≥3", "1.", "1\n2", String(repeating: "3", count: 200)] {
            precondition(LabParser.numericValue(source) == nil, "Unexpected decimal: \(source)")
        }
    }

    static func testCollectionDates() {
        let calendar = Calendar(identifier: .gregorian)
        let date = calendar.date(from: DateComponents(year: 2024, month: 2, day: 29))
        let pages = ["Date Reported: 03/01/2024 Date Collected: 02/29/2024 09:15",
                     "Collected on February 29, 2024", "Specimen collection date/time: 2024-02-29"]
        for label in ["Date of Result: 02/29/2024", "Result Date\n2024-02-29", "Resulted February 29, 2024",
                      "Diagnostic Test Out of Stat\nProvider Name\tDate of\nPanel\tResult\n2/29/2024\nSML F"] {
            let scan = LabExtraction(pages: [label])
            precondition(scan.date == nil && scan.fallbackDate == date)
        }
        let both = LabExtraction(pages: ["Result date: 03/01/2024", "Collected:\n02/29/2024"])
        precondition(both.date == date && both.fallbackDate == nil)
        for text in ["Previous Result Date: 3/1/2024", "Result Date: 02/30/2024",
                     "Result Date: 03/01/2024\nResult Date: 03/02/2024",
                     "Collected 2/1/2024 Collected 2/2/2024 Result date 2/3/2024"] {
            precondition(LabExtraction(pages: [text]).fallbackDate == nil)
        }
        for text in pages { precondition(LabParser.collectionDate(in: [text]) == date, "\(text)") }
        precondition(LabParser.collectionDate(in: pages) == date)
        precondition(LabParser.collectionDate(in: pages + ["Date of collection: 03/12/2024"]) == nil)
        for text in ["DOB: 02/05/1950", "Reported 3/1/2024", "Date Collected: 02/29/2023", "Collected 2/2/23",
                     "Collected 20/10/2024", "Received: 7/12/2024", "07/15/2024 mg/dL",
                     "Collected: 01/02/2024, 01/03/2024", "Date collected: Market 15, 2024"] {
            precondition(LabParser.collectionDate(in: [text]) == nil, "\(text)")
        }
    }
}
