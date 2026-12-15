import SwiftUI

struct ListeningView: View {
    @Environment(StudyPlayer.self) private var player
    @Environment(StudyProgress.self) private var progress
    @State private var filter: StudyStatus?
    @State private var shuffle = false
    @State private var queueOpen = false
    let content: StudyContent

    private var matches: [StudyQuestion] {
        content.questions.filter { filter == nil || progress.status(for: $0) == filter }
    }

    var body: some View {
        @Bindable var player = player
        NavigationStack {
            ScrollView {
                VStack(spacing: 17) {
                    HStack {
                        Menu {
                            Picker("Listen to", selection: $filter) {
                                Text("All questions").tag(StudyStatus?.none)
                                ForEach(StudyStatus.allCases, id: \.self) { status in
                                    Text(status.name).tag(Optional(status))
                                }
                            }
                        } label: {
                            HStack {
                                Text(filter?.name ?? "All questions")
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
                        controls
                        if player.list.mode != .questions && (player.answering || !player.playing) {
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
                    VStack(alignment: .leading, spacing: 12) {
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
                }.padding()
            }
            .studyCanvas()
            .navigationTitle("Listen")
            .toolbar {
                if player.playing || player.paused {
                    ToolbarItem(placement: .topBarTrailing) { Button("Stop") { player.stop() } }
                }
            }
            .onChange(of: filter) { reload() }
            .onChange(of: shuffle) { reload() }
            .onChange(of: matches.map(\.id), initial: true) {
                if !player.playing && !player.paused && Set(matches.map(\.id)) != Set(player.list.items.map(\.id)) {
                    reload()
                }
            }
            .sheet(isPresented: $queueOpen) { queue }
        }
    }

    private func reload() {
        player.select(shuffle ? matches.shuffled() : matches)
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

    private var controls: some View {
        HStack(spacing: 0) {
            Button { shuffle.toggle() } label: {
                Image(systemName: "shuffle").frame(width: 44, height: 44)
                    .foregroundStyle(shuffle ? Color.ocean : Color.secondary)
            }.accessibilityLabel("Shuffle").accessibilityAddTraits(shuffle ? .isSelected : [])
            Spacer()
            Button { player.skip(-1) } label: {
                Image(systemName: "backward.end.fill").font(.title2).frame(width: 44, height: 44)
            }.accessibilityLabel("Previous question")
            Spacer()
            Button { player.toggle() } label: {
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
                    player.select(player.list.items, startID: item.id)
                    queueOpen = false
                    player.play()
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
