import Foundation

@main
struct HealthProfileTests {
    static func main() throws {
        try birthdayAndPersistence()
        unitsAndValidation()
        optionalGoals()
        print("Health profile tests passed")
    }

    static func birthdayAndPersistence() throws {
        let calendar = Calendar(identifier: .gregorian)
        func date(_ year: Int, _ month: Int, _ day: Int) -> Date {
            calendar.date(from: DateComponents(year: year, month: month, day: day))!
        }
        var profile = HealthProfile()
        precondition(profile.age() == nil && profile.heightCM == nil)
        profile.birthday = DateComponents(year: 2001, month: 2, day: 29)
        precondition(profile.age() == nil)
        profile.birthDate = date(2000, 8, 8)
        precondition(profile.age(on: date(1999, 8, 8)) == nil)
        precondition(profile.age(on: date(2025, 8, 7)) == 24)
        precondition(profile.age(on: date(2025, 8, 8)) == 25)
        precondition(profile.birthday?.timeZone == nil && profile.birthday?.hour == nil)
        profile.goals = "Test goal"
        profile.familyHistory = "Test note"
        let encoded = try JSONEncoder().encode(profile)
        let copy = try JSONDecoder().decode(HealthProfile.self, from: encoded)
        precondition(copy == profile)
    }

    static func unitsAndValidation() {
        var profile = HealthProfile()
        var fields = ProfileNumbers(profile)
        fields.height = "70"
        fields.weight = "150.5"
        fields.steps = "5000"
        fields.switchUnits(to: false, profile: &profile)
        precondition(!profile.usePounds && fields.steps == "5000")
        precondition(abs(profile.heightCM! - 177.8) < 0.00001)
        precondition(abs(profile.weightGoalKG! - 68.265651685) < 0.00001)
        let kg = profile.weightGoalKG
        fields.applyMeasurements(to: &profile)
        fields.switchUnits(to: true, profile: &profile)
        precondition(profile.weightGoalKG == kg && fields.height == ProfileNumbers.heightText(177.8, pounds: true))
        precondition(fields.measurementError == nil)
        for invalid in ["0", "-1", "1e2", "1.2.3", "inf", "20 lb"] {
            fields.weight = invalid
            precondition(fields.measurementError != nil)
            fields.switchUnits(to: false, profile: &profile)
            precondition(profile.usePounds && profile.weightGoalKG == kg)
        }
        fields.height = ""
        fields.weight = ""
        fields.applyMeasurements(to: &profile)
        precondition(profile.weightGoalKG == nil && profile.heightCM == nil)
    }

    static func optionalGoals() {
        var fields = ProfileNumbers(HealthProfile())
        precondition(fields.stepGoal == nil && fields.sleepMinutes == nil && fields.goalError == nil)
        fields.steps = "3.1"
        precondition(fields.goalError != nil)
        fields.steps = "٦٠٠٠"
        fields.hours = "7"
        fields.minutes = "30"
        precondition(fields.goalError == nil && fields.stepGoal == 6000 && fields.sleepMinutes == 450)
        fields.minutes = "60"
        precondition(fields.goalError != nil)
        fields.hours = "24"
        fields.minutes = "1"
        precondition(fields.goalError != nil)
        fields.minutes = ""
        precondition(fields.sleepMinutes == 1440)
    }
}
