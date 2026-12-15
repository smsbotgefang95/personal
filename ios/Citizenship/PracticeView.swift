import SwiftUI

struct PracticeView: View {
    let content: StudyContent

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    NavigationLink {
                        PracticeRun(mode: .interview, questions: content.questions)
                    } label: {
                        VStack(alignment: .leading, spacing: 14) {
                            HStack {
                                Image(systemName: "waveform").font(.largeTitle)
                                Spacer()
                                Text("10 questions").font(.subheadline.weight(.medium))
                            }
                            Text("Mock interview").font(.title.bold())
                            Text("Listen to each question, answer aloud and check your response.")
                                .foregroundStyle(.white.opacity(0.88))
                            Label("Start interview", systemImage: "play.fill")
                                .font(.headline).padding(.vertical, 11).padding(.horizontal, 18)
                                .foregroundStyle(Color(red: 0.06, green: 0.21, blue: 0.26))
                                .background(.white, in: Capsule())
                        }
                        .foregroundStyle(.white)
                        .padding(22)
                        .background(Color.deepSea, in: RoundedRectangle(cornerRadius: 24))
                    }
                    NavigationLink {
                        PracticeRun(mode: .quiz, questions: content.questions)
                    } label: {
                        option("Quick quiz", "Choose an answer for each of 10 random civics questions.",
                               "checklist", .ocean)
                    }.accessibilityIdentifier("quickQuiz")
                    NavigationLink {
                        WordDropView(words: content.words)
                    } label: {
                        option("Word Drop", "Match spoken English words to falling Chinese meanings.",
                               "square.grid.2x2.fill", .sun)
                    }
                }
                .buttonStyle(.plain)
                .padding()
            }
            .background(Color.paper)
            .navigationTitle("Practice")
        }
    }

    private func option(_ title: String, _ subtitle: String, _ icon: String, _ color: Color) -> some View {
        HStack(spacing: 14) {
            Image(systemName: icon).font(.title2).foregroundStyle(color)
                .frame(width: 48, height: 48).background(color.opacity(0.13), in: Circle())
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.title3.bold()).foregroundStyle(Color.ink)
                Text(subtitle).font(.subheadline).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Image(systemName: "chevron.right").font(.footnote.bold()).foregroundStyle(.secondary)
        }.studyCard()
    }
}

private struct PracticeRun: View {
    let questions: [StudyQuestion]
    @State private var session: PracticeSession
    @State private var showChinese = false
    @Environment(StudyProgress.self) private var progress
    @Environment(StudyPlayer.self) private var player

