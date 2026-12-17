import Foundation

/// HealthKit readings stay in memory. Optional reports keep the build 2 archive readable.
struct HealthArchive: Codable, Equatable {
    var profile = HealthProfile()
    var manual: [Reading] = []
    var useHealth = false
    var lockEnabled = false
    var labReports: [LabReport]?
    var reviewedLabColumns: [LabColumnEvidence]?

    enum EntryError: String, Error {
        case invalidDate = "Choose a date and time that has already passed."
        case weight = "Enter a positive weight in the selected unit."
        case pressure = "Enter two positive whole numbers with the top number higher than the bottom number."
        case sleep = "Enter a duration between 1 minute and 24 hours."
        case score = "Enter a whole number from 0 to 100."
        case duplicate = "You already logged this for that day. Edit the existing entry in Journal."
        case unavailable = "This entry can’t be changed here."
    }

    mutating func save(_ reading: Reading, now: Date = .now, calendar: Calendar = .current) throws {
        guard reading.date <= now else { throw EntryError.invalidDate }
        let value = reading.value
        switch reading.metric {
        case .weight:
            guard value > 0, value.isFinite, value <= 1_000 else { throw EntryError.weight }
        case .bloodPressure:
            guard let low = reading.secondary, low > 0, low < value, value <= 999,
                  low.rounded() == low, value.rounded() == value else { throw EntryError.pressure }
        case .sleep, .sleepScore:
            if reading.metric == .sleep {
                guard (1...1440).contains(value), value.rounded() == value else { throw EntryError.sleep }
            } else {
                guard (0...100).contains(value), value.rounded() == value else { throw EntryError.score }
            }
            if manual.contains(where: {
                $0.id != reading.id && $0.metric == reading.metric && calendar.isDate($0.date, inSameDayAs: reading.date)
            }) { throw EntryError.duplicate }
        default: throw EntryError.unavailable
        }
        if let index = manual.firstIndex(where: { $0.id == reading.id }) {
            guard manual[index].metric == reading.metric else { throw EntryError.unavailable }
            manual[index] = reading
        } else {
            manual.append(reading)
        }
    }

    func combined(with snapshot: HealthSnapshot, calendar: Calendar = .current) -> [Reading] {
        let localNights = Set(manual.lazy.filter { $0.metric == .sleep }.map { calendar.startOfDay(for: $0.date) })
        let imported = snapshot.readings.filter {
            $0.metric != .sleep || !localNights.contains(calendar.startOfDay(for: $0.date))
        }
        return (manual + imported).sorted { $0.date > $1.date }
    }
}

struct HealthFile {
    var directory: URL = URL.applicationSupportDirectory.appending(path: "MyHealth", directoryHint: .isDirectory)
    private var file: URL { directory.appending(path: "private.json") }

    func load() throws -> HealthArchive {
        do {
            return try JSONDecoder().decode(HealthArchive.self, from: Data(contentsOf: file))
        } catch CocoaError.fileReadNoSuchFile {
            return HealthArchive()
        }
    }

    private func prepareDirectory() throws {
        var folder = directory
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        #if os(iOS)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        #endif
    }

    func write(_ archive: HealthArchive) throws {
        try prepareDirectory()
        let data = try JSONEncoder().encode(archive)
        try data.write(to: file, options: [.atomic, .completeFileProtection])
        NotificationCenter.default.post(name: .init("MyHealth.recordsSaved"), object: nil)
    }

    private func original(_ id: UUID) -> URL {
        directory.appending(path: "lab-\(id.uuidString).original")
    }

    func saveOriginal(_ data: Data, for id: UUID) throws {
        try prepareDirectory()
        try data.write(to: original(id), options: [.atomic, .completeFileProtection])
    }

    func loadOriginal(_ id: UUID) throws -> Data {
        try Data(contentsOf: original(id))
    }

    // Originals are immutable. Prune only files owned by this app after the index commits.
    // Retrying at launch also handles interruption between saving a file and its report.
    func pruneOriginals(keeping reports: [LabReport]) throws {
        let files: [URL]
        do {
            files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
        } catch CocoaError.fileReadNoSuchFile { return }
        let retained = Set(reports.filter { $0.attachment != nil }.map { original($0.id).lastPathComponent })
        for url in files where url.lastPathComponent.hasPrefix("lab-") && url.pathExtension == "original" {
            let identifier = url.deletingPathExtension().lastPathComponent.dropFirst(4)
            if UUID(uuidString: String(identifier)) != nil && !retained.contains(url.lastPathComponent) {
                try FileManager.default.removeItem(at: url)
            }
        }
    }
}

extension Metric {
    static let loggable: [Metric] = [.weight, .bloodPressure, .sleep, .sleepScore]
    var canLog: Bool { Self.loggable.contains(self) }
    static let kilogramsPerPound = 0.45359237

