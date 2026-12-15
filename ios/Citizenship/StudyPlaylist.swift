import Foundation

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