    init(mode: PracticeSession.Mode, questions: [StudyQuestion]) {
        self.questions = questions
        _session = State(initialValue: PracticeSession(mode: mode, questions: questions))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let round = session.current {
                    HStack {
                        Text("Question \(session.index + 1) of \(session.rounds.count)").font(.headline)
                        Spacer()
                        Text("\(session.correct) correct").foregroundStyle(Color.ocean)
                    }.monospacedDigit()
                    ProgressView(value: Double(session.index + 1), total: Double(session.rounds.count))
                        .tint(.ocean)
                    prompt(round.question)
                    if session.revealed {
                        answer(round.question)
                    } else if session.mode == .quiz {
                        options(round)
                    } else {
                        Text("Say your answer aloud, then check it below.").foregroundStyle(.secondary)
                        Button("Show answer") { session.reveal() }.practiceButton()
                    }
                } else {
                    summary
                }
            }
            .padding()
        }
        .id(session.index)
        .background(Color.paper)
        .navigationTitle(session.mode.rawValue)
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: session.index, initial: true) { _, _ in
            player.stopPreview()
            if session.mode == .interview, let prompt = session.current?.question.q {
                player.say(prompt)
            }
        }
        .onDisappear { player.stopPreview() }
    }

    private func prompt(_ question: StudyQuestion) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(question.q).font(.title2.bold()).foregroundStyle(Color.ink)
            if showChinese || session.revealed {
                Text(question.qZh).foregroundStyle(.secondary)
            }
            HStack {
                SpeakButton(text: question.q)
                Spacer()
                if !session.revealed {
                    Button(showChinese ? "Hide Chinese" : "Show Chinese") { showChinese.toggle() }
                }
            }.font(.subheadline.weight(.semibold)).buttonStyle(.bordered)
        }.studyCard()
    }

    private func options(_ round: PracticeSession.Round) -> some View {
        ForEach(round.choices, id: \.self) { choice in
            Button {
                session.reveal(choice)
            } label: {
                HStack(spacing: 12) {
                    Image(systemName: "circle").foregroundStyle(Color.secondary)
                    Text(choice).multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .studyCard()
            }
            .buttonStyle(.plain)
        }
    }

    @ViewBuilder private func answer(_ question: StudyQuestion) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            if let choice = session.selection, choice != question.a {
                Label("You chose \(choice)", systemImage: "xmark.circle.fill")
                    .font(.subheadline).foregroundStyle(.red)
                Divider()
            }
            HStack {
                if session.selection == question.a {
                    Label("Correct", systemImage: "checkmark.circle.fill")
                } else {
                    Text(session.mode == .interview ? "Answer" : "Correct answer")
                }
                Spacer()
                SpeakButton(text: question.a)
            }.font(.headline).foregroundStyle(Color.ocean)
            Text(question.a)
            Text(question.aZh).foregroundStyle(.secondary)
        }.studyCard()
        if session.mode == .interview {
            HStack {
                Button("Missed it") { session.advance(knewAnswer: false) }
                    .buttonStyle(.bordered).controlSize(.large)
                Button("Got it") { session.advance(knewAnswer: true) }.practiceButton()
            }
        } else {
            Button(session.index + 1 == session.rounds.count ? "See results" : "Next question") {
                session.advance()
            }.practiceButton()
        }
    }

    @ViewBuilder private var summary: some View {
        VStack(spacing: 10) {
            Image(systemName: session.missed.isEmpty ? "star.fill" : "checkmark.seal.fill")
                .font(.largeTitle).foregroundStyle(Color.sun)
            Text("\(session.correct) of \(session.rounds.count) correct").font(.title.bold())
            Text(session.missed.isEmpty ? "You got every question!" : "Review your missed questions below.")
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity).studyCard()
        if !session.missed.isEmpty {
            Button("Retry missed questions") {
                session = PracticeSession(mode: session.mode, questions: session.missed)
            }.practiceButton()
        }
        Button("New round", systemImage: "shuffle") {
            session = PracticeSession(mode: session.mode, questions: questions)
        }.buttonStyle(.bordered).controlSize(.large)
        ForEach(session.missed) { question in
            VStack(alignment: .leading, spacing: 10) {
                Text("Q\(question.id + 1)  \(question.q)").font(.headline)
                Text(question.qZh).foregroundStyle(.secondary)
                Divider()
                Text(question.a)
                Text(question.aZh).foregroundStyle(.secondary)
                if progress.override(for: question.id) == .review {
                    Label("Marked for review", systemImage: "checkmark").foregroundStyle(Color.ocean)
                } else {
                    Button("Mark for review", systemImage: "bookmark") {
                        progress.setQuestion(question.id, .review)
                    }.buttonStyle(.bordered)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .studyCard()
        }
    }
}

private struct WordDropView: View {
    let words: [StudyWord]
    @Environment(StudyProgress.self) private var progress
    @Environment(StudyPlayer.self) private var player
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var textSize
    @AppStorage("wordDropBest") private var best = 0
    @State private var game = WordDrop()
    @State private var allWords = false

    private var pool: [WordDrop.Entry] {
        WordDrop.uniqueMeanings(words.compactMap { word in
            guard allWords || progress.wordStatus(word.id) != .tolearn else { return nil }
            return .init(id: word.id, word: progress.label(for: word), meaning: progress.meaning(for: word))
        })
    }

    var body: some View {
        GeometryReader { bounds in
            ScrollView {
                VStack(spacing: 18) {
                    HStack {
                        metric("Score", game.score)
                        metric("Streak", game.streak)
                        metric("Best", best)
                    }.studyCard()
                    switch game.phase {
                    case .ready, .finished:
                        lobby
                    case .paused:
                        Text("Paused").font(.title.bold())
                        Button("Resume", systemImage: "play.fill") { game.resume() }.practiceButton()
                        Button("End game") { game = WordDrop() }.buttonStyle(.bordered)
                    case .playing, .feedback:
                        playfield(height: bounds.size.height)
                    }
                }.padding()
            }
        }
        .background(Color.paper)
        .navigationTitle("Word Drop")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: game.phase) { await runPhase() }
        .onChange(of: game.score) { _, score in best = max(best, score) }
        .onChange(of: phase) { _, value in if value != .active { pause() } }
        .onDisappear { pause() }
    }

    private func metric(_ label: String, _ value: Int) -> some View {
        VStack(spacing: 4) {
            Text("\(value)").font(.title2.bold().monospacedDigit()).foregroundStyle(Color.ink)
            Text(label).font(.subheadline).foregroundStyle(.secondary)
        }.frame(maxWidth: .infinity)
    }

    @ViewBuilder private var lobby: some View {
        let entries = pool
        VStack(spacing: 14) {
            Image(systemName: game.phase == .finished ? "flag.checkered" : "ear")
                .font(.largeTitle).foregroundStyle(Color.ocean)
            Text(game.phase == .finished ? "Game over · \(game.correct) correct" : "Listen and match")
                .font(.title2.bold())
            Text("Tap the Chinese meaning before time runs out. You have three lives. Every third correct answer in a row earns five extra points.")
                .foregroundStyle(.secondary).multilineTextAlignment(.center)
            Picker("Words", selection: $allWords) {
                Text("Study words").tag(false)
                Text("All words").tag(true)
            }.pickerStyle(.segmented)
            Text(allWords ? "\(entries.count) distinct translations" : "\(entries.count) words in Learning, Review or Learned")
                .font(.footnote).foregroundStyle(.secondary)
            if entries.count < 4 { Text("Mark four words as Learning or choose All words.") }
            Button(game.phase == .finished ? "Play again" : "Start game") {
                game.start(with: entries)
            }.practiceButton().disabled(entries.count < 4)
        }.studyCard()
        if !game.missed.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Missed words").font(.headline)
                ForEach(WordDrop.uniqueMeanings(game.missed)) { entry in
                    Button {
                        player.say(entry.word)
                    } label: {
                        HStack {
                            Image(systemName: "speaker.wave.2.fill")
                            Text(entry.word)
                            Spacer()
                            Text(entry.meaning)
                        }.padding(.vertical, 6)
                    }
                }
            }.studyCard()
        }
    }

    @ViewBuilder private func playfield(height: CGFloat) -> some View {
        HStack {
            HStack(spacing: 5) {
                ForEach(0..<3) { index in
                    Image(systemName: index < game.lives ? "heart.fill" : "heart")
                        .foregroundStyle(index < game.lives ? Color.red : Color.secondary)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(game.lives) lives remaining")
            Spacer()
            Button("Replay", systemImage: "speaker.wave.2.fill") {
                if let target = game.target { player.say(target.word) }
            }.buttonStyle(.bordered)
            Button("Pause", systemImage: "pause.fill") { pause() }
                .labelStyle(.iconOnly).buttonStyle(.bordered)
        }
        if let result = game.result, let target = game.target {
            VStack(spacing: 16) {
                Image(systemName: result == .correct ? "checkmark.circle.fill" : "xmark.circle.fill")
                    .font(.largeTitle).foregroundStyle(result == .correct ? Color.ocean : Color.red)
                Text(result == .correct ? "Correct" : result == .timedOut ? "Time’s up" : "Try again")
                Text(target.word).font(.title.bold())
                Text(target.meaning).font(.title2)
            }.frame(maxWidth: .infinity).studyCard()
        } else {
            TimelineView(.animation(minimumInterval: 1 / 30)) { _ in
                let fraction = game.fraction()
                let travel = reduceMotion || textSize.isAccessibilitySize ? 0 : max(0, height - 420)
                VStack(spacing: 12) {
                    ProgressView(value: fraction).tint(fraction < 0.25 ? .red : .ocean)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()),
                                             count: textSize.isAccessibilitySize ? 1 : 2), spacing: 12) {
                        ForEach(game.choices) { entry in
                            Button { game.choose(entry) } label: {
                                Text(entry.meaning).font(.headline)
                                    .frame(maxWidth: .infinity, minHeight: 56)
                                    .padding(6).foregroundStyle(Color.ink)
                                    .background(Color.card, in: RoundedRectangle(cornerRadius: 15))
                                    .overlay(RoundedRectangle(cornerRadius: 15).stroke(Color.ocean.opacity(0.35)))
                            }.buttonStyle(.plain)
                        }
                    }
                    .padding(.top, travel * (1 - fraction))
                    .padding(.bottom, travel * fraction)
                    Divider()
                }
            }
        }
    }

    private func pause() {
        game.pause()
        player.stopPreview()
    }

    private func runPhase() async {
        guard phase == .active else { return }
        switch game.phase {
        case .playing:
            if let target = game.target { player.say(target.word) }
            try? await Task.sleep(for: .seconds(game.remaining()))
            if !Task.isCancelled { game.choose(nil) }
        case .feedback:
            try? await Task.sleep(for: .seconds(game.result == .correct ? 1.2 : 2.4))
            if !Task.isCancelled { game.next() }
        default:
            break
        }
    }
}

private extension View {
    func practiceButton() -> some View {
        buttonStyle(.borderedProminent).buttonBorderShape(.capsule)
            .controlSize(.large).tint(.ocean)
    }
}
