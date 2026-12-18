import SwiftUI

struct QuestionsView: View {
    @Environment(StudyProgress.self) private var progress
    @Environment(StudyPlayer.self) private var player
    @AppStorage("showChinese") private var showChinese = true
    @State private var filter = StudyFilter.all
    @State private var topic = ""
    @State private var search = ""
    @State private var searching = false
    @State private var settings = false
    @State private var selection: StudySelection?
    let content: StudyContent
    let showListen: () -> Void

    private struct StudySelection: Hashable {
        let questions: [StudyQuestion]
        let startID: Int
    }

    private var topics: [String] {
        Array(Set(content.questions.map(\.c))).sorted()
    }

    private var matches: [StudyQuestion] {
        let text = search.trimmingCharacters(in: .whitespacesAndNewlines)
        return content.questions.filter { question in
            (topic.isEmpty || question.c == topic) &&
            (text.isEmpty || question.id + 1 == Int(text) ||
             [question.q, question.qZh, question.a, question.aZh].contains { $0.localizedStandardContains(text) })
        }
    }

    private var needsAttention: Bool {
        !progress.conflicts.isEmpty || !progress.wordConflicts.isEmpty || progress.errorMessage != nil
    }

    // The overview always counts the whole deck, even during a topic search.
    private var learnedQuestions: [StudyQuestion] {
        progress.questionGroups(content.questions)[.marked(.learned)]
    }

    private func playLearned(startingAt id: Int?) {
        player.playLearned(learnedQuestions, startingAt: id)
        showListen()
    }

    var body: some View {
        let groups = progress.questionGroups(matches)
        let selected = groups[filter]
        NavigationStack {
            ScrollView {
                VStack(spacing: 17) {
                    if searching {
                        SearchField(text: $search, placeholder: "Question, answer or number")
                    } else {
                        overview
                    }
                    if needsAttention {
                        Button { settings = true } label: {
                            Label(progress.errorMessage ?? "Review study changes on both devices",
                                  systemImage: "exclamationmark.triangle.fill")
                                .font(.subheadline).multilineTextAlignment(.leading)
                        }.padding(.horizontal)
                    }
                    HStack {
                        Text("Questions").font(.title3.bold()).foregroundStyle(Color.ink)
                        Spacer()
                        Menu {
                            Picker("Topic", selection: $topic) {
                                Text("All topics").tag("")
                                ForEach(topics, id: \.self) { Text($0).tag($0) }
                            }
                        } label: {
                            HStack(spacing: 5) {
                                Text(topic.isEmpty ? "All topics" : topic).lineLimit(1)
                                Image(systemName: "chevron.down").font(.caption.bold())
                            }.font(.subheadline.weight(.medium))
                        }
                    }.padding(.horizontal)
                    StatusFilters(selection: $filter, groups: groups)
                        .padding(.top, -6)
                    LazyVStack(spacing: 10) {
                        ForEach(selected) { question in
                            HStack(spacing: 8) {
                                Button {
                                    selection = StudySelection(questions: selected, startID: question.id)
                                } label: {
                                    QuestionSummary(question: question, chinese: showChinese)
                                }.buttonStyle(.plain)
                                .accessibilityIdentifier("studyQuestion\(question.id + 1)")
                                Button {
                                    selection = StudySelection(questions: selected, startID: question.id)
                                } label: {
                                    Image(systemName: "play.circle.fill")
                                        .font(.title).foregroundStyle(Color.ocean)
                                        .frame(width: 44, height: 44)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("Repeat question \(question.id + 1) and answer")
                                .accessibilityIdentifier("repeatQuestion\(question.id + 1)")
                                .contextMenu {
                                    if progress.override(for: question.id) == .learned {
                                        Button("Play learned queue") { playLearned(startingAt: question.id) }
                                    }
                                    Button("Read question once") { player.say(question.q) }
                                }
                            }.studyCard()
                        }
                        if selected.isEmpty {
                            ContentUnavailableView {
                                Label("No questions found", systemImage: "book.closed")
                            } actions: {
                                Button("Show all questions") { search = ""; topic = ""; filter = .all }
                            }
                        }
                        Link("Check the test version and updates on USCIS", destination: StudyLinks.updates)
                            .font(.footnote).padding()
                    }.padding(.horizontal)
                }.padding(.vertical, 10)
            }
            .studyCanvas()
            .refreshable { await progress.sync() }
            .navigationTitle("Citizenship Prep")
            .navigationDestination(item: $selection) { selection in
                QuestionReader(questions: selection.questions, startID: selection.startID, playLearned: playLearned)
            }
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button {
                        searching.toggle()
                        if !searching { search = "" }
                    } label: { Image(systemName: searching ? "xmark" : "magnifyingglass") }
                        .accessibilityLabel(searching ? "Close search" : "Search questions")
                    Button { settings = true } label: {
                        Image(systemName: needsAttention ? "exclamationmark.icloud.fill" :
                                progress.syncEnabled ? "checkmark.icloud" : "icloud")
                    }.accessibilityLabel("Sync and study settings")
                }
            }
            .sheet(isPresented: $settings) { SyncView(content: content) }
        }
    }

    private var overview: some View {
        let total = content.questions.count
        let learned = learnedQuestions.count
        return VStack(alignment: .leading, spacing: 15) {
            HStack {
                VStack(alignment: .leading, spacing: 9) {
                    Text("U.S. CIVICS  ·  2008").font(.caption.bold()).tracking(1.3)
                        .foregroundStyle(Color(red: 0.56, green: 0.92, blue: 0.85))
                    HStack(alignment: .firstTextBaseline, spacing: 7) {
                        Text("\(learned)").font(.system(.largeTitle, design: .rounded, weight: .bold))
                        Text("of \(total) learned").font(.subheadline.weight(.medium))
                    }
                    ProgressView(value: Double(learned), total: Double(total)).tint(.sun)
                        .background(.white.opacity(0.18), in: Capsule())
                }
                Spacer(minLength: 10)
                Image("Book").resizable().scaledToFit()
                    .frame(width: 92, height: 92).accessibilityHidden(true)
            }
            if learned > 0 {
                Button { playLearned(startingAt: nil) } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "play.circle.fill").font(.title2)
                        Text(learned == 1 ? "Play 1 learned question" : "Play all \(learned) learned")
                            .font(.headline).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Text(player.offline ? "iPhone voice · Offline" : "YouTube")
                            .font(.subheadline.weight(.semibold))
                    }
                    .foregroundStyle(Color(red: 0.04, green: 0.20, blue: 0.26))
                    .padding(.horizontal, 14).padding(.vertical, 12)
                    .background(Color.sun, in: RoundedRectangle(cornerRadius: 14))
                }.accessibilityIdentifier("playLearned")
            }
        }
        .foregroundStyle(.white).padding(20)
        .background(Color.deepSea, in: RoundedRectangle(cornerRadius: 24))
        .padding(.horizontal)
    }
}

