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
                    if let message = progress.errorMessage { Text(message).foregroundStyle(.red) }
                } header: {
                    Text("Question progress")
                } footer: {
                    Text("Turning this on shares your question marks with the website, including changes already made here. Everyone using the site shares one record. Sync runs after edits and while the app is open. Turning it off keeps the copy on this iPhone.")
                }

                if progress.syncEnabled && !progress.conflicts.isEmpty {
                    Section("Changed on both devices") {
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

                Section("On this iPhone") {
                    Text("Word progress, game scores and your reading position stay on this device. Automatic question marks depend on word progress and may differ between devices.")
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
