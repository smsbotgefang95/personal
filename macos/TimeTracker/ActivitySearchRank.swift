import Foundation

struct ActivitySearchRank {
    private let terms: [String]

    private let longestFirst: [String]

    init(_ query: String) {
        terms = Self.words(query)
        // Reserve specific prefixes before shorter ones can consume their words.
        longestFirst = terms.sorted { $0.count > $1.count }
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
            var remaining = words
            for term in longestFirst {
                guard let index = remaining.firstIndex(where: { $0.hasPrefix(term) }) else { return false }
                remaining.remove(at: index)
            }
            return true
        }
        if matches(name) { return name.first?.hasPrefix(terms[0]) == true ? 1 : 2 }
        return matches(name + Self.words(list)) ? 3 : nil
    }
}