struct SearchField: View {
    @Binding var text: String
    let placeholder: String
    @FocusState private var focused: Bool

    var body: some View {
        HStack {
            Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
            TextField(placeholder, text: $text).focused($focused).autocorrectionDisabled()
                .textInputAutocapitalization(.never).submitLabel(.search)
            if !text.isEmpty {
                Button { text = "" } label: { Image(systemName: "xmark.circle.fill") }
                    .accessibilityLabel("Clear search")
            }
        }
        .padding(13).background(Color.card, in: RoundedRectangle(cornerRadius: 14))
        .padding(.horizontal).onAppear { focused = true }
    }
}

struct QuestionSummary: View {
    @Environment(StudyProgress.self) private var progress
    let question: StudyQuestion
    let chinese: Bool

    var body: some View {
        let status = progress.override(for: question.id)
        VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 7) {
                Text("Q\(question.id + 1)").foregroundStyle(Color.ocean)
                Image(systemName: status?.icon ?? "wand.and.stars").foregroundStyle(status?.tint ?? Color.secondary)
                Text(status?.name ?? "Auto").foregroundStyle(.secondary)
            }.font(.caption.weight(.semibold))
            Text(question.q).font(.headline).foregroundStyle(Color.ink)
            if chinese { Text(question.qZh).font(.subheadline).foregroundStyle(.secondary) }
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
    }
}

struct QuestionReader: View {
    @Environment(StudyProgress.self) private var progress
    @Environment(StudyPlayer.self) private var player
    @AppStorage("showChinese") private var showChinese = true
    @State private var revealed = false
    @Environment(\.scenePhase) private var phase
    @State private var playback = RecordingPlayback()
    @State private var videoID: Int?
    @State private var position: Int
    private let deck: [StudyQuestion]
    private let playLearned: ((Int?) -> Void)?

    init(questions: [StudyQuestion], startID: Int, playLearned: ((Int?) -> Void)? = nil) {
        // Freeze the filtered deck so marking a card doesn't change the next one.
        deck = questions
        self.playLearned = playLearned
        _position = State(initialValue: questions.firstIndex { $0.id == startID } ?? 0)
    }

