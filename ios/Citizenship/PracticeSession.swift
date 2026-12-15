import Foundation

struct PracticeSession {
    enum Mode: String {
        case interview = "Mock interview"
        case quiz = "Quick quiz"
    }

    struct Round {
        let question: StudyQuestion
        let choices: [String]
    }

    let mode: Mode
    let rounds: [Round]
    private(set) var index = 0
    private(set) var missed: [StudyQuestion] = []
    private(set) var revealed = false
    private(set) var selection: String?

    var current: Round? { rounds.indices.contains(index) ? rounds[index] : nil }
    var correct: Int { index - missed.count }

    init(mode: Mode, questions: [StudyQuestion]) {
        self.mode = mode
        rounds = Array(questions.shuffled().compactMap { question -> Round? in
            // Lookup prompts have no answer to check while practicing offline.
            guard !question.a.contains("Answers will vary"), !question.a.contains("Visit uscis.gov") else {
                return nil
            }
            if mode == .interview { return Round(question: question, choices: []) }
            guard let choices = Self.choices(for: question) else { return nil }
            return Round(question: question, choices: choices)
        }.prefix(10))
    }

    mutating func reveal(_ answer: String? = nil) {
        guard !revealed, let current else { return }
        if mode == .quiz {
            guard let answer, current.choices.contains(answer) else { return }
            selection = answer
        }
        revealed = true
    }

    mutating func advance(knewAnswer: Bool? = nil) {
        guard revealed, let current else { return }
        let right = mode == .quiz ? selection == current.question.a : knewAnswer
        guard let right else { return }
        if !right { missed.append(current.question) }
        index += 1
        revealed = false
        selection = nil
    }

    // Only single-answer questions with mutually exclusive choices. Index by
    // printed question number and keep the correct answer in the website data.
    static func choices(for question: StudyQuestion) -> [String]? {
        let alternatives: [String]
        switch question.id + 1 {
        case 1, 5:
            alternatives = ["The Constitution", "The Bill of Rights", "The Declaration of Independence",
                            "The Articles of Confederation"]
        case 3:
            alternatives = ["We the States", "In the Beginning", "We the Citizens"]
        case 7, 18, 19, 21, 22, 26, 39:
            alternatives = ["Two (2)", "Four (4)", "Six (6)", "Nine (9)", "Twenty-seven (27)",
                            "Fifty (50)", "One hundred (100)", "Four hundred thirty-five (435)"]
        case 15, 30, 31, 32, 33, 34:
            alternatives = ["The President", "The Vice President", "The Speaker of the House",
                            "The Chief Justice", "The Secretary of State"]
        case 27:
            alternatives = ["January", "July", "September", "December"]
        case 35:
            alternatives = ["Vetoes bills", "Elects the President", "Appoints federal judges"]
        case 38:
            alternatives = ["The Court of Appeals", "The District Court", "The Tax Court"]
        case 45:
            alternatives = ["Federalist and Whig", "Republican and Green", "Democratic and Libertarian"]
        case 54:
            alternatives = ["Sixteen (16) and older", "Twenty-one (21) and older", "Twenty-five (25) and older"]
        case 56, 99:
            alternatives = ["January 1", "April 15", "July 4", "September 17", "December 25"]
        case 62, 69, 70, 79, 80:
            alternatives = ["(George) Washington", "(Thomas) Jefferson", "(Woodrow) Wilson",
                            "(Franklin) Roosevelt", "(Abraham) Lincoln"]
        case 63:
            alternatives = ["July 4, 1787", "September 17, 1787", "April 19, 1775"]
        case 66:
            alternatives = ["1776", "1789", "1812", "1865"]
        case 82:
            alternatives = ["The Civil War", "The War of 1812", "The Vietnam War"]
        case 89, 90:
            alternatives = ["Pacific (Ocean)", "Atlantic (Ocean)", "Indian (Ocean)", "Arctic (Ocean)"]
        case 94:
            alternatives = ["Philadelphia", "New York City", "Boston"]
        case 98:
            alternatives = ["America the Beautiful", "God Bless America", "My Country, ’Tis of Thee"]
        default:
            return nil
        }
        let others = alternatives.filter { $0 != question.a }.shuffled().prefix(3)
        return ([question.a] + others).shuffled()
    }
}

struct WordDrop {
    struct Entry: Identifiable, Equatable {
        let id: String
        let word: String
        let meaning: String
    }

    enum Phase { case ready, playing, paused, feedback, finished }
    enum Result { case correct, incorrect, timedOut }

    private var pool: [Entry] = []
    private(set) var phase = Phase.ready
    private(set) var choices: [Entry] = []
    private(set) var target: Entry?
    private(set) var result: Result?
    private(set) var score = 0
    private(set) var lives = 3
    private(set) var streak = 0
    private(set) var correct = 0
    private(set) var missed: [Entry] = []
    private var deadline: TimeInterval = 0
    private var pausedSeconds: TimeInterval = 0
    private var duration: TimeInterval { max(4, 12 - Double(score) / 30) }
    static var now: TimeInterval { ProcessInfo.processInfo.systemUptime }

    static func uniqueMeanings(_ entries: [Entry]) -> [Entry] {
        var seen = Set<String>()
        return entries.filter {
            let text = $0.meaning.trimmingCharacters(in: .whitespacesAndNewlines)
            return !text.isEmpty && text != "—" && seen.insert(text).inserted
        }
    }

    mutating func start(with entries: [Entry], now: TimeInterval = now) {
        self = WordDrop()
        pool = Self.uniqueMeanings(entries)
        guard pool.count >= 4 else { return }
        next(now: now)
    }

    mutating func next(now: TimeInterval = now) {
        guard (phase == .ready || phase == .feedback), pool.count >= 4 else { return }
        guard lives > 0 else { phase = .finished; return }
        guard let entry = pool.filter({ $0.id != target?.id }).randomElement() else { return }
        target = entry
        let others = pool.filter { $0.id != entry.id }.shuffled().prefix(3)
        choices = ([entry] + others).shuffled()
        phase = .playing
        result = nil
        deadline = now + duration
    }

    func remaining(now: TimeInterval = now) -> TimeInterval {
        phase == .paused ? pausedSeconds : max(0, deadline - now)
    }

    func fraction(now: TimeInterval = now) -> Double {
        min(1, remaining(now: now) / duration)
    }

    mutating func pause(now: TimeInterval = now) {
        guard phase == .playing || phase == .feedback else { return }
        pausedSeconds = remaining(now: now)
        phase = .paused
    }

    mutating func resume(now: TimeInterval = now) {
        guard phase == .paused else { return }
        phase = result == nil ? .playing : .feedback
        deadline = now + pausedSeconds
    }

    mutating func choose(_ entry: Entry?, now: TimeInterval = now) {
        guard phase == .playing, let target else { return }
        let expired = now >= deadline
        guard expired || entry.map(choices.contains) == true else { return }
        if !expired && entry == target {
            result = .correct
            streak += 1
            correct += 1
            score += 10 + (streak.isMultiple(of: 3) ? 5 : 0)
        } else {
            result = expired ? .timedOut : .incorrect
            streak = 0
            lives -= 1
            missed.append(target)
        }
        phase = .feedback
    }
}
