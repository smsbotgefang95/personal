import Foundation

/// A source line is the largest piece of evidence the on-device model may cite.
/// Keep line indices independent of OCR ordering and preserve the original page.
struct LabLine: Sendable {
    let page: Int
    let text: String

    static func candidates(_ pages: [String]) -> [LabLine] {
        var lines = [LabLine]()
        for (offset, page) in pages.enumerated() where !LabParser.isScreening(page) && !LabParser.isCodedTable(page) {
            for raw in page.split(whereSeparator: \.isNewline) {
                let line = normalize(String(raw))
                guard (4...220).contains(line.count), line.contains(where: \.isNumber),
                      line.contains(where: \.isLetter),
                      !isUrineLine(line),
                      !line.contains("@"),
                      line.range(of: #"\b(patient|phone|address|birth|DOB|accession|account|printed|page|MRN|specimen|collected|provider|reported|received|fax|ordering|ordered|reference only|previous result)\b"#,
                                 options: [.caseInsensitive, .regularExpression]) == nil else { continue }
                lines.append(LabLine(page: offset + 1, text: line))
            }
        }
        return lines
    }

    // These rows have a different column grammar. Only the dedicated reader
    // may interpret their grades and distinguish the previous result.
    static func isUrineLine(_ line: String) -> Bool {
        line.range(of: #"(?i)\b(?:pH|ketones?|(?:wbc|leukocyte)\s*esterase)(?![a-z])"#,
                   options: .regularExpression) != nil
    }

    private static func normalize(_ text: String) -> String {
        text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }

