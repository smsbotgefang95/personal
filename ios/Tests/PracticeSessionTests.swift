import Foundation

@main
enum PracticeSessionTests {
    static func main() throws {
        let source = URL(fileURLWithPath: "ios/Citizenship/Resources/citizenship.json")
        let content = try StudyContent.load(from: source)
        let lookups: Set<Int> = [20, 23, 28, 29, 40, 43, 44, 46, 47]
        var quizCount = 0
        for question in content.questions {
            let lookup = lookups.contains(question.id + 1)
            let interview = PracticeSession(mode: .interview, questions: [question])
            precondition(interview.rounds.isEmpty == lookup)
            let quiz = PracticeSession(mode: .quiz, questions: [question])
            if let round = quiz.current {
                precondition(!lookup && !question.a.contains("\n"))
                precondition(round.choices.count == 4 && Set(round.choices).count == 4)
                precondition(round.choices.contains(question.a))
                quizCount += 1
            }
        }
        precondition(quizCount >= 30)
        var interview = PracticeSession(mode: .interview, questions: content.questions)
        precondition(interview.rounds.count == 10)
        precondition(Set(interview.rounds.map { $0.question.id }).count == 10)
        interview.advance(knewAnswer: true)
        precondition(interview.index == 0)
        for n in 0..<10 {
            interview.reveal()
            interview.advance(knewAnswer: n < 7)
        }
        precondition(interview.current == nil && interview.correct == 7)
        let retry = PracticeSession(mode: .interview, questions: interview.missed)
        precondition(retry.rounds.count == 3)
        precondition(Set(retry.rounds.map(\.question)) == Set(interview.missed))
        var quiz = PracticeSession(mode: .quiz, questions: content.questions)
        precondition(quiz.rounds.count == 10 && Set(quiz.rounds.map { $0.question.id }).count == 10)
        quiz.reveal("invalid choice")
        precondition(!quiz.revealed)
        for (i, round) in quiz.rounds.enumerated() {
            let right = round.question.a
            let wrong = round.choices.first { $0 != right }!
            quiz.reveal(i == 0 ? wrong : right)
            quiz.reveal(right) // second tap is ignored
            quiz.advance()
        }
        precondition(quiz.correct == 9 && quiz.missed == [quiz.rounds[0].question])
        testWordDrop()
        print("Practice passed with \(content.questions.count - lookups.count) interview prompts and \(quizCount) multiple-choice questions. Word Drop passed.")
    }

    static func testWordDrop() {
        let words = ["学习", "工作", "历史", "政府", "历史 ", "", "—"].enumerated().map {
            WordDrop.Entry(id: String($0.offset), word: "Word \($0.offset)", meaning: $0.element)
        }
        var game = WordDrop()
        game.start(with: Array(words.prefix(3)), now: 0)
        precondition(game.phase == .ready)
        game.start(with: words, now: 0)
        precondition(game.choices.count == 4 && Set(game.choices.map(\.meaning)).count == 4)
        game.pause(now: 3)
        game.choose(game.target, now: 20)
        precondition(game.phase == .paused && game.score == 0 && game.remaining(now: 20) == 9)
        game.resume(now: 20)
        precondition(game.remaining(now: 21) == 8)
        for _ in 0..<3 {
            let old = game.target
            game.choose(old, now: 22)
            game.choose(old, now: 22)
            precondition(game.phase == .feedback && game.result == .correct)
            game.next(now: 22)
            precondition(game.target != old)
        }
        precondition(game.streak == 3 && game.score == 35 && game.lives == 3)
        game.choose(game.choices.first { $0 != game.target }, now: 23)
        precondition(game.streak == 0 && game.result == .incorrect && game.lives == 2)
        game.pause(now: 23)
        game.resume(now: 25)
        precondition(game.phase == .feedback && game.result == .incorrect)
        game.next(now: 26)
        game.choose(nil, now: 40)
        precondition(game.result == .timedOut && game.lives == 1)
        game.next(now: 41)
        game.choose(game.target, now: 60)
        game.next(now: 61)
        precondition(game.phase == .finished && game.lives == 0 && game.missed.count == 3)
        game.start(with: words, now: 62)
        precondition(game.phase == .playing && game.lives == 3 && game.score == 0 && game.missed.isEmpty)
    }
}
