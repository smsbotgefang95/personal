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
        precondition(questions[0].clipStart == 26 && questions[0].clipEnd == 42.65)
        precondition(questions[99].clipStart == 4150 && questions[99].clipEnd == 4175.65)
        let legacy = try JSONDecoder().decode(StudyQuestion.self, from: Data(
            #"{"id":0,"c":"","cZh":"","q":"","qZh":"","a":"","aZh":"","wordIDs":[],"clipURL":"https://www.youtube.com/watch?v=NOgIOIFBPB0&t=26s"}"#.utf8))
        precondition(legacy.clipURL == questions[0].clipURL && legacy.clipStart == nil && legacy.clipEnd == nil)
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

        var previousEnd: TimeInterval = 0
        for question in questions {
            precondition(!question.qZh.isEmpty && !question.aZh.isEmpty && !question.cZh.isEmpty)
            precondition(question.clipURL?.scheme == "https" && question.clipURL?.host == "www.youtube.com")
            guard let start = question.clipStart, let end = question.clipEnd else {
                preconditionFailure("Missing YouTube timing for question \(question.id + 1)")
            }
            precondition(start >= previousEnd && end > start && end.isFinite)
            precondition(question.clipURL?.query == "v=NOgIOIFBPB0&t=\(Int(start))s")
            previousEnd = end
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
