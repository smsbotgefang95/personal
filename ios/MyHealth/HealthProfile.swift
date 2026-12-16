import Foundation

struct HealthProfile: Codable, Equatable {
    var name = ""
    var birthday: DateComponents?
    var biologicalSex = ""
    var gender = ""
    var heightCM: Double?
    var usePounds = true

    var stepGoal: Int?
    var sleepGoalMinutes: Int?
    var weightGoalKG: Double?
    var goals = ""
    var clinicianTargets = ""

    var conditions = ""
    var familyHistory = ""
    var medications = ""
    var allergies = ""
    var surgeries = ""
    var ethnicity = ""
    var smoking = ""
    var alcohol = ""

    // Store the civil date without a time zone so travelling cannot change the birthday.
    private static var calendar: Calendar { Calendar(identifier: .gregorian) }

    var birthDate: Date? {
        get {
            guard let year = birthday?.year, let month = birthday?.month, let day = birthday?.day else {
                return nil
            }
            let components = DateComponents(year: year, month: month, day: day)
            guard components.isValidDate(in: Self.calendar) else { return nil }
            return Self.calendar.date(from: components)
        }
        set {
            birthday = newValue.map { Self.calendar.dateComponents([.year, .month, .day], from: $0) }
        }
    }

    func age(on date: Date = Date()) -> Int? {
        guard let birthDate, birthDate <= date else { return nil }
        return Self.calendar.dateComponents([.year], from: birthDate, to: date).year
    }
}

// Keep partial keyboard input separate from the profile. Never round-trip an untouched
// measurement through the displayed precision when the user edits other fields.
struct ProfileNumbers: Equatable {
    private var pounds: Bool
    var height: String
    var weight: String
    var steps: String
    var hours: String
    var minutes: String

    init(_ profile: HealthProfile) {
        pounds = profile.usePounds
        height = profile.heightCM.map { Self.heightText($0, pounds: profile.usePounds) } ?? ""
        weight = profile.weightGoalKG.map { Self.format(Metric.weight.converted($0, pounds: profile.usePounds)) } ?? ""
        steps = profile.stepGoal.map(String.init) ?? ""
        hours = profile.sleepGoalMinutes.map { String($0 / 60) } ?? ""
        minutes = profile.sleepGoalMinutes.map { String($0 % 60) } ?? ""
    }

    static func heightText(_ cm: Double, pounds: Bool) -> String { format(pounds ? cm / 2.54 : cm) }

    private static func format(_ value: Double) -> String {
        value.formatted(.number.grouping(.never).precision(.fractionLength(0...2)))
    }

    // Accept native decimal digits and separators without treating pasted text as a partial number.
    static func normalized(_ input: String) -> String {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: Locale.current.decimalSeparator ?? ".", with: ".")
        return text.map { $0.wholeNumberValue.map(String.init) ?? String($0) }.joined()
    }

    static func decimal(_ input: String) -> Double? {
        let text = normalized(input)
        guard text.allSatisfy({ $0.isNumber || $0 == "." }) else { return nil }
        return Double(text)
    }

    var stepGoal: Int? { Int(Self.normalized(steps)) }
    var sleepMinutes: Int? {
        guard !hours.isEmpty || !minutes.isEmpty,
              let h = Int(hours.isEmpty ? "0" : Self.normalized(hours)), (0...24).contains(h),
              let m = Int(minutes.isEmpty ? "0" : Self.normalized(minutes)), (0...59).contains(m),
              (1...1440).contains(h * 60 + m) else { return nil }
        return h * 60 + m
    }

    private var heightCM: Double? { Self.decimal(height).map { pounds ? $0 * 2.54 : $0 } }
    private var weightKG: Double? { Self.decimal(weight).map { pounds ? $0 * Metric.kilogramsPerPound : $0 } }

    var measurementError: String? {
        if !height.isEmpty && !(0.1...300).contains(heightCM ?? 0) {
            return "Check your height in \(pounds ? "inches" : "centimeters") or leave it blank."
        }
        if !weight.isEmpty && !(0.01...1000).contains(weightKG ?? 0) {
            return "Check your target weight in \(pounds ? "pounds" : "kilograms") or leave it blank."
        }
        return nil
    }

    var goalError: String? {
        if !steps.isEmpty && (stepGoal ?? 0) <= 0 { return "Use a positive whole number for steps." }
        if (!hours.isEmpty || !minutes.isEmpty) && sleepMinutes == nil {
            return "Enter 1 minute to 24 hours of sleep. Use 0–59 for minutes."
        }
        return nil
    }

    func applyMeasurements(to profile: inout HealthProfile) {
        let previous = ProfileNumbers(profile)
        if previous.height != height { profile.heightCM = heightCM }
        if previous.weight != weight { profile.weightGoalKG = weightKG }
    }

    mutating func switchUnits(to usePounds: Bool, profile: inout HealthProfile) {
        guard measurementError == nil else { return }
        applyMeasurements(to: &profile)
        profile.usePounds = usePounds
        let updated = ProfileNumbers(profile)
        pounds = usePounds
        height = updated.height
        weight = updated.weight
    }
}
