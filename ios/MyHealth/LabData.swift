import Foundation

struct LabRow: Identifiable, Codable, Equatable, Sendable {
    var id = UUID()
    var name = ""
    var value = ""
    var unit = ""
    var reference = ""
    var flag = ""
    var page = 0
    var evidence = ""
    var specimenNote: String?

    var isHPV: Bool { ["HPV Aptima", "HPV Genotype 16", "HPV Genotype 18,45"].contains(name) }
    var isScreening: Bool { isHPV || name == "Pap cytology" }

    var isUrineGradeTest: Bool {
        ["WBC esterase (urine)", "Ketones (urine)"].contains(LabParser.canonicalName(name))
    }

    var isUrinePanelRow: Bool { !isUrineGradeTest && name.hasSuffix(" (urine)") }
    var isUrineTest: Bool { isUrinePanelRow || isUrineGradeTest || LabParser.canonicalName(name) == "Urine pH" }

    static let urineGrades = ["Negative", "Trace", "1+", "2+", "3+", "4+"]

    var displayUnit: String { LabParser.unitKey(unit) == "Unitless" ? "" : unit }
    var displayValue: String { displayUnit.isEmpty ? value : "\(value) \(displayUnit)" }

    private var grade: String? {
        let input = value.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: #"(?<=^[1-4])\s+(?=\+$)"#, with: "", options: .regularExpression)
        return Self.urineGrades.first { $0.caseInsensitiveCompare(input) == .orderedSame }
    }

    var seriesID: String { seriesID(in: []) }

    // Only the trend and duplicate keys use these aliases. Keep the lab's
    // spelling on the saved row. Prefixes and scales remain case sensitive.
    func seriesID(in panel: [LabRow]) -> String {
        let key = LabParser.canonicalName(name).lowercased()
        let printed = LabParser.unitKey(unit)
        let scale: String
        switch (key, printed) {
        case ("hemoglobin", "G/DL"): scale = "g/dL"
        case ("rbc", "MILL/CMM"): scale = "10^6/uL"
        case ("wbc", "THDS/CMM"), ("platelets", "THOUS/CMM"): scale = "10^3/uL"
        case ("rbc (urine)", "HPF"), ("wbc (urine)", "HPF"): scale = "/hpf"
        case ("albumin/globulin ratio", "RATIO"), ("bun/creatinine ratio", "RATIO"): scale = "Unitless"
        case ("ast", "IU/L"), ("alt", "IU/L"), ("alkaline phosphatase", "IU/L"): scale = "U/L"
        case ("egfr", "mL/min/1.73"), ("egfr african amer", "mL/min/1.73"),
             ("egfr non-african amer", "mL/min/1.73"):
            scale = "mL/min/1.73m^2"
        case ("egfr african amer", "Unitless") where page > 0 && !reference.isEmpty:
            // Some legacy panels print the scale only on the companion line.
            let partners = panel.filter { $0.page == page && $0.name == "eGFR Non-African Amer" }
            if partners.count == 1, let partner = partners.first, partner.reference == reference,
               LabParser.unitKey(partner.unit) == "mL/min/1.73m^2" {
                scale = "mL/min/1.73m^2"
            } else { scale = printed }
        default: scale = printed
        }
        return "\(key.utf8.count):\(key):\(scale)"
    }

    var validationMessage: String? {
        if name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Add a test name." }
        if isScreening {
            if !displayUnit.isEmpty { return "These screening results have no unit. Choose Unitless." }
            if isHPV && !["positive", "negative"].contains(value.lowercased()) {
                return "Check the original for a positive or negative result."
            }
            if !isHPV && (!value.contains(where: \.isLetter) || value.count > 300) {
                return "Copy the Pap interpretation from your report."
            }
            return nil
        }
        if ["Hep A Ab, Total", "HBsAg Screen", "Hep B Surface Ab, Qual"].contains(name) {
            return ["negative", "positive", "reactive", "non reactive", "non-reactive"].contains(value.lowercased())
                && displayUnit.isEmpty ? nil : "Confirm the qualitative result and leave the unit blank."
        }
        if name == "Bacteria (urine)" && value == "<FEW" { return nil }
        if isUrinePanelRow {
            guard value.range(of: #"^(?:[A-Za-z]+(?: [A-Za-z]+){0,4}|[1-4]\s*\+|\d+\s*[-–]\s*\d+|[<>]?\d+(?:\.\d+)?)$"#, options: .regularExpression) != nil
            else { return "Copy the reported urine result, including any range or plus sign." }
        } else if isUrineGradeTest && grade == nil && (displayUnit.isEmpty || LabParser.numericValue(value)?.isFinite != true) {
            return "Enter the reported result, such as Negative, Trace or 2+. Keep the plus sign."
        } else if !isUrineGradeTest && LabParser.numericValue(value)?.isFinite != true {
            return "Check the number. Keep any < or > sign."
        }
        if !isUrineTest && unit.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return "Enter the printed unit or choose Unitless."
        }
        return nil
    }

