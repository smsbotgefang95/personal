import Foundation

struct IslandTaskLabel {
    let full: String
    let short: String

    init(_ task: String) {
        full = task.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        // Drop decorative emoji only when the full title won't fit. Keep
        // numbers, punctuation, non-Latin text and emoji-only names intact.
        let words = full.drop { character in
            character.isWhitespace || character.unicodeScalars.contains {
                $0.properties.isEmojiPresentation || $0.value == 0xFE0F
            }
        }
        short = words.isEmpty ? full : String(words)
    }
}
