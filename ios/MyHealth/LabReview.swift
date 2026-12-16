import SwiftUI
import PhotosUI
import UniformTypeIdentifiers
import CryptoKit

struct LabReview: View {
    @State private var existing: LabReport?
    let onSaved: (UUID) -> Void
    @Environment(HealthModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var report: LabReport
    @State private var reviewing: Bool
    @State private var document: LabDocument?
    @State private var notes: [String] = []
    @State private var checking = false
    @State private var excluded = Set<UUID>()
    @State private var editRow: LabRow?
    @State private var keepOriginal = true
    @State private var useAI = true
    @State private var chooseFile = false
    @State private var photo: PhotosPickerItem?
    @State private var progress = ""
    @State private var task: Task<Void, Never>?
    @State private var issue: String?
    @State private var discard = false
    @State private var choosingDate = false
    @State private var proposedDate = Date()
    @State private var confirmOriginal = false

    private var noResults: Bool {
        report.rows.isEmpty && (document != nil || existing?.isOriginalOnly == true)
    }

    init(existing: LabReport?, onSaved: @escaping (UUID) -> Void) {
        _existing = State(initialValue: existing)
        self.onSaved = onSaved
        _report = State(initialValue: existing ?? LabReport())
        _reviewing = State(initialValue: existing != nil)
    }

    var body: some View {
        NavigationStack {
            Group {
                if task != nil {
                    VStack(spacing: 18) {
                        ProgressView()
                        Text(progress).multilineTextAlignment(.center).font(.headline)
                        Text("Processing on this iPhone").font(.subheadline).foregroundStyle(.secondary)
                    }.padding()
                } else if reviewing { review }
                else { sources }
            }
            .navigationTitle(existing != nil ? "Edit report" : (reviewing ? "Check results" : "Add report"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        if task != nil { task?.cancel(); if !reviewing { dismiss() } }
                        else if reviewing { discard = true }
                        else { dismiss() }
                    }
                }
                if reviewing && task == nil {
                    ToolbarItem(placement: .confirmationAction) {
                        if noResults && existing == nil {
                            Button("Save file") { confirmOriginal = true }
                        } else if noResults {
                            Button("Done") { dismiss() }
                        } else {
                            Button("Save", action: save)
                                .disabled(!checking || report.date == nil || included.isEmpty)
                                .accessibilityIdentifier("saveLabReport")
                        }
                    }
                }
            }
            .confirmationDialog("Discard this draft?", isPresented: $discard, titleVisibility: .visible) {
                Button("Discard", role: .destructive) { dismiss() }
            }
            .confirmationDialog("Save the original without results?", isPresented: $confirmOriginal, titleVisibility: .visible) {
                Button("Save original only", action: saveOriginal)
            } message: {
                Text("This keeps the full document on this iPhone, excluded from backups. You can add results later from Labs → Reports. No values or dates will be added to your charts.")
            }
            .sheet(isPresented: $choosingDate) {
                NavigationStack {
                    DatePicker("Collected", selection: $proposedDate, in: ...Date(), displayedComponents: .date)
                        .datePickerStyle(.graphical)
                        .padding()
                        .navigationTitle("Collection date")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) {
                                Button("Cancel") { choosingDate = false }
                            }
                            ToolbarItem(placement: .confirmationAction) {
                                Button("Use date") {
                                    report.date = proposedDate
                                    checking = false
                                    choosingDate = false
                                }
                            }
                        }
                }.presentationDetents([.medium, .large])
            }
            .sheet(item: $editRow) { item in
                LabRowEditor(row: item, report: report, document: document) { newRow in
                    if let index = report.rows.firstIndex(where: { $0.id == newRow.id }) {
                        report.rows[index] = newRow
                    } else { report.rows.append(newRow) }
                    excluded.remove(newRow.id)
                    checking = false
                }
            }
            .alert("Lab report", isPresented: Binding(get: { issue != nil }, set: { if !$0 { issue = nil } })) {
                Button("OK") { issue = nil }
            } message: { Text(issue ?? "") }
        }
        .overlay { if phase != .active { Rectangle().fill(.tide).ignoresSafeArea() } }
        .interactiveDismissDisabled(reviewing || task != nil)
        .onDisappear { task?.cancel() }
    }

    private var sources: some View {
        Form {
            if !model.demo {
                Section {
                    Button { chooseFile = true } label: {
                        Label("Choose PDF or image", systemImage: "folder.fill")
                    }.accessibilityIdentifier("pickLabFile")
                    PhotosPicker(selection: $photo, matching: .images, preferredItemEncoding: .automatic) {
                        Label("Choose from Photos", systemImage: "photo.on.rectangle")
                    }
                } header: { Text("One collection date per report") }
                footer: { Text("Choose a PDF of up to 25 pages or a JPEG, PNG or HEIC photo. Maximum file size is 20 MB.") }
                Section {
                    Toggle(isOn: $useAI) { Label("On-device AI", systemImage: "sparkles") }
                } footer: {
                    Text("Apple Intelligence can extract additional results when available. Local text recognition and lab rules work without it. My Health doesn’t send your report to a server.")
                }
            }
            Section {
                Button {
                    report.date = .now
                    reviewing = true
                    editRow = LabRow()
                } label: {
                    Label("Enter results manually", systemImage: "square.and.pencil")
                }.accessibilityIdentifier("manualLab")
                if model.demo {
                    Text("Exit sample mode before importing a personal report.")
                }
            }
        }
        .fileImporter(isPresented: $chooseFile, allowedContentTypes: [.pdf, .jpeg, .png, .heic, .heif]) { result in
            switch result {
            case .success(let url): start { try await LabDocument.read(url: url) }
            case .failure(let error):
                if (error as NSError).code != NSUserCancelledError { issue = "Couldn’t open the file. Try choosing it again." }
            }
        }
        .onChange(of: photo) { _, item in
            guard let item else { return }
            start {
                let data: Data
                do {
                    guard let bytes = try await item.loadTransferable(type: Data.self) else { throw CocoaError(.fileReadUnknown) }
                    data = bytes
                } catch { throw LabIssue("Couldn’t load this photo. Try a downloaded image from Files.") }
                return try await LabDocument.read(imageData: data)
            }
        }
    }

    private func rescan() {
        guard noResults else { return }
        let source = document
        let stored = report
        start(retry: true) {
            let data = try source?.data ?? model.reportFile(stored.id)
            let pdf = source?.isPDF ?? (stored.attachment == .pdf)
            return try await LabDocument.rescan(data: data, isPDF: pdf)
        }
    }

    private func start(retry: Bool = false, _ load: @escaping () async throws -> LabDocument) {
        guard task == nil, !model.demo else { return }
        progress = retry ? "Scanning the original…" : "Reading your report…"
        let ai = useAI
        task = Task { @MainActor in
            defer { task = nil; photo = nil }
            do {
                let input = try await load()
                try Task.checkCancellation()
                let hash = SHA256.hash(data: input.data).map { String(format: "%02x", $0) }.joined()
                let pending = model.labReports.first { $0.fingerprint == hash }
                if let pending, !pending.isOriginalOnly {
                    throw LabIssue("Already imported. Open the saved report under Reports to review or edit it.")
                }
                let update: @Sendable (String) async -> Void = { stage in
                    await MainActor.run { progress = stage }
                }
                var output = try await LabIntelligence.extract(input.pages, useAI: ai, progress: update)
                var messages = input.warnings
                if !retry && input.isPDF && input.hasNativeText && output.rows.isEmpty {
                    // PDF text and the visible table can differ. Read the rendered pages
                    // independently, retaining the native collection date only when clear.
                    progress = "Checking the visible PDF pages…"
                    do {
                        let scan = try await LabDocument.rescan(data: input.data, isPDF: true)
                        var recovered = try await LabIntelligence.extract(scan.pages, useAI: ai, progress: update)
                        recovered.date = LabParser.collectionDate(in: input.pages + scan.pages)
                        output = recovered
                        messages = scan.warnings
                    } catch {
                        try Task.checkCancellation()
                        messages.append("The second scan didn’t finish. You can retry or keep the original.")
                    }
                }
                try Task.checkCancellation()
                if let pending, existing == nil {
                    existing = pending
                    report = pending
                    messages.insert("This file is already under Needs review. Saving results updates that report.", at: 0)
                }
                document = input
                report.fingerprint = hash
                report.rows = output.rows
                excluded.removeAll()
                checking = false
                if report.date == nil, let date = output.date, date <= Date() { report.date = date }
                notes = messages + output.notes
                if output.aiChecked > 0 {
                    notes.insert("On-device AI matched \(output.aiChecked) results to printed lines.", at: 0)
                }
                reviewing = true
            } catch {
                if !Task.isCancelled { issue = error.localizedDescription }
            }
        }
    }

    private var included: [LabRow] {
        report.rows.filter { !excluded.contains($0.id) }
    }

    private var review: some View {
        Form {
            if noResults { recovery }
            Section {
                if let document {
                    NavigationLink {
                        LabDocumentPreview(data: document.data, isPDF: document.isPDF, page: 1)
                            .navigationTitle("Original").navigationBarTitleDisplayMode(.inline)
                    } label: { Label("Compare with original", systemImage: "doc.text.magnifyingglass") }
                } else if let format = report.attachment {
                    NavigationLink {
                        StoredDocument(id: report.id, format: format)
                    } label: { Label("Compare with original", systemImage: "doc.text.magnifyingglass") }
                }
                if !noResults && report.date != nil {
                    DatePicker("Collected", selection: Binding(get: { report.date ?? .now },
                               set: { report.date = $0; checking = false }), in: ...Date(), displayedComponents: .date)
                } else if !noResults {
                    Button("Set collection date") { choosingDate = true }
                    Text("No unique collection date found. Select the date blood was collected.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                if !noResults || existing == nil {
                    TextField("Laboratory (optional)", text: $report.lab)
                        .onChange(of: report.lab) { checking = false }
                }
                ForEach(notes.indices, id: \.self) { index in
                    Text(notes[index]).font(.footnote).foregroundStyle(.secondary)
                }
            } footer: {
                if !noResults {
                    Text("Check that the report is yours and that only current results from one collection date are included.")
                }
            }

            if !noResults {
                Section {
                    if report.rows.isEmpty {
                        Text("No results yet. Add each test with the value and unit shown on the report.").foregroundStyle(.secondary)
                    }
                    ForEach(report.rows) { row in
                        rowReview(row)
                    }
                    Button { editRow = LabRow() } label: {
                        Label("Add a missing test", systemImage: "plus.circle.fill")
                    }.accessibilityIdentifier("addLabRow")
                } header: { Text("\(included.count) of \(report.rows.count) results included") }
                footer: { Text("Tap a result to correct it or add the printed range and flag. Uncheck any row to leave it out. Check for previous values mistaken for current results.") }

                if document != nil && existing == nil {
                    Section {
                        Toggle("Keep a copy of the original", isOn: $keepOriginal)
                    } footer: {
                        Text("The full file, including excluded rows, stays on this iPhone and is excluded from backup. Turn this off to keep only reviewed results and a file fingerprint to prevent duplicates.")
                    }
                }
                Section {
                    Toggle("I checked the collection date, included values and units.", isOn: $checking)
                        .accessibilityIdentifier("confirmLab")
                        .disabled(report.date == nil || included.isEmpty)
                    Button("Save report", action: save)
                        .disabled(!checking || report.date == nil || included.isEmpty)
                } footer: {
                    if model.demo { Text("Sample changes disappear when you exit.") }
                }
            }
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private var recovery: some View {
        Section {
            VStack(alignment: .leading, spacing: 6) {
                Label(existing == nil ? "No results recognized" : "Original saved", systemImage: "doc.text.magnifyingglass")
                    .font(.headline)
                Text(existing == nil
                     ? "The file opened, but no test values could be verified. You can keep it now and add results later."
                     : "No results have been added to your charts. Scan the pages again or enter the tests from your report.")
                    .font(.subheadline).foregroundStyle(.secondary)
            }.padding(.vertical, 6)
            if existing == nil {
                Button { confirmOriginal = true } label: {
                    Label("Save original only", systemImage: "tray.and.arrow.down")
                }.accessibilityIdentifier("keepLabOriginal")
            }
            Button(action: rescan) {
                Label("Rescan original", systemImage: "doc.viewfinder")
            }.accessibilityIdentifier("rescanLab")
            Button { editRow = LabRow() } label: {
                Label("Enter a result", systemImage: "square.and.pencil")
            }.accessibilityIdentifier("addLabRow")
            Toggle("On-device AI", isOn: $useAI)
        } footer: {
            Text("Rescanning reads an image of each page on this iPhone. Always compare the results with the original.")
        }
    }

    private func saveOriginal() {
        guard noResults, existing == nil, let document, task == nil else { return }
        var saved = report
        saved.date = nil
        saved.attachment = document.isPDF ? .pdf : .image
        persist(saved, original: document.data)
    }

    private func rowReview(_ row: LabRow) -> some View {
        let selected = !excluded.contains(row.id)
        return HStack(spacing: 10) {
            Button {
                if selected { excluded.insert(row.id) } else { excluded.remove(row.id) }
                checking = false
            } label: {
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.title2).frame(width: 34, height: 44)
            }.buttonStyle(.borderless)
                .accessibilityLabel((selected ? "Exclude " : "Include ") + row.name)
            Button { editRow = row } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(row.name).font(.headline)
                        Text("\(row.value) \(row.unit)").monospacedDigit()
                        LabReference(row: row)
                        if !row.evidence.isEmpty {
                            Text("Page \(row.page) · \(row.evidence)").font(.caption).foregroundStyle(.secondary)
                        }
                    }.opacity(selected ? 1 : 0.5)
                    Spacer(minLength: 4)
                    Image(systemName: "pencil").foregroundStyle(.tint)
                }.padding(.vertical, 5).contentShape(Rectangle())
            }.buttonStyle(.plain)
        }
    }

    private func save() {
        guard checking, !included.isEmpty, report.date != nil, task == nil else { return }
        var saved = report
        saved.rows = included
        if let document, existing == nil {
            saved.attachment = keepOriginal ? (document.isPDF ? .pdf : .image) : nil
        }
        persist(saved, original: existing == nil && keepOriginal ? document?.data : nil)
    }

    private func persist(_ saved: LabReport, original: Data?) {
        do {
            try model.saveReport(saved, original: original)
            dismiss()
            onSaved(saved.id)
        } catch let error as LabIssue { issue = error.message }
        catch { issue = "Couldn’t save this report. Check free space and try again." }
    }
}

