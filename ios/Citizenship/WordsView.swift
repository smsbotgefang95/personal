import SwiftUI

struct WordsView: View {
    @Environment(StudyProgress.self) private var progress
    @AppStorage("wordOrder") private var alphabetical = false
    @State private var search = ""
    @State private var settings = false
    @State private var filter = StudyFilter.all
    let content: StudyContent

    private var results: [StudyWord] {
        let term = search.trimmingCharacters(in: .whitespacesAndNewlines)
        let found = content.words.filter { word in
            term.isEmpty || [progress.label(for: word), progress.meaning(for: word), word.label]
                .contains { $0.localizedStandardContains(term) }
        }
        guard alphabetical else { return found }
        return found.sorted { progress.label(for: $0).localizedStandardCompare(progress.label(for: $1)) == .orderedAscending }
    }

    var body: some View {
        let groups = progress.wordGroups(results)
        let selected = groups[filter]
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    StatusFilters(selection: $filter, groups: groups)
                    if !progress.wordConflicts.isEmpty {
                        Button { settings = true } label: {
                            Label("Review word changes on both devices", systemImage: "exclamationmark.triangle")
                                .font(.subheadline)
                        }
                    }
                    HStack {
                        Text("\(selected.count) words").font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
                        Spacer()
                        Menu {
                            Picker("Sort words", selection: $alphabetical) {
                                Text("Most frequent").tag(false)
                                Text("A to Z").tag(true)
                            }
                        } label: {
                            Label(alphabetical ? "A to Z" : "Most frequent", systemImage: "arrow.up.arrow.down")
                                .font(.subheadline.weight(.semibold))
                        }
                    }.padding(.horizontal)
                    LazyVStack(spacing: 9) {
                        ForEach(selected) { word in
                            let english = progress.label(for: word)
                            let status = progress.wordOverride(for: word.id)
                            HStack {
                                SpeakButton(text: english)
                                NavigationLink {
                                    WordDetail(word: word, content: content)
                                } label: {
                                    HStack {
                                        VStack(alignment: .leading, spacing: 4) {
                                            Text(english).font(.headline).foregroundStyle(Color.ink)
                                            Text(progress.meaning(for: word)).font(.subheadline).foregroundStyle(.secondary)
                                        }
                                        Spacer()
                                        Text("×\(word.count)").font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
                                            .accessibilityLabel("\(word.count) mentions")
                                        Image(systemName: status?.icon ?? "wand.and.stars")
                                            .foregroundStyle(status?.tint ?? Color.secondary)
                                            .accessibilityLabel(status?.name ?? "Auto")
                                        Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(.tertiary)
                                    }
                                    .contentShape(Rectangle()).multilineTextAlignment(.leading)
                                }.buttonStyle(.plain)
                            }
                            .padding(12).background(Color.card, in: RoundedRectangle(cornerRadius: 16))
                        }
                    }.padding(.horizontal)
                    if selected.isEmpty {
                        ContentUnavailableView {
                            Label("No matching words", systemImage: "text.magnifyingglass")
                        } actions: {
                            Button("Show all words") { search = ""; filter = .all }
                        }
                    }
                }.padding(.vertical, 10)
            }
            .studyCanvas()
            .navigationTitle("Vocabulary")
            .refreshable { await progress.sync() }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { settings = true } label: {
                        Image(systemName: !progress.wordConflicts.isEmpty || progress.errorMessage != nil
                              ? "exclamationmark.icloud.fill" : progress.syncEnabled ? "icloud.fill" : "icloud")
                    }.accessibilityLabel("Sync and study settings")
                }
            }
            .sheet(isPresented: $settings) { SyncView(content: content) }
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always),
                        prompt: "English or Chinese")
        }
    }
}

private struct WordDetail: View {
    @Environment(StudyProgress.self) private var progress
    @Environment(StudyPlayer.self) private var player
    let word: StudyWord
    let content: StudyContent

    var body: some View {
        let english = progress.label(for: word)
        let meaning = progress.meaning(for: word)
        let questions = content.questions.filter { word.questionIDs.contains($0.id) }
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text(english).font(.largeTitle.bold()).foregroundStyle(Color.ink)
                        Spacer()
                        SpeakButton(text: english)
                    }
                    HStack {
                        Text(meaning).font(.title3)
                        Spacer()
                        SpeakButton(text: meaning, language: "zh-CN")
                    }
                    Divider()
                    HStack {
                        Text(word.label)
                        Spacer()
                        Text("Mentions · \(word.count)")
                    }.font(.subheadline).foregroundStyle(.secondary)
                }.studyCard()
                StatusChoices(current: progress.wordOverride(for: word.id)) { progress.setWord(word.id, $0) }
                if progress.wordOverride(for: word.id) != nil {
                    Button("Return to Auto") { progress.clearWord(word.id) }.font(.footnote)
                } else {
                    Text("Auto").font(.footnote.bold()).foregroundStyle(Color.ocean)
                }
                Text(progress.syncEnabled
                     ? "Word marks are shared with Personal and guide suggestions for Auto questions."
                     : "Word marks stay on this iPhone and guide suggestions for Auto questions.")
                    .font(.footnote).foregroundStyle(.secondary)
                Text("In \(questions.count) \(questions.count == 1 ? "question" : "questions")")
                    .font(.title3.bold()).foregroundStyle(Color.ink)
                ForEach(questions) { question in
                    NavigationLink {
                        QuestionReader(questions: questions, startID: question.id)
                    } label: {
                        QuestionSummary(question: question, chinese: true).studyCard()
                    }.buttonStyle(.plain)
                }
            }.padding()
        }
        .studyCanvas()
        .navigationTitle("Word study").navigationBarTitleDisplayMode(.inline)
        .onDisappear { player.stopPreview() }
    }
}
