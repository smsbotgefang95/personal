import Foundation

@main
enum StudyPlaylistTests {
    static func main() throws {
        let source = URL(fileURLWithPath: "ios/Citizenship/Resources/citizenship.json")
        let deck = try StudyContent.load(from: source)
        var list = StudyPlaylist()
        precondition(list.lines().isEmpty && !list.move(1))
        list.load(deck.questions, startID: 98)
        precondition(list.index == 98 && list.current?.id == 98)
        precondition(list.lines().map(\.text) == [deck.questions[98].q, deck.questions[98].a])
        precondition(list.move(1) && !list.move(1))
        list.repeatAll = true
        precondition(list.move(1) && list.index == 0)
        precondition(list.move(-1) && list.index == 99)
        list.load([deck.questions[5], deck.questions[1]], startID: 90)
        list.thinkingTime = 7
        list.mode = .questions
        precondition(list.lines().map(\.text) == [deck.questions[5].q] && list.lines()[0].delay == 7)
        list.mode = .bilingual
        let lines = list.lines()
        precondition(lines.map(\.language) == ["en-US", "zh-CN", "en-US", "zh-CN"])
        precondition(lines.map(\.isAnswer) == [false, false, true, true])
        precondition(lines[1].delay == 7 && lines[3].text == deck.questions[5].aZh)
        precondition(StudyPlaylist.spoken("• One hundred (100)\n• Six (6)") == "One hundred. Six")
        precondition(StudyPlaylist.spoken("九（9）位") == "九位")
        precondition(StudyPlaylist.spoken("July 4, 1776") == "July 4, 1776")
        precondition(!StudyPlaylist.spoken(deck.questions[27].a).contains(".gov/"))
        print("Listening order, queue boundaries, replay, thinking time, languages and speech cleanup passed.")
    }
}
