import Foundation

@main
enum StudyContentTests {
    static func main() throws {
        let source = URL(fileURLWithPath: "ios/Citizenship/Resources/citizenship.json")
        let deck = try StudyContent.load(from: source)
        let questions = deck.questions
        let words = Dictionary(uniqueKeysWithValues: deck.words.map { ($0.id, $0) })
        precondition(questions.map(\.id) == Array(0..<100))
        precondition(questions[0].a == "The Constitution" && questions[0].aZh == "《宪法》")
        precondition(questions[0].clipURL?.query?.hasSuffix("&t=26s") == true)
        precondition(questions[99].clipURL?.query?.hasSuffix("&t=4150s") == true)
        precondition(words.count == 407 && deck.words.reduce(0) { $0 + $1.count } == 940)
        precondition(deck.words.map(\.count) == deck.words.map(\.count).sorted(by: >))
        precondition(words["constitution"]?.count == 16 && words["constitution"]?.questionIDs.count == 14)
        precondition(words["constitution"]?.label == "政府 / 法律")
        precondition(words["government"]?.meaning == "政府")
        precondition(words["hundr"]?.display == "hundred" && words["hundr"]?.meaning == "百／一百")
        precondition(questions[7].wordIDs.contains("declare"))
        precondition(questions[20].wordIDs.contains("vote"))
        precondition(questions[60].wordIDs.contains("house"))
        precondition(!questions[56].qZh.contains("公民"))

        for question in questions {
            precondition(!question.qZh.isEmpty && !question.aZh.isEmpty && !question.cZh.isEmpty)
            precondition(question.clipURL?.scheme == "https" && question.clipURL?.host == "www.youtube.com")
            precondition(Set(question.wordIDs).count == question.wordIDs.count)
            for id in question.wordIDs {
                precondition(words[id]?.questionIDs.contains(question.id) == true)
            }
        }
        for word in deck.words {
            precondition(!word.display.isEmpty && word.meaning.range(of: #"\p{Han}"#, options: .regularExpression) != nil)
            precondition(!word.questionIDs.isEmpty && word.count >= word.questionIDs.count)
            precondition(word.questionIDs == questions.filter { $0.wordIDs.contains(word.id) }.map(\.id))
        }
        precondition(deck.defaultWordStatuses.count == 40)
        precondition(deck.defaultWordStatuses["constitution"] == "learned")
        for (id, status) in deck.defaultWordStatuses {
            precondition(words[id] != nil && ["tolearn", "learning", "review", "learned"].contains(status))
        }
        print("Study deck, bilingual text, vocabulary links, video timestamps and default statuses passed.")
    }
}