    /// Require a literal name plus the first numeric token, including its comparator.
    /// No model-only numbers, abbreviated decimals or results copied from other columns.
    func backedRow(name: String, value: String, unit: String, reference: String, flag: String) -> LabRow? {
        let label = Self.normalize(name)
        let units = Self.normalize(unit)
        var result = Self.normalize(value)
        // The model can echo the unit in both fields. Strip only the same literal
        // suffix, then still require that number and unit in the printed text.
        if !units.isEmpty, result.hasSuffix(units) {
            result = Self.normalize(String(result.dropLast(units.count)))
        }
        guard text.range(of: #"\b[A-Z]\d{4}\b"#, options: .regularExpression) == nil, !Self.isUrineLine(text), label.contains(where: \.isLetter), (2...90).contains(label.count),
              label.range(of: #"(?:^|\s)[+\-−]?(?:\d+\.?\d*|\.\d+)(?=\s|$)|[<>≤≥%]"#, options: .regularExpression) == nil,
              text.hasPrefix(label), LabParser.numericValue(result) != nil,
              !["01", "02"].contains(result),
              !units.isEmpty, units.count <= 40,
              (units.contains("/") && units.contains(where: \.isLetter)) ||
                ["%", "pg", "fL", "ratio", "sec", "s", "mmHg"].contains(units),
              label.range(of: #"\b(high|low|normal|range|previous|reference|date|current|result|total pages|fasting status|age|number|target|interpretation)\b"#,
                          options: [.caseInsensitive, .regularExpression]) == nil else { return nil }
        let rest = text.dropFirst(label.count)
        guard rest.first?.isWhitespace == true || rest.first == ":" else { return nil }
        let tail = rest.drop(while: { $0.isWhitespace || $0 == ":" })
        guard tail.hasPrefix(result) else { return nil }
        let after = tail.dropFirst(result.count)
        guard after.first?.isWhitespace == true || after.hasPrefix(units) else { return nil }
        let parts = after.split(whereSeparator: \.isWhitespace).map(String.init)
        guard let unitIndex = parts.firstIndex(of: units), unitIndex <= 1 else { return nil }
        let flags = ["H", "L", "HIGH", "LOW", "HH", "LL", "A", "ABNORMAL", "*"]
        if unitIndex == 1 && !flags.contains(parts[0].uppercased()) { return nil }
        let reportedFlag = Self.normalize(flag)
        let reportedReference = Self.normalize(reference)
        let exactFlag = flags.contains(reportedFlag.uppercased()) && parts.contains(reportedFlag)
        let suffix = parts.dropFirst(unitIndex + 1).joined(separator: " ")
        let exactRange = reportedReference == suffix &&
            suffix.range(of: #"^(?:[<>≤≥]=?\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?)$"#,
                         options: .regularExpression) != nil
        return LabRow(name: LabParser.canonicalName(label), value: result, unit: units,
                      reference: exactRange ? reportedReference : "", flag: exactFlag ? reportedFlag : "",
                      page: page, evidence: text)
    }
}

/// Propose additions only for the matching original. Existing reviewed values
/// and other panels are never replaced by a new scan.
struct ReportReview {
    let saved: LabReport
    private(set) var suggestions: [LabRow] = []
    private(set) var conflicts: [String] = []

    init(saved: LabReport, scan: LabExtraction, reports: [LabReport], batch: Bool = false) throws {
        self.saved = saved
        guard let date = saved.date, batch || !saved.isOriginalOnly else {
            throw LabIssue("Review the original report and confirm the collection date first.")
        }
        if let detected = scan.date, !LabReport.calendar.isDate(detected, inSameDayAs: date) {
            throw LabIssue("This collection date differs from the saved report. Check the date in Edit before adding results.")
        }
        let otherRows = reports.filter { $0.id != saved.id && $0.collectionDay == saved.collectionDay }.flatMap(\.rows)
        let found = scan.rows.filter { $0.validationMessage == nil }.map { $0.cleaned() }
        let byName = Dictionary(grouping: found + saved.rows + otherRows) { LabParser.canonicalName($0.name).lowercased() }
        var considered = Set<String>()
        for row in found where considered.insert(row.seriesID).inserted {
            if batch, let same = byName[row.name.lowercased()], same.contains(where: { $0.seriesID != row.seriesID }) {
                conflicts.append(row.name)
                continue
            }
            let candidates = found.filter { $0.seriesID == row.seriesID }
            guard candidates.allSatisfy({ $0.value == row.value && $0.flag == row.flag && $0.reference == row.reference }),
                  !otherRows.contains(where: { $0.seriesID == row.seriesID }) else {
                conflicts.append(row.name)
                continue
            }
            if var old = saved.rows.first(where: { $0.seriesID == row.seriesID }) {
                guard old.value.caseInsensitiveCompare(row.value) == .orderedSame,
                      old.flag.isEmpty || row.flag.isEmpty || old.flag.caseInsensitiveCompare(row.flag) == .orderedSame else {
                    conflicts.append(row.name)
                    continue
                }
                guard old.flag.isEmpty && !row.flag.isEmpty else { continue }
                old.flag = row.flag
                if !batch { old.page = row.page }
                old.evidence = row.evidence
                suggestions.append(old)
            } else {
                suggestions.append(row)
            }
        }
    }

    fileprivate mutating func omit(_ ids: Set<UUID>) {
        suggestions.removeAll { ids.contains($0.id) }
    }

    func applying(_ selected: Set<UUID>) -> LabReport {
        var copy = saved
        for row in suggestions where selected.contains(row.id) {
            if let index = copy.rows.firstIndex(where: { $0.id == row.id }) {
                copy.rows[index] = row
            } else {
                copy.rows.append(row)
            }
        }
        return copy
    }
}

struct LabExtraction: Sendable {
    var rows: [LabRow]
    var date: Date?
    var fallbackDate: Date?
    var requestDate: Date?
    var notes: [String] = []
    var aiChecked = 0

    init(pages: [String]) {
        if let summary = LabParser.patientSummary(pages) {
            rows = summary.rows
            requestDate = summary.requested
            notes.append("Only the latest lab request is included. Older requests are excluded.")
            return
        }
        rows = LabParser.rows(in: pages)
        readDates(in: pages)
    }

    mutating func readDates(in pages: [String]) {
        date = LabParser.collectionDate(in: pages)
        fallbackDate = date == nil ? LabParser.resultDateIfNeeded(in: pages) : nil
    }

    // Compare independent whole rows. Never splice a result from one pass
    // onto a label from another, or promote a conflicting number to a result.
    mutating func reconcileScan(_ other: LabExtraction, pages: Set<Int>) {
        var differences = Set<String>()
        if let second = other.date, let first = date, first != second {
            date = nil
            fallbackDate = nil
            notes.append("The scans disagree on the collection date. Check the original.")
        }
        var excluded = Set<UUID>()
        let firstPass = Dictionary(grouping: rows, by: { $0.name })
        let secondPass = Dictionary(grouping: other.rows, by: { $0.name })
        for (position,row) in other.rows.enumerated() where pages.contains(row.page) {
            guard secondPass[row.name]?.count == 1 else {
                differences.insert(row.name)
                for first in firstPass[row.name] ?? [] { excluded.insert(first.id) }
                continue
            }
            guard let matches = firstPass[row.name] else {
                // Place a recovered row before its next shared neighbor so that
                // reviewing the rows follows the printed table from top to bottom.
                let anchor = other.rows.dropFirst(position+1).first {
                    $0.page == row.page && firstPass[$0.name]?.count == 1
                }
                if let anchor, let i = rows.firstIndex(where: { $0.name == anchor.name && $0.page == row.page }) {
                    rows.insert(row, at: i)
                } else {
                    rows.append(row)
                }
                continue
            }
            guard matches.count == 1, let first = matches.first, first.page == row.page,
                  first.value.caseInsensitiveCompare(row.value) == .orderedSame,
                  first.seriesID == row.seriesID else {
                differences.insert(row.name)
                for first in matches { excluded.insert(first.id) }
                continue
            }
            guard let index = rows.firstIndex(where: { $0.id == first.id }) else { continue }
            if first.reference.isEmpty { rows[index].reference = row.reference }
            else if !row.reference.isEmpty && first.reference.lowercased() != row.reference.lowercased() {
                rows[index].reference = ""
                differences.insert(row.name)
            }
            if first.flag.isEmpty { rows[index].flag = row.flag }
            else if !row.flag.isEmpty && first.flag != row.flag {
                rows[index].flag = ""
                differences.insert(row.name)
            }
        }
        rows.removeAll { excluded.contains($0.id) }
        rows.sort { $0.page < $1.page }
        if !differences.isEmpty {
            notes.append("Conflicting readings were omitted. Check " + differences.sorted().joined(separator: ", ") + ".")
        }
    }

    mutating func integrate(_ suggestion: LabRow) {
        // A parser and AI match on one printed row counts only once. Distinct
        // conflicting rows are visible to the reviewer and block saving as duplicates.
        if let index = rows.firstIndex(where: {
            $0.page == suggestion.page && ($0.evidence.split(whereSeparator: \.isWhitespace).joined(separator: " ") == suggestion.evidence ||
            ($0.seriesID == suggestion.seriesID && $0.value == suggestion.value))
        }) {
            guard rows[index].value == suggestion.value, rows[index].seriesID == suggestion.seriesID else {
                let note = "Two readings of page \(suggestion.page) disagreed. Check the original before saving."
                if !notes.contains(note) { notes.append(note) }
                return
            }
            if rows[index].reference.isEmpty { rows[index].reference = suggestion.reference }
            if rows[index].flag.isEmpty { rows[index].flag = suggestion.flag }
        } else {
            rows.append(suggestion)
        }
        aiChecked += 1
    }
}


/// Temporary proposals only. The archive is updated once after review.
struct LabRescanBatch {
    let snapshot: [LabReport]
    private(set) var reviews: [ReportReview] = []
    var skipped: [String] = []

    mutating func include(_ original: LabReport, scan: LabExtraction) throws {
        guard let detected = scan.date ?? scan.fallbackDate ?? scan.requestDate,
              detected <= Date(), !scan.rows.isEmpty else {
            throw LabIssue("Check the date and results manually.")
        }
        var saved = original
        if saved.isOriginalOnly && saved.date == nil {
            saved.date = detected
            if scan.requestDate != nil { saved.usesRequestDate = true }
            else if scan.date == nil { saved.usesResultDate = true }
        }
        guard let date = saved.date, LabReport.calendar.isDate(date, inSameDayAs: detected) else {
            throw LabIssue("The scanned date differs from the saved date.")
        }
        let review = try ReportReview(saved: saved, scan: scan, reports: snapshot, batch: true)
        if !review.conflicts.isEmpty {
            skipped.append(saved.title + " · Check manually — " + review.conflicts.joined(separator: ", "))
        }
        if !review.suggestions.isEmpty { reviews.append(review) }
    }

    // Two different originals may offer the same previously missing test.
    // Reserve neither until the user checks those reports individually.
    mutating func resolveOverlaps() {
        // Gregorian components with an omitted vs. false leap-month flag can hash differently.
        // Use the same midnight for a saved date and a date recovered from a scan.
        struct Key: Hashable {
            let day: Date?
            let name: String
        }
        var counts = [Key:Int]()
        for review in reviews {
            for row in review.suggestions {
                counts[Key(day: review.saved.date, name: row.name.lowercased()), default: 0] += 1
            }
        }
        for i in reviews.indices {
            let day = reviews[i].saved.date
            let repeated = reviews[i].suggestions.filter {
                counts[Key(day: day, name: $0.name.lowercased()), default: 0] > 1
            }
            if !repeated.isEmpty {
                skipped.append("Multiple reports on the same day — " + repeated.map(\.name).joined(separator: ", "))
                reviews[i].omit(Set(repeated.map(\.id)))
            }
        }
        reviews.removeAll { $0.suggestions.isEmpty }
    }

    func applying(_ selected: Set<UUID>, to current: [LabReport]) throws -> [LabReport] {
        guard snapshot == current else { throw LabIssue("Reports changed. Scan again before saving.") }
        var next = current
        for review in reviews where review.suggestions.contains(where: { selected.contains($0.id) }) {
            guard let index = next.firstIndex(where: { $0.id == review.saved.id }) else {
                throw LabIssue("Report no longer available.")
            }
            var updated = try review.applying(selected).checked(against: next)
            for i in updated.rows.indices { updated.rows[i].evidence = "" }
            next[index] = updated
        }
        return next.sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }
    }
}
