import Foundation

struct DailyEvent: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let date: String
    let time: String
    let amountMl: Int?
    let volumeMl: Int?
    let color: String?
    let urgency: String?
    let source: String?
    let revision: String?
    let createdAt: String?

    init(id: String = UUID().uuidString, date: String, time: String, amountMl: Int? = nil,
         volumeMl: Int? = nil, color: String? = nil, urgency: String? = nil, source: String? = "My Health",
         revision: String? = nil, createdAt: String? = nil) {
        self.id = id
        self.date = date
        self.time = time
        self.amountMl = amountMl
        self.volumeMl = volumeMl
        self.color = color
        self.urgency = urgency
        self.source = source
        self.revision = revision
        self.createdAt = createdAt
    }
}

enum DailyError: LocalizedError, Equatable {
    case rejected, unavailable, invalidResponse, waterBelowEntries, legacyWater, eventChanged
    case conflict([String: String])

    var errorDescription: String? {
        switch self {
        case .waterBelowEntries: "The total is below the logged drinks. Check the individual water entries."
        case .eventChanged: "This entry may have changed or been deleted. Refresh Daily before trying again."
        case .legacyWater: "This date has an older water total with unclear units. Check the original record before changing water."
        case .rejected: "Check the date, time and values in your entry."
        case .unavailable: "Couldn’t confirm the latest data. Unlock this iPhone and try again."
        case .invalidResponse: "Couldn’t verify saved records. The original files were left in place."
        case .conflict: "This day changed. Review the changes before saving."
        }
    }
}

enum DailySchema {
    static let fieldNames: Set<String> = [
        "workout", "workoutNotes", "stretch", "footbath", "massage", "badMood", "moodReason",
        "wakeOnTime", "sleepOnTime", "sleepTracked", "sleepScore", "minutesAwake", "lateSleepReason",
        "water", "stopWaterTime", "nightUrination"
    ]

}