    var body: some View {
        let item = deck[position]
        ScrollView {
            VStack(alignment: .leading, spacing: 17) {
                Text(showChinese ? "\(item.c) · \(item.cZh)" : item.c)
                    .font(.subheadline.weight(.medium)).foregroundStyle(Color.ocean)
                VStack(alignment: .leading, spacing: 15) {
                    passage(title: "QUESTION \(item.id + 1)", text: item.q, translated: item.qZh, question: item)
                    Divider()
                    if revealed {
                        passage(title: "ANSWER", text: item.a, translated: item.aZh)
                        if item.a.contains("uscis.gov") {
                            Link("Check current answers", destination: StudyLinks.updates)
                        } else if item.a.contains("senate.gov") {
                            Link("Find your senators", destination: URL(string: "https://www.senate.gov/senators/")!)
                        } else if item.a.contains("house.gov") {
                            Link("Find your representative", destination: URL(string: "https://www.house.gov/representatives/find-your-representative")!)
                        }
                    }
                    Button { revealed.toggle() } label: {
                        Label(revealed ? "Hide answer" : "Show answer", systemImage: revealed ? "eye.slash" : "eye")
                            .font(.headline).frame(maxWidth: .infinity, minHeight: 32)
                    }.buttonStyle(.borderedProminent)
                }.studyCard()
                Text("My progress").font(.headline).foregroundStyle(Color.ink)
                StatusChoices(current: progress.override(for: item.id)) { progress.setQuestion(item.id, $0) }
                if progress.override(for: item.id) == nil {
                    Text("Auto · Vocabulary suggests \(progress.status(for: item).name). Choose a status to count this question there.")
                        .font(.footnote).foregroundStyle(.secondary)
                } else {
                    Button("Return to Auto") { progress.setQuestion(item.id, nil) }.font(.footnote)
                }
                if let url = item.clipURL {
                    Link(destination: url) {
                        Label("Watch this question on YouTube", systemImage: "play.rectangle")
                    }.font(.subheadline)
                }
            }.padding()
        }
        .id(position)
        .safeAreaInset(edge: .top, spacing: 0) {
            if videoID == item.id, let start = item.clipStart, let end = item.clipEnd {
                EmbeddedRecording(start: start, end: end, token: playback.token) { event, token in
                    guard videoID == item.id, token == playback.token else { return }
                    playback.receiveCard(event, token: token)
                    if event == .blocked || event == .error { useVoice(item) }
                }
                .frame(maxWidth: 400).frame(height: 200).background(Color.black)
            }
        }
        .onChange(of: phase) {
            if phase != .active && videoID != nil { stopCard() }
        }
        .onChange(of: player.offline) {
            if player.offline && videoID == item.id { useVoice(item) }
        }
        .onChange(of: player.preview) {
            if player.preview != nil { videoID = nil }
        }
        .studyCanvas()
        .navigationTitle("Question \(item.id + 1)")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showChinese.toggle() } label: {
                    Text("中文").fontWeight(showChinese ? .bold : .regular)
                        .foregroundStyle(showChinese ? Color.ocean : Color.secondary)
                }.accessibilityLabel(showChinese ? "Hide Chinese" : "Show Chinese")
            }
        }
        .safeAreaInset(edge: .bottom) {
            HStack {
                Button { position -= 1 } label: { Label("Back", systemImage: "chevron.left") }
                    .disabled(position == 0)
                Spacer()
                Text("\(position + 1) of \(deck.count)").font(.subheadline.monospacedDigit())
                Spacer()
                Button { position += 1 } label: {
                    HStack { Text("Next"); Image(systemName: "chevron.right") }
                }.disabled(position == deck.count - 1)
            }
            .padding(.horizontal).frame(minHeight: 56).background(.regularMaterial)
        }
        .onChange(of: position, initial: true) {
            revealed = false
            startCard(item)
        }
        .onDisappear { stopCard() }
    }

    private func stopCard() {
        videoID = nil
        playback.interrupt()
        player.stopPreview()
    }

    private func useVoice(_ item: StudyQuestion) {
        videoID = nil
        player.repeatCard(item)
    }

    private func startCard(_ item: StudyQuestion) {
        player.stop()
        #if DEBUG
        if CommandLine.arguments.contains("-offlineUITest") { useVoice(item); return }
        #endif
        if player.source.available(for: item, offline: player.offline) == .youtube {
            playback.restart()
            videoID = item.id
        } else {
            useVoice(item)
        }
    }

    private func passage(title: String, text: String, translated: String, question: StudyQuestion? = nil) -> some View {
        VStack(alignment: .leading, spacing: 9) {
            HStack {
                Text(title).font(.caption.bold()).tracking(1.2).foregroundStyle(Color.ocean)
                Spacer()
                if let question {
                    let active = player.loopingID == question.id ||
                        (videoID == question.id && playback.state != .paused)
                    Button {
                        if active { stopCard() } else { startCard(question) }
                    } label: {
                        Label(active ? "Pause" : "Repeat", systemImage: active ? "pause.fill" : "repeat.1")
                            .font(.subheadline.bold()).frame(minHeight: 44)
                    }
                    .accessibilityValue(player.loopingID == question.id ? "Pass \(player.cardPass)" : "")
                    .contextMenu {
                        Button("Repeat with iPhone voice") { useVoice(question) }
                        if progress.override(for: question.id) == .learned, let playLearned {
                            Button("Play learned queue") { stopCard(); playLearned(question.id) }
                        }
                    }
                } else {
                    Text("iPhone voice").font(.caption).foregroundStyle(.secondary)
                    SpeakButton(text: text)
                }
            }
            Text(text).font(.title3.weight(.semibold)).foregroundStyle(Color.ink).textSelection(.enabled)
            if showChinese { Text(translated).foregroundStyle(.secondary) }
        }
    }
}
