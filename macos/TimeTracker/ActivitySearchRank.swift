import Foundation

struct ActivitySearchRank {
    private let terms: [String]

    init(_ query: String) {
        terms = Self.words(query)
    }

    private static func words(_ value: String) -> [String] {
        value.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: .current)
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init)
    }

    func rank(task: String, list: String) -> Int? {
        guard !terms.isEmpty else { return 0 }
        let name = Self.words(task)
        if name == terms { return 0 }
        func matches(_ words: [String]) -> Bool {
            terms.allSatisfy { term in words.contains { $0.hasPrefix(term) } }
        }
        if matches(name) { return name.first?.hasPrefix(terms[0]) == true ? 1 : 2 }
        return matches(name + Self.words(list)) ? 3 : nil
    }
}
