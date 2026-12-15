import SwiftUI

struct SyncView: View {
    @Environment(StudyProgress.self) private var progress
    @Environment(\.dismiss) private var dismiss
    let content: StudyContent

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Toggle("Sync with Personal", isOn: Binding(
                        get: { progress.syncEnabled }, set: { progress.setSyncEnabled($0) }
                    )).disabled(progress.isSyncing)
                    if progress.syncEnabled {
                        if let last = progress.lastSync {
                            LabeledContent("Last question sync", value: last.formatted(date: .abbreviated, time: .shortened))
                        }
                        if let last = progress.lastWordSync {
                            LabeledContent("Last word sync", value: last.formatted(date: .abbreviated, time: .shortened))
                        }
                        Button {
                            Task { await progress.sync() }
                        } label: {
                            if progress.isSyncing { HStack { ProgressView(); Text("Syncing…") } }
                            else { Label("Sync now", systemImage: "arrow.triangle.2.circlepath") }
                        }.disabled(progress.isSyncing)
                    }
                    if progress.pendingCount > 0 {
                        LabeledContent("Local question changes", value: "\(progress.pendingCount)")
                    }
                    if progress.pendingWordCount > 0 {
                        LabeledContent("Local word changes", value: "\(progress.pendingWordCount)")
                    }
                    if let message = progress.errorMessage { Text(message).foregroundStyle(.red) }
                } header: {
                    Text("Questions and words")
                } footer: {
                    Text("Turning this on shares your question and word progress with the website, including changes already made here. Everyone using the site shares one record. Sync runs after edits and while the app is open. Turning it off keeps the copy on this iPhone.")
                }

                if progress.syncEnabled && !progress.conflicts.isEmpty {
                    Section("Questions changed on both devices") {
                        ForEach(progress.conflicts, id: \.self) { id in
                            VStack(alignment: .leading, spacing: 10) {
                                Text("Q\(id + 1) · \(content.questions[id].q)").font(.headline)
                                Button("Keep iPhone · \(progress.override(for: id)?.name ?? "Auto")") {
                                    progress.resolve(id, keepLocal: true)
                                }
                                Button("Keep website · \(progress.remoteStatus(id)?.name ?? "Auto")") {
                                    progress.resolve(id, keepLocal: false)
                                }
                            }.buttonStyle(.bordered).disabled(progress.isSyncing)
                        }
                    }
                }

                if progress.syncEnabled && !progress.wordConflicts.isEmpty {
                    Section("Words changed on both devices") {
                        ForEach(progress.wordConflicts, id: \.self) { id in
                            VStack(alignment: .leading, spacing: 10) {
                                let word = content.words.first { $0.id == id }
                                Text(word.map { progress.label(for: $0) } ?? id).font(.headline)
                                Button("Keep iPhone · \(progress.wordOverride(for: id)?.name ?? "Auto")") {
                                    progress.resolveWord(id, keepLocal: true)
                                }
                                Button("Keep website · \(progress.remoteWordStatus(id)?.name ?? "Auto")") {
                                    progress.resolveWord(id, keepLocal: false)
                                }
                            }.buttonStyle(.bordered).disabled(progress.isSyncing)
                        }
                    }
                }

                Section("On this iPhone") {
                    Text("Game scores and your reading position stay on this iPhone.")
                    Text("With sync on, shared vocabulary corrections download from Personal.")
                }
                Section {
                    Link("Open Citizenship Prep on the web", destination: StudyLinks.site)
                    Link("Check the test version and updates", destination: StudyLinks.updates)
                } header: {
                    Text("100 questions · 2008 version")
                } footer: {
                    Text("This is a personal study tool. Check USCIS for the version that applies to you and for answers that change over time.")
                }
            }
            .navigationTitle("Study settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
        }
    }
}
