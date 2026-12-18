import Foundation

@main
enum StudyPlaylistTests {
    static func main() throws {
        let source = URL(fileURLWithPath: "ios/Citizenship/Resources/citizenship.json")
        let deck = try StudyContent.load(from: source)
        testRecordings(deck)
        testLearnedQueue(deck)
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
        let card = deck.questions[4]
        precondition(list.cardLines(card).map(\.text) == [card.q, card.a])
        precondition(list.current?.id == 5 && list.mode == .questions)
        var loop = RecordingPlayback()
        let first = loop.token
        loop.receiveCard(.ended, token: first)
        precondition(loop.token == first + 1 && loop.state == .loading)
        loop.receiveCard(.ended, token: first)
        precondition(loop.token == first + 1)
        loop.interrupt()
        loop.receiveCard(.ended, token: first + 1)
        precondition(loop.state == .interrupted)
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

    static func testLearnedQueue(_ deck: StudyContent) {
        // Noncontiguous questions exercise jumps between distant video times.
        let group = (0..<21).map { deck.questions[$0 * 4 + 1] }
        var queue = StudyPlaylist()
        queue.loadCycle([])
        precondition(queue.current == nil)
        for first in [nil, group[5].id, group.last?.id] {
            queue.loadCycle(group, startingAt: first)
            let initial = queue.current
            precondition(initial?.id == (first ?? group[0].id))
            var playback = RecordingPlayback()
            var visited: [Int] = []
            for n in 1...group.count {
                let item = queue.current!
                precondition(QuestionAudio.youtube.available(for: item, offline: false) == .youtube)
                precondition(queue.items.count == 21 && queue.index == n - 1)
                visited.append(item.id)
                playback.receive(.playing, token: n, queue: &queue, isQueue: true)
                playback.receive(.ended, token: n, queue: &queue, isQueue: true)
            }
            precondition(Set(visited) == Set(group.map(\.id)))
            precondition(playback.state == .ended)
            playback.interrupt()
            playback.dismissed(queue: &queue, isQueue: true)
            precondition(queue.index == 0 && queue.current == initial)
        }
        queue.loadCycle(group)
        var playing = RecordingPlayback()
        playing.receive(.ended, token: 1, queue: &queue, isQueue: true)
        playing.dismissed(queue: &queue, isQueue: true)
        precondition(queue.index == 1 && queue.current == group[1])
        print("All 21 learned clips play once from first, middle and last cards. Completed queues restart.")
    }

    static func testRecordings(_ deck: StudyContent) {
        for question in deck.questions {
            precondition(QuestionAudio.youtube.available(for: question, offline: false) == .youtube)
            precondition(QuestionAudio.youtube.available(for: question, offline: true) == .voice)
            precondition(QuestionAudio.voice.available(for: question, offline: false) == .voice)
        }
        precondition(QuestionAudio.youtube.available(for: nil, offline: false) == .voice)
        var queue = StudyPlaylist()
        queue.load([deck.questions[22], deck.questions[5], deck.questions[72]], startID: 5)
        var playback = RecordingPlayback()
        playback.receive(.ended, token: 1, queue: &queue, isQueue: false)
        precondition(queue.current?.id == 5 && playback.state == .ended)
        playback.restart()
        for event in [RecordingPlayback.State.blocked, .playing, .paused, .playing] {
            playback.receive(event, token: 2, queue: &queue, isQueue: true)
            precondition(playback.state == event && queue.current?.id == 5)
        }
        playback.receive(.ended, token: 2, queue: &queue, isQueue: true)
        precondition(queue.current?.id == 72 && playback.state == .loading)
        playback.receive(.ended, token: 2, queue: &queue, isQueue: true)
        precondition(playback.state == .loading && playback.token == 3)
        playback.receive(.error, token: 3, queue: &queue, isQueue: true)
        playback.receive(.ended, token: 3, queue: &queue, isQueue: true)
        precondition(playback.state == .error && queue.current?.id == 72)
        precondition(queue.lines().first?.text == deck.questions[72].q)
        playback.restart()
        playback.interrupt()
        playback.receive(.ended, token: 4, queue: &queue, isQueue: true)
        precondition(playback.state == .interrupted && queue.current?.id == 72)
        playback.restart()
        playback.receive(.ended, token: playback.token, queue: &queue, isQueue: true)
        precondition(playback.state == .ended && queue.current?.id == 72)
        queue.repeatAll = true
        playback.restart()
        playback.receive(.ended, token: playback.token, queue: &queue, isQueue: true)
        precondition(playback.state == .loading && queue.current?.id == 22)
        print("YouTube routing, offline voice, previews, filtered queues, errors and interruptions passed.")
    }
}
