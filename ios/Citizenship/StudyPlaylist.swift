import Foundation

enum QuestionAudio: String, CaseIterable {
    case youtube = "YouTube"
    case voice = "iPhone voice"

    func available(for question: StudyQuestion?, offline: Bool) -> QuestionAudio {
        guard self == .youtube, !offline, let start = question?.clipStart, let end = question?.clipEnd,
              start.isFinite, end.isFinite, start >= 0, end > start else { return .voice }
        return .youtube
    }
}

// Study previews play once without replacing the independent Listen queue.
struct RecordingRequest: Identifiable {
    let id = UUID()
    let preview: StudyQuestion?
}

struct RecordingPlayback {
    enum State: String {
        case loading, playing, paused, blocked, ended, error, interrupted
    }

    private(set) var state = State.loading
    private(set) var token = 1

    mutating func restart() {
        token += 1
        state = .loading
    }

    mutating func interrupt() {
        guard state != .ended else { return }
        token += 1
        state = .interrupted
    }

    mutating func receiveCard(_ event: State, token: Int) {
        guard token == self.token, state != .interrupted, state != .error else { return }
        if event == .ended { restart() }
        else { state = event }
    }

    func dismissed(queue: inout StudyPlaylist, isQueue: Bool) {
        // Keep the last card visible on the completion screen, but make
        // the next press of Play start a new pass through the full queue.
        if isQueue && state == .ended { queue.load(queue.items) }
    }

    mutating func receive(_ event: State, token: Int, queue: inout StudyPlaylist, isQueue: Bool) {
        guard token == self.token, state != .interrupted, state != .error, state != .ended else { return }
        state = event
        if event == .ended && isQueue && queue.move(1) { restart() }
    }
}

enum ReadingMode: String, CaseIterable {
    case both = "Question and answer"
    case questions = "Questions only"
    case bilingual = "English and Chinese"
}

struct StudyPlaylist {
    struct Line {
        let text: String
        let language: String
        let delay: TimeInterval
        let isAnswer: Bool
    }

    private(set) var items: [StudyQuestion] = []
    private(set) var index = 0
    var mode = ReadingMode.both
    var thinkingTime: TimeInterval = 3
    var repeatAll = false

    var current: StudyQuestion? { items.indices.contains(index) ? items[index] : nil }

    mutating func load(_ questions: [StudyQuestion], startID: Int? = nil) {
        items = questions
        index = items.firstIndex { $0.id == startID } ?? 0
    }

    // A start from a Learned card should still play every learned item once,
    // even when the selected card was last in the original ordering.
    mutating func loadCycle(_ questions: [StudyQuestion], startingAt id: Int? = nil) {
        let start = questions.firstIndex { $0.id == id } ?? 0
        load(Array(questions[start...] + questions[..<start]))
    }

    mutating func move(_ distance: Int) -> Bool {
        guard !items.isEmpty else { return false }
        let position = index + distance
        if items.indices.contains(position) {
            index = position
        } else if repeatAll {
            index = position < 0 ? items.count - 1 : 0
        } else { return false }
        return true
    }

    func cardLines(_ question: StudyQuestion) -> [Line] {
        var card = self
        card.load([question])
        if card.mode == .questions { card.mode = .both }
        return card.lines()
    }

    func lines() -> [Line] {
        guard let item = current else { return [] }
        var lines = [Line(text: item.q, language: "en-US",
                          delay: mode == .bilingual ? 0.5 : thinkingTime, isAnswer: false)]
        if mode == .bilingual {
            lines.append(Line(text: item.qZh, language: "zh-CN", delay: thinkingTime, isAnswer: false))
        }
        if mode != .questions {
            lines.append(Line(text: item.a, language: "en-US", delay: 1, isAnswer: true))
        }
        if mode == .bilingual {
            lines.append(Line(text: item.aZh, language: "zh-CN", delay: 1, isAnswer: true))
        }
        return lines
    }

    static func spoken(_ text: String) -> String {
        // Don't read both “Four hundred thirty-five” and the duplicate “(435)”.
        text.replacingOccurrences(of: #" \([0-9,]+\)|（[0-9,]+）"#, with: "", options: .regularExpression)
            .replacingOccurrences(of: "uscis.gov/citizenship/testupdates", with: "U S C I S test updates")
            .replacingOccurrences(of: "• ", with: "")
            .replacingOccurrences(of: "\n", with: ". ")
    }
}
