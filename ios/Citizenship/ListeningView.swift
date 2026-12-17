import SwiftUI

struct ListeningView: View {
    @Environment(StudyPlayer.self) private var player
    @Environment(StudyProgress.self) private var progress
    @State private var queueOpen = false
    @State private var chosenID: Int?
    let content: StudyContent

    var body: some View {
        @Bindable var player = player
        let groups = progress.questionGroups(content.questions)
        let filter = player.listenFilter
        let matches = groups[filter]
        NavigationStack {
            ScrollView {
                VStack(spacing: 17) {
                    Picker("Question audio", selection: $player.source) {
                        ForEach(QuestionAudio.allCases, id: \.self) { source in
                            Text(source.rawValue).tag(source)
                        }
                    }.pickerStyle(.segmented)
                    HStack {
                        Menu {
                            Picker("Listen to", selection: Binding(get: { player.listenFilter }, set: { next in
                                player.setGroup(next, questions: groups[next], shuffled: player.shuffle)
                            })) {
                                ForEach(StudyFilter.allCases, id: \.self) { option in
                                    Text("\(option.name) · \(groups[option].count)").tag(option)
                                }
                            }
                        } label: {
                            HStack {
                                Text(filter == .all ? "All questions" : "\(filter.name) · \(matches.count)")
                                Image(systemName: "chevron.down").font(.caption.bold())
                            }.font(.headline)
                        }
                        Spacer()
                        Button { queueOpen = true } label: {
                            Label("Queue", systemImage: "list.bullet")
                        }.disabled(player.list.items.isEmpty)
                    }
                    if let item = player.list.current {
                        nowPlaying(item)
                        controls(matches)
                        if !player.queueUsesVoice || (player.list.mode != .questions && (player.answering || !player.playing)) {
                            VStack(alignment: .leading, spacing: 9) {
                                Text("ANSWER").font(.caption.bold()).tracking(1.2).foregroundStyle(Color.ocean)
                                Text(item.a).font(.headline).foregroundStyle(Color.ink)
                                if player.list.mode == .bilingual { Text(item.aZh).foregroundStyle(.secondary) }
                            }.studyCard()
                        }
                    } else {
                        ContentUnavailableView("No questions in this list", systemImage: "headphones",
                                               description: Text("Choose a different group to start listening."))
                    }
                    if player.queueUsesVoice {
                        if player.source == .youtube {
                            Label(player.offline ? "Offline · Using iPhone voice" : "Using iPhone voice for this session",
                                  systemImage: "speaker.wave.2")
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                        voiceSettings
                    } else {
                        Label("Plays the original question and answer on screen. Choose iPhone voice for offline or locked-screen listening.",
                              systemImage: "play.rectangle")
                            .font(.footnote).foregroundStyle(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }.padding()
            }
            .studyCanvas()
            .navigationTitle("Listen")
            .toolbar {
                if player.playing || player.paused {
                    ToolbarItem(placement: .topBarTrailing) { Button("Stop") { player.stop() } }
                }
            }
            .onChange(of: player.playing || player.paused || player.recording != nil ? nil : matches.map(\.id), initial: true) { _, ids in
                if let ids, Set(ids) != Set(player.list.items.map(\.id)) {
                    player.setGroup(filter, questions: matches, shuffled: player.shuffle)
                }
            }
            .sheet(isPresented: $queueOpen, onDismiss: {
                guard let chosenID else { return }
                self.chosenID = nil
                player.select(player.list.items, startID: chosenID)
                player.toggleQueue()
            }) { queue }
        }
    }

    private var voiceSettings: some View {
        @Bindable var player = player
        return VStack(alignment: .leading, spacing: 12) {
            Picker("Read aloud", selection: $player.list.mode) {
                ForEach(ReadingMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }.pickerStyle(.menu).frame(maxWidth: .infinity, alignment: .leading)
            Divider()
            HStack {
                Text("Speed")
                Picker("Speed", selection: $player.speed) {
                    ForEach([Float(0.75), 0.9, 1, 1.2], id: \.self) { rate in
                        Text("\(rate.formatted())×").tag(rate)
                    }
                }.pickerStyle(.segmented).labelsHidden()
            }
            Divider()
            Stepper("Think time · \(Int(player.list.thinkingTime)) sec",
                    value: $player.list.thinkingTime, in: 0...10, step: 1)
            Text(player.playing || player.paused
                 ? "Voice settings apply to the next question."
                 : "Uses iPhone voices. You can lock the screen while listening.")
                .font(.footnote).foregroundStyle(.secondary)
        }.studyCard()
    }

    private func nowPlaying(_ item: StudyQuestion) -> some View {
        VStack(alignment: .leading, spacing: 17) {
            HStack {
                Image(systemName: player.playing ? "waveform" : "headphones")
                Text("QUESTION \(item.id + 1)").font(.caption.bold()).tracking(1.3)
                Spacer()
                Text("\(player.list.index + 1) of \(player.list.items.count)").font(.subheadline.monospacedDigit())
            }.foregroundStyle(Color(red: 0.62, green: 0.95, blue: 0.88))
            Text(item.q).font(.title2.bold())
            if player.list.mode == .bilingual { Text(item.qZh).foregroundStyle(.white.opacity(0.86)) }
            ProgressView(value: Double(player.list.index + 1), total: Double(player.list.items.count))
                .tint(.sun).background(.white.opacity(0.15), in: Capsule())
        }
        .padding(22).foregroundStyle(.white)
        .background(Color.deepSea, in: RoundedRectangle(cornerRadius: 24))
    }

    private func controls(_ matches: [StudyQuestion]) -> some View {
        HStack(spacing: 0) {
            Button {
                player.setGroup(player.listenFilter, questions: matches, shuffled: !player.shuffle)
            } label: {
                Image(systemName: "shuffle").frame(width: 44, height: 44)
                    .foregroundStyle(player.shuffle ? Color.ocean : Color.secondary)
            }.accessibilityLabel("Shuffle").accessibilityAddTraits(player.shuffle ? .isSelected : [])
            Spacer()
            Button { player.skip(-1) } label: {
                Image(systemName: "backward.end.fill").font(.title2).frame(width: 44, height: 44)
            }.accessibilityLabel("Previous question")
            Spacer()
            Button { player.toggleQueue() } label: {
                Image(systemName: player.playing ? "pause.fill" : "play.fill")
                    .font(.title2).frame(width: 68, height: 68)
                    .foregroundStyle(Color.card).background(Color.ocean, in: Circle())
            }.accessibilityLabel(player.playing ? "Pause" : "Play")
            Spacer()
            Button { player.skip(1) } label: {
                Image(systemName: "forward.end.fill").font(.title2).frame(width: 44, height: 44)
            }
            .accessibilityLabel("Next question")
            .disabled(!player.list.repeatAll && player.list.index == player.list.items.count - 1)
            Spacer()
            Button { player.list.repeatAll.toggle() } label: {
                Image(systemName: "repeat").frame(width: 44, height: 44)
                    .foregroundStyle(player.list.repeatAll ? Color.ocean : Color.secondary)
            }.accessibilityLabel("Repeat queue").accessibilityAddTraits(player.list.repeatAll ? .isSelected : [])
        }
    }

    private var queue: some View {
        NavigationStack {
            List(player.list.items) { item in
                Button {
                    chosenID = item.id
                    queueOpen = false
                } label: {
                    HStack {
                        Text("Q\(item.id + 1)").font(.subheadline.bold()).frame(width: 50, alignment: .leading)
                        Text(item.q).foregroundStyle(Color.ink)
                        if item.id == player.list.current?.id { Image(systemName: "speaker.wave.2") }
                    }
                }
            }
            .navigationTitle("Listening queue")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { queueOpen = false } }
            }
        }
    }
}
