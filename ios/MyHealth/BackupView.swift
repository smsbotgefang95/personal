import SwiftUI
import LocalAuthentication
import UniformTypeIdentifiers

private struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.data] }
    var bytes: Data
    init(_ bytes: Data) { self.bytes = bytes }
    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw BackupIssue.invalid }
        bytes = data
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: bytes)
    }
}

struct BackupView: View {
    @Environment(AutomaticBackups.self) private var backups
    @Environment(HealthModel.self) private var model
    @Environment(\.scenePhase) private var phase
    @State private var inspecting: Data?
    @State private var preview: HealthBackup?
    @State private var summary = ""
    @State private var comparison = ""
    @State private var checksum = ""
    @State private var code = ""
    @State private var revealed = ""
    @State private var document: BackupDocument?
    @State private var exporting = false
    @State private var importing = false
    @State private var confirm = false
    @State private var message = ""
    @State private var failure = ""
    @State private var recipient: Data?
    @State private var transferred = false

    private var vault: BackupVault { BackupVault(root: model.backupDirectory) }
    private var blocked: Bool {
        model.locked || model.demo || model.loadFailed || model.daily.busy
    }

    var body: some View {
        Form {
            if !failure.isEmpty {
                Label(failure, systemImage: "exclamationmark.triangle").foregroundStyle(.red)
                    .accessibilityIdentifier("backup-error")
            }
            if !message.isEmpty {
                Label(message, systemImage: "checkmark.shield").foregroundStyle(.green)
                    .accessibilityIdentifier("backup-status")
            }
            if preview == nil && inspecting == nil {
                automaticControls
            }
            if let recipient {
                Section("Connected Mac") {
                    Text(String(recipient.backupDigest.prefix(16))).font(.body.monospaced())
                        .accessibilityIdentifier("backup-pair-id")
                    Text("Only pair if the code matches the request on your Mac. This grants access to backups made with this key.").font(.footnote)
                    Button("Prepare encrypted key for this Mac") {
                        attempt {
                            guard recipient == (try HealthBackup.read(vault.request, limit: 65)) else { throw BackupIssue.changed }
                            let key = try RecoveryKey.device()
                            _ = try HealthBackup.open(HealthBackup.read(vault.latest), key: key)
                            let wrapped = try RecoveryKey.wrap(key, for: recipient)
                            try wrapped.write(to: vault.response, options: [.atomic, .completeFileProtection])
                            try FileManager.default.removeItem(at: vault.request)
                            self.recipient = nil
                            transferred = true
                        }
                    }.accessibilityIdentifier("backup-pair")
                }
            }
            if transferred { Text("Encrypted key ready").accessibilityIdentifier("backup-paired") }
            if let inspecting {
                Section {
                    SecureField("Recovery key", text: $code)
                        .autocorrectionDisabled().textInputAutocapitalization(.never)
                    Button("Verify and preview") {
                        attempt {
                            let key = try code.isEmpty ? RecoveryKey.device() : RecoveryKey.decode(code)
                            try inspect(inspecting, key: key)
                            self.inspecting = nil
                            code = ""
                        }
                    }
                    Button("Cancel", role: .cancel) { clear() }
                } header: { Text("Check backup") } footer: {
                    Text("Leave blank to use this iPhone’s key. Verification runs two test restores in temporary storage.")
                }
            }
            if let preview {
                Section {
                    Text(summary).accessibilityIdentifier("backup-verified")
                    LabeledContent("Created", value: preview.created.formatted())
                    Text("Two test restores passed. Every file matched.").font(.footnote)
                    Text(checksum).font(.caption2.monospaced()).foregroundStyle(.secondary)
                        .accessibilityIdentifier("backup-checksum")
                    if !comparison.isEmpty {
                        Text(comparison).font(.footnote).accessibilityIdentifier("backup-comparison")
                    }
                    if document != nil {
                        Button("Export this version") { exporting = true }
                    }
                    Button("Restore this backup") { confirm = true }.accessibilityIdentifier("backup-restore")
                    Button("Close preview") { clear() }
                } header: { Text("Verified backup") } footer: {
                    Text("Restore works on an empty installation. Identical records are skipped. Different records are protected from replacement. Daily works on this iPhone.")
                }
            }
            Section {
                Button {
                    clear()
                    attempt {
                        let key = try RecoveryKey.device(create: true)
                        let bytes = try vault.make(key: key)
                        try inspect(bytes, key: key, tested: true)
                        message = "Saved and verified on this iPhone."
                    }
                } label: { Label("Create encrypted backup", systemImage: "lock.shield") }
                    .accessibilityIdentifier("backup-create")
                Button("Verify latest manual backup") {
                    clear()
                    attempt { try inspect(HealthBackup.read(vault.latest), key: RecoveryKey.device()) }
                }.accessibilityIdentifier("backup-check")
                Button("Export latest manual backup") {
                    attempt {
                        let bytes = try HealthBackup.read(vault.latest)
                        _ = try HealthBackup.open(bytes, key: RecoveryKey.device())
                        document = BackupDocument(bytes)
                        exporting = true
                    }
                }
            } header: { Text("Manual backup") } footer: {
                Text("Includes your profile, manual entries, labs, originals, Daily history and pending edits. Each new backup replaces the last on this iPhone. Export to a trusted drive outside iCloud. Keep the key separately.")
            }
            Section {
                Button("Choose backup file") { clear(); importing = true }
                if revealed.isEmpty {
                    Button("Show this iPhone’s recovery key") { Task { await reveal() } }
                } else {
                    Text(revealed).font(.body.monospaced()).privacySensitive()
                    Button("Hide key") { revealed = "" }
                }
            } header: { Text("Recovery") } footer: {
                Text("Without the key, a lost phone’s backup cannot be opened. New phones make their own key for future backups. Apple Health readings are excluded. Reauthorize Apple Health separately after recovery.")
            }
        }
        .navigationTitle("Backup & recovery").navigationBarTitleDisplayMode(.inline)
        .onAppear { recipient = try? HealthBackup.read(vault.request, limit: 65) }
        .onDisappear { revealed = ""; code = "" }
        .onChange(of: phase) { _, next in
            if next != .active { revealed = ""; code = "" }
            if next == .background { clear() }
        }
        .fileExporter(isPresented: $exporting, document: document, contentType: .data,
                      defaultFilename: "My-Health-\(DailyDate.day()).mhbackup") { result in
            document = nil
            attempt { _ = try result.get(); message = "Encrypted file exported." }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { result in
            attempt {
                let url = try result.get()
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                inspecting = try HealthBackup.read(url)
            }
        }
        .confirmationDialog("Restore the verified files?", isPresented: $confirm, titleVisibility: .visible) {
            Button("Restore now") {
                attempt {
                    guard let preview else { throw BackupIssue.invalid }
                    if try preview.restore(into: model.backupDirectory) {
                        model.daily.suspend()
                        model.load()
                        backups.schedule(model)
                        clear()
                        message = "Restored. Daily is ready on this iPhone."
                        if !model.locked { Task { await model.daily.open(demo: false) } }
                    } else { message = "Already restored. No records changed." }
                }
            }
        }
    }

    @ViewBuilder private var automaticControls: some View {
        Section {
            Toggle("Back up after changes", isOn: Binding(get: { backups.enabled }, set: {
                backups.enabled = $0
                backups.schedule(model)
            })).accessibilityIdentifier("automatic-toggle")
            if backups.enabled {
                Text(backups.status).font(.subheadline).foregroundStyle(.secondary)
                    .accessibilityIdentifier("automatic-status")
                if !backups.status.isEmpty && !["Up to date", "Waiting for your first record", "Checking saved changes…"].contains(backups.status) {
                    Button("Retry backup") { backups.schedule(model, immediate: true) }
                }
            }
            if let first = backups.items.first {
                LabeledContent("Last verified", value: first.created.formatted(date: .abbreviated, time: .standard))
                Button("Verify latest automatic backup") { checkCopy(first) }
                    .accessibilityIdentifier("automatic-verify")
                Menu("All automatic backups (\(backups.items.count))") {
                    ForEach(backups.items) { item in
                        Button(item.created.formatted(date: .abbreviated, time: .standard)) { checkCopy(item) }
                    }
                }
            }
        } header: { Text("Automatic backups") } footer: {
            Text("Keeps seven encrypted versions on this iPhone. Checks after saves and when My Health opens. Choose a version to verify, export or restore it. Save your recovery key separately.")
        }
    }

    private func checkCopy(_ item: AutomaticCopy) {
        clear()
        attempt {
            let bytes = try vault.automaticBytes(item)
            try inspect(bytes, key: RecoveryKey.device())
            document = BackupDocument(bytes)
        }
    }

    private func clear() {
        preview = nil
        document = nil
        inspecting = nil
        code = ""
        revealed = ""
        failure = ""
        message = ""
        checksum = ""
        summary = ""
    }

    private func attempt(_ action: () throws -> Void) {
        failure = ""
        message = ""
        do {
            guard !blocked else { throw BackupIssue.busy }
            try action()
        } catch { failure = (error as? BackupIssue)?.rawValue ?? "Couldn’t verify or save the file. Check the location, key and available space." }
    }

    private func inspect(_ bytes: Data, key: Data, tested: Bool = false) throws {
        let backup = try HealthBackup.open(bytes, key: key)
        try HealthBackup.folder(vault.directory)
        let counts = try tested ? backup.validate() : backup.rehearse(parent: vault.directory)
        preview = backup
        summary = counts.description
        comparison = (try? backup.comparison(to: HealthBackup.capture(vault.root))) ?? ""
        checksum = bytes.backupDigest
    }

    private func reveal() async {
        let auth = LAContext()
        do {
            guard try await auth.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Show your My Health recovery key"),
                  !blocked, phase == .active else { return }
            revealed = RecoveryKey.encode(try RecoveryKey.device())
        } catch { failure = "Create a backup and authenticate to see the key." }
    }
}