    func cleaned() -> LabRow {
        var row = self
        for field in [\LabRow.name, \.value, \.unit, \.reference, \.flag] {
            row[keyPath: field] = self[keyPath: field].trimmingCharacters(in: .whitespacesAndNewlines)
        }
        row.name = LabParser.canonicalName(row.name)
        if (row.isScreening || row.isUrineTest) && row.unit.isEmpty { row.unit = "Unitless" }
        if row.isUrineGradeTest, let grade = row.grade { row.value = grade }
        return row
    }
}

enum LabAttachment: String, Codable, Sendable { case pdf, image }

struct LabReport: Identifiable, Codable, Equatable, Sendable {
    var id = UUID()
    var lab = ""
    var collectionDay: DateComponents?
    var usesResultDate: Bool?
    var usesRequestDate: Bool?
    var dateLabel: String { usesRequestDate == true ? "Test request date" : usesResultDate == true ? "Result date" : "Collected" }
    var rows: [LabRow] = []
    var attachment: LabAttachment?
    var fingerprint: String?
    var importedAt: Date?

    var isOriginalOnly: Bool { rows.isEmpty && attachment != nil }

    static var calendar: Calendar { Calendar(identifier: .gregorian) }

    var date: Date? {
        get {
            guard let day = collectionDay, day.isValidDate(in: Self.calendar) else { return nil }
            return Self.calendar.date(from: day)
        }
        set {
            usesResultDate = nil
            usesRequestDate = nil
            collectionDay = newValue.map { Self.calendar.dateComponents([.year, .month, .day], from: $0) }
        }
    }

    var title: String {
        if !lab.isEmpty { return lab }
        if rows.contains(where: \.isScreening) { return "Cervical screening" }
        return rows.contains(where: \.isUrineTest) ? "Lab report" : "Blood test"
    }

    func checked(against reports: [LabReport], now: Date = .now) throws -> LabReport {
        if isOriginalOnly {
            guard fingerprint?.isEmpty == false, !reports.contains(where: { $0.id == id && !$0.rows.isEmpty }) else {
                throw LabIssue("Keep at least one reviewed result or select a new original file.")
            }
        } else if rows.isEmpty {
            throw LabIssue("Include at least one result or keep the original file.")
        }
        guard (isOriginalOnly && collectionDay == nil) || (date.map { $0 <= now } ?? false) else {
            throw LabIssue("Confirm the collection date. It can’t be in the future.")
        }
        var copy = self
        copy.lab = lab.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.rows = rows.map { $0.cleaned() }
        var seen = Set<String>()
        for row in copy.rows {
            if let issue = row.validationMessage {
                throw LabIssue((row.name.isEmpty ? "Untitled test" : row.name) + " — " + issue)
            }
            guard seen.insert(row.seriesID(in: copy.rows)).inserted else {
                throw LabIssue("There are two results for \(row.name) in the same unit. Check for a previous result or exclude one.")
            }
        }
        let others = reports.filter { $0.id != id }
        if let fingerprint, others.contains(where: { $0.fingerprint == fingerprint }) {
            throw LabIssue("This file was already imported. Open it under Reports to make changes.")
        }
        for other in others where other.collectionDay == collectionDay {
            if let row = other.rows.first(where: { seen.contains($0.seriesID(in: other.rows)) }) {
                throw LabIssue("\(row.name) is already recorded for this date in \(other.title). Edit that report or exclude the duplicate.")
            }
        }
        return copy
    }
}

struct LabIssue: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

struct LabPoint: Identifiable {
    let reportID: UUID
    let date: Date
    let lab: String
    let row: LabRow
    var id: UUID { row.id }

    var exactValue: Double? {
        guard !row.isUrineGradeTest || !row.displayUnit.isEmpty else { return nil }
        guard row.value.rangeOfCharacter(from: CharacterSet(charactersIn: "<>≤≥≈~")) == nil else { return nil }
        return LabParser.numericValue(row.value)
    }
}

struct LabSeries: Identifiable {
    let id: String
    let name: String
    let unit: String
    let points: [LabPoint]

    static func grouped(_ reports: [LabReport]) -> [LabSeries] {
        var grouped = [String: [LabPoint]]()
        for report in reports {
            guard let date = report.date else { continue }
            for row in report.rows {
                grouped[row.seriesID(in: report.rows), default: []].append(
                    LabPoint(reportID: report.id, date: date, lab: report.title, row: row))
            }
        }
        let priority = ["HbA1c", "Total cholesterol", "LDL cholesterol", "HDL cholesterol", "Triglycerides"]
        func rank(_ name: String) -> Int { priority.firstIndex(where: { name.hasPrefix($0) }) ?? priority.count }
        return grouped.compactMap { key, points -> LabSeries? in
            let sorted = points.sorted { $0.date > $1.date }
            guard let latest = sorted.first else { return nil }
            return LabSeries(id: key, name: latest.row.name, unit: latest.row.unit, points: sorted)
        }.sorted {
            let a = rank($0.name), b = rank($1.name)
            if a != b { return a < b }
            if $0.name != $1.name { return $0.name.localizedStandardCompare($1.name) == .orderedAscending }
            return $0.unit < $1.unit
        }
    }
}