    func converted(_ value: Double, pounds: Bool) -> Double {
        self == .weight && pounds ? value / Self.kilogramsPerPound : value
    }

    func unit(pounds: Bool) -> String {
        switch self {
        case .weight: pounds ? "lb" : "kg"
        case .bloodPressure: "mmHg"
        case .sleep: ""
        case .sleepScore: "/100"
        case .steps: "steps"
        case .exercise: "min"
        case .restingHeartRate: "bpm"
        }
    }

    func display(_ reading: Reading, pounds: Bool) -> String {
        let amount = converted(reading.value, pounds: pounds)
        switch self {
        case .weight: return amount.formatted(.number.precision(.fractionLength(1)))
        case .sleep:
            let minutes = Int(amount.rounded())
            return "\(minutes / 60)h \(minutes % 60)m"
        case .bloodPressure:
            guard let low = reading.secondary else { return "—" }
            return "\(Int(amount.rounded()))/\(Int(low.rounded()))"
        default: return amount.formatted(.number.precision(.fractionLength(0)))
        }
    }
}

// Period dates are local calendar days. Keep individual dates so gaps survive edits.
struct PeriodHistory: Codable, Equatable {
    var entries: [[String]] = []
    var ongoing = false

    static var calendar: Calendar { Calendar(identifier: .gregorian) }
    static func key(_ date: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
    static func date(_ key: String) -> Date? {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3, (1...9999).contains(parts[0]), (1...12).contains(parts[1]),
              (1...31).contains(parts[2]),
              let result = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12)),
              self.key(result) == key else { return nil }
        return result
    }

    static func decode(_ data: Data) throws -> Self {
        let decoder = JSONDecoder()
        let value: Self
        if let legacy = try? decoder.decode([[String]].self, from: data) {
            value = Self(entries: legacy)
        } else {
            value = try decoder.decode(Self.self, from: data)
        }
        var previous = ""
        guard !value.ongoing || !value.entries.isEmpty else { throw CocoaError(.fileReadCorruptFile) }
        for days in value.entries {
            guard !days.isEmpty else { throw CocoaError(.fileReadCorruptFile) }
            for day in days {
                guard day > previous, date(day) != nil else { throw CocoaError(.fileReadCorruptFile) }
                previous = day
            }
        }
        return value
    }

    enum Issue: String, LocalizedError {
        case order = "Choose a start on or before the last day, with no future dates."
        case overlap = "These dates overlap another period. Edit that period or choose different dates."
        case active = "Only the latest period can be ongoing. End it before starting another."
        case stale = "Your history changed. Reopen Period history and try again."
        var errorDescription: String? { rawValue }
    }

    func removing(_ index: Int) -> Self {
        var next = self
        if index == entries.indices.last { next.ongoing = false }
        next.entries.remove(at: index)
        return next
    }

    func updating(_ index: Int?, start: Date, end: Date, active: Bool, today: Date = .now) throws -> Self {
        let first = Self.key(start), last = Self.key(end)
        guard first <= last, last <= Self.key(today) else { throw Issue.order }
        let old = index.map { entries[$0] } ?? []
        var next = index.map { removing($0) } ?? self
        for other in next.entries where first <= other.last! && last >= other[0] { throw Issue.overlap }
        if next.ongoing && (active || last >= next.entries.last![0]) { throw Issue.active }
        if active && first <= (next.entries.last?.last ?? "") { throw Issue.active }
        let prior = Set(old)
        var days = [String]()
        var day = Self.date(first)!
        while Self.key(day) <= last {
            let key = Self.key(day)
            // Only fill extensions. Never infer that a missing interior date was recorded.
            if prior.contains(key) || key <= (old.first ?? first) || key >= (old.last ?? last)
                || key == first || key == last || old.isEmpty { days.append(key) }
            day = Self.calendar.date(byAdding: .day, value: 1, to: day)!
        }
        next.entries.append(days)
        next.entries.sort { $0[0] < $1[0] }
        next.ongoing = active || next.ongoing
        return next
    }
}

extension HealthFile {
    var periodURL: URL { directory.appending(path: "periods-v1.json") }

    func readPeriods() throws -> PeriodHistory {
        do { return try PeriodHistory.decode(Data(contentsOf: periodURL)) }
        catch CocoaError.fileReadNoSuchFile { return PeriodHistory() }
    }

    func writePeriods(_ value: PeriodHistory, replacing current: PeriodHistory) throws {
        guard try readPeriods() == current else { throw PeriodHistory.Issue.stale }
        let bytes = try JSONEncoder().encode(value)
        _ = try PeriodHistory.decode(bytes)
        try prepareDirectory()
        try bytes.write(to: periodURL, options: [.atomic, .completeFileProtection])
        NotificationCenter.default.post(name: .init("MyHealth.recordsSaved"), object: nil)
    }
}