private struct LabRowEditor: View {
    @State var row: LabRow
    let report: LabReport
    let document: LabDocument?
    let done: (LabRow) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Test name", text: $row.name).accessibilityIdentifier("labName")
                    Menu("Common tests") {
                        ForEach(["HbA1c", "Total cholesterol", "HDL cholesterol", "LDL cholesterol",
                                 "LDL cholesterol (calculated)", "LDL cholesterol (direct)", "Triglycerides",
                                 "Glucose", "Creatinine", "eGFR", "TSH", "Hemoglobin"], id: \.self) { name in
                            Button(name) { row.name = name }
                        }
                    }
                    TextField("Result, including any < or > sign", text: $row.value)
                        .keyboardType(.numbersAndPunctuation).accessibilityIdentifier("labResult")
                    TextField("Unit", text: $row.unit).accessibilityIdentifier("labUnit")
                    Menu("Common units") {
                        ForEach(["%", "mg/dL", "mmol/L", "mmol/mol", "g/dL", "ng/mL",
                                 "U/L", "mIU/L", "mL/min/1.73m²", "Unitless"], id: \.self) { unit in
                            Button(unit) { row.unit = unit }
                        }
                    }
                } footer: {
                    Text("Use a decimal point and the exact unit from the report. Include the test method in the name when it matters.")
                }
                Section {
                    TextField("Reference interval (optional)", text: $row.reference)
                    TextField("Flag (optional)", text: $row.flag)
                    if row.validationMessage == nil {
                        LabReference(row: row)
                    }
                    if !row.evidence.isEmpty {
                        Text(row.evidence).font(.callout).foregroundStyle(.secondary)
                    }
                    if let document {
                        NavigationLink("Check original") {
                            LabDocumentPreview(data: document.data, isPDF: document.isPDF, page: max(1, row.page))
                        }
                    } else if let format = report.attachment {
                        NavigationLink("Check original") {
                            StoredDocument(id: report.id, format: format, page: max(1, row.page))
                        }
                    }
                } header: { Text("As printed on the report") }
                footer: { Text("Copy the range in the same unit as the result, such as 2–8 or <10. Enter a flag like H or L only if printed by the lab.") }
                if let message = row.validationMessage { Text(message).foregroundStyle(.secondary) }
            }
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
            .navigationTitle("Test result")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Include") { done(row.cleaned()); dismiss() }
                        .accessibilityIdentifier("includeLabRow").disabled(row.validationMessage != nil)
                }
            }
        }
        .overlay { if phase != .active { Rectangle().fill(.tide).ignoresSafeArea() } }
    }
}
