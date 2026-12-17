import SwiftUI

private enum LabRoute: Hashable {
    case series(String)
    case report(UUID)
}

struct LabTestLabel: View {
    let name: String
    @AppStorage(LabChinese.preference) private var defaultChinese = true
    var languageOverride: Bool? = nil
    private var chinese: Bool { languageOverride ?? defaultChinese }

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(name).font(.headline)
            if chinese, let translated = LabChinese.names[name] {
                Text(translated).font(.subheadline).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

struct LabsView: View {
    @AppStorage(LabChinese.preference) private var chinese = true
    @Environment(HealthModel.self) private var model
    @Binding var flagRequest: UUID?
    @State private var flaggedOnly = false
    @State private var reportsMode = false
    @State private var scanProgress = ""
    @State private var batch: LabRescanBatch?
    @State private var showingBatch = false
    @State private var scanRequest = 0
    @State private var scanned = false
    @State private var query = ""
    @State private var adding = false
    @State private var path = [LabRoute]()
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if model.labReports.isEmpty { introduction }
                else { library }
            }
            .navigationTitle("Labs")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { chinese.toggle() } label: {
                        Text(chinese ? "EN + ZH" : "EN")
                            .font(.subheadline.weight(.medium))
                    }
                    .accessibilityLabel(chinese ? "Show English only" : "Show Chinese medical translations")
                    .accessibilityIdentifier("labLanguage")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { adding = true } label: {
                        Label("Add report", systemImage: "plus")
                    }.accessibilityIdentifier("addReport")
                }
            }
            .sheet(isPresented: $adding) {
                LabReview(existing: nil) { id in
                    query = ""
                    flaggedOnly = false
                    path = [.report(id)]
                }
            }
            .navigationDestination(for: LabRoute.self) { route in
                switch route {
                case .series(let key):
                    if let series = model.labSeries.first(where: { $0.id == key }) {
                        LabTrend(series: series) { id in path.append(.report(id)) }
                    } else {
                        ContentUnavailableView("No results left", systemImage: "chart.xyaxis.line")
                            .onAppear { path = [] }
                    }
                case .report(let id):
                    LabReportView(id: id) { action in
                        if let key = action { path.append(.series(key)) }
                        else { path = [] }
                    }
                }
            }
        }
        .task(id: scanRequest) {
            guard !scanned, !model.locked, !model.demo, model.labReports.contains(where: { $0.attachment != nil }) else { return }
            var result = LabRescanBatch(snapshot: model.labReports)
            let files = result.snapshot.filter { $0.attachment != nil }
            defer { scanProgress = "" }
            for (index, report) in files.enumerated() {
                guard !Task.isCancelled, !model.locked else { return }
                scanProgress = "Checking originals (\(index+1) of \(files.count))"
                do {
                    let data = try model.reportFile(report.id)
                    let output = try await LabDocument.scanSaved(data, report: report)
                    guard !Task.isCancelled, !model.locked else { return }
                    try result.include(report, scan: output)
                } catch {
                    guard !Task.isCancelled else { return }
                    result.skipped.append(report.title + " · " + (report.date?.formatted(date: .abbreviated, time: .omitted) ?? "Undated") + " — " + error.localizedDescription)
                }
            }
            result.resolveOverlaps()
            guard !Task.isCancelled, !model.locked else { return }
            if model.labReports == result.snapshot { batch = result }
            scanned = true
        }
        .onChange(of: model.locked) { _, locked in
            if locked { batch = nil; showingBatch = false; scanned = false }
            scanRequest += 1
        }
        .sheet(isPresented: $showingBatch) {
            if let batch { LabBatchReview(batch: batch) }
        }
        .onChange(of: flagRequest, initial: true) { _, request in
            guard request != nil else { return }
            query = ""
            path = []
            reportsMode = false
            flaggedOnly = true
            flagRequest = nil
        }
    }

    private var introduction: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 14) {
                    Image(systemName: "chart.xyaxis.line").font(.largeTitle).foregroundStyle(Color.seaGlass)
                    Text("Your lab results over time").font(.title2.bold())
                    Text("Start with a lab report. Compare HbA1c, cholesterol and other test results as you add new dates.")
                        .lineSpacing(3)
                    Button { adding = true } label: {
                        Label("Import report", systemImage: "doc.badge.plus")
                            .font(.headline).padding(14).frame(maxWidth: .infinity)
                            .foregroundStyle(Color(red: 0, green: 0.29, blue: 0.27))
                            .background(Color.seaGlass, in: Capsule())
                    }.accessibilityIdentifier("importReport")
                }
                .padding(22).foregroundStyle(.white).background(.tide, in: .rect(cornerRadius: 26))
                feature("doc.viewfinder", "Choose a PDF or photo", "Read a digital report or scan, or type results by hand.")
                feature("checklist", "Check the original", "Review the collection date, numbers and units before saving.")
                feature("lock.shield", "Keep your results private", "My Health processes reports on this iPhone and keeps them out of Apple Health and cloud backups.")
            }.padding(18)
        }.background(Color(uiColor: .systemGroupedBackground))
    }

    private func feature(_ symbol: String, _ title: String, _ detail: String) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: symbol).font(.title3).foregroundStyle(.tint)
                .frame(width: 42, height: 42).background(.tint.opacity(0.1), in: Circle())
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.headline)
                Text(detail).font(.subheadline).foregroundStyle(.secondary)
            }
        }
    }

    private var library: some View {
        let hasSeries = !model.labSeries.isEmpty
        let matches = model.labSeries.filter { query.isEmpty || LabChinese.matches($0.name, query) }
        let flagged = matches.filter { $0.latestAssessment.isFlagged }
        let filtered = flaggedOnly ? flagged : matches
        let unknown = matches.filter { series in
            guard let point = series.points.first else { return false }
            return point.row.assessment == .unassessed && model.labContexts[point.id] == nil
        }.count
        let reports = model.labReports.filter {
            !reportsMode || query.isEmpty || $0.title.localizedCaseInsensitiveContains(query) ||
            $0.rows.contains { LabChinese.matches($0.name, query) }
        }
        let pending = reports.filter(\.isOriginalOnly)
        let reviewed = reports.filter { !$0.isOriginalOnly }
        return List {
            Picker("Lab history", selection: $reportsMode) {
                Text("Results").tag(false)
                Text("Reports").tag(true)
            }.pickerStyle(.segmented).listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
            if !scanProgress.isEmpty {
                HStack { ProgressView(); Text(scanProgress) }
            } else if let batch, batch.snapshot == model.labReports,
                      !batch.reviews.isEmpty || !batch.skipped.isEmpty || reportsMode {
                Button { showingBatch = true } label: {
                    let count = batch.reviews.reduce(0) { $0 + $1.suggestions.count }
                    Label(count > 0 ? "Review \(count) suggested updates" : "View rescan summary", systemImage: "doc.text.magnifyingglass")
                }
            }
            if reportsMode {
                if !model.demo && model.labReports.contains(where: { $0.attachment != nil }) {
                    Button("Rescan saved originals") {
                        batch = nil
                        scanned = false
                        scanRequest += 1
                    }.disabled(!scanProgress.isEmpty)
                }
                if !pending.isEmpty {
                    Section("Needs review") {
                        ForEach(pending) { report in reportLink(report) }
                    }
                }
                if !reviewed.isEmpty {
                    Section("By date") {
                        ForEach(reviewed) { report in reportLink(report) }
                    }
                }
            } else if !pending.isEmpty && (query.isEmpty || !hasSeries) {
                Button { reportsMode = true } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "doc.text.magnifyingglass")
                        VStack(alignment: .leading, spacing: 3) {
                            Text(pending.count == 1 ? "1 report needs review" : "\(pending.count) reports need review")
                                .font(.subheadline.bold())
                            Text("Open Reports to review saved originals.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").font(.caption.bold())
                    }
                }
                .accessibilityIdentifier("pendingLabReports")
            }
            if !reportsMode && hasSeries {
                Section {
                    Toggle(isOn: $flaggedOnly) {
                        Label("Flagged only (\(flagged.count))", systemImage: "flag.fill")
                            .font(.headline).foregroundStyle(Color.labFlag)
                    }.accessibilityIdentifier("flaggedLabsOnly")
                } footer: {
                    Text("Latest result per test and unit. \(unknown) without an assessment or context. Flags use the original report’s markings and limits.")
                }
                Section {
                    ForEach(filtered) { series in
                        NavigationLink(value: LabRoute.series(series.id)) {
                            seriesRow(series)
                        }.accessibilityIdentifier("series-\(series.name)")
                    }
                } header: { Text(flaggedOnly ? "Flagged results" : "Most recent values") }
                footer: { Text("Tap a test for its history. A flag alone doesn’t diagnose a condition. Discuss unexpected results with your clinician.") }
            }
            if reportsMode ? reports.isEmpty : (hasSeries && filtered.isEmpty) {
                if !reportsMode && flaggedOnly && query.isEmpty {
                    ContentUnavailableView("No latest results flagged", systemImage: "flag.slash",
                        description: Text("Turn off the filter to review all tests, including those without a usable reference range."))
                } else {
                    ContentUnavailableView.search(text: query)
                }
            }
        }
        .searchable(text: $query, prompt: reportsMode ? "Search lab or test" : "Search results")
        .onChange(of: reportsMode) { query = "" }
    }

    private func reportLink(_ report: LabReport) -> some View {
        NavigationLink(value: LabRoute.report(report.id)) {
            HStack(spacing: 14) {
                Image(systemName: report.attachment == nil ? "list.bullet.clipboard" : "doc.text.fill")
                    .font(.title3).foregroundStyle(.tint)
                VStack(alignment: .leading, spacing: 5) {
                    if report.isOriginalOnly {
                        Text(report.title).font(.headline)
                        Text("Original only").font(.subheadline.weight(.semibold)).foregroundStyle(.tint)
                        if let date = report.date {
                            Text("Collected \(date, style: .date)").font(.caption).foregroundStyle(.secondary)
                        } else if let imported = report.importedAt {
                            Text("Imported \(imported.formatted(date: .abbreviated, time: .shortened))")
                                .font(.caption).foregroundStyle(.secondary)
                        } else {
                            Text("Collection date not set").font(.caption).foregroundStyle(.secondary)
                        }
                    } else {
                        if let date = report.date {
                            Text(date, style: .date).font(.headline)
                            if report.usesRequestDate == true || report.usesResultDate == true {
                                Text(report.dateLabel).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Text("\(report.title) · \(report.rows.count) results").font(.subheadline).foregroundStyle(.secondary)
                        let count = report.flaggedCount
                        if count > 0 {
                            Label("\(count) flagged", systemImage: "flag.fill")
                                .font(.caption.bold()).foregroundStyle(Color.labFlag)
                        }
                    }
                }
            }.padding(.vertical, 6)
        }
    }

    private func seriesRow(_ series: LabSeries) -> some View {
        let exact = series.points.reversed().compactMap(\.exactValue)
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 5) {
                LabTestLabel(name: series.name)
                if let latest = series.points.first {
                    HStack(alignment: .firstTextBaseline, spacing: 5) {
                        Text(LabChinese.both(latest.row.value, enabled: chinese)).font(.title2.bold()).monospacedDigit()
                        if !latest.row.displayUnit.isEmpty {
                            Text(latest.row.displayUnit).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    Text(latest.date, style: .date).font(.caption).foregroundStyle(.secondary)
                    LabReference(row: latest.row, context: model.labContexts[latest.id], compact: true)
                }
            }
            Spacer()
            if exact.count > 1 && exact.count == series.points.count {
                let minY = exact.min() ?? 0
                let span = (exact.max() ?? 0) - minY
                let dates = series.points.reversed().map { $0.date.timeIntervalSinceReferenceDate }
                let first = dates.first ?? 0
                let width = max((dates.last ?? first) - first, 1)
                let color = series.latestAssessment.isFlagged ? Color.labFlag : (scheme == .dark ? Color.seaGlass : Color.lagoon)
                Canvas { context, size in
                    var line = Path()
                    for (i, value) in exact.enumerated() {
                        let x = (dates[i] - first) / width
                        let y = span > 0 ? (value - minY) / span : 0.5
                        let point = CGPoint(x: 3 + x * (size.width - 6), y: 3 + (1 - y) * (size.height - 6))
                        if i == 0 { line.move(to: point) } else { line.addLine(to: point) }
                        context.fill(Path(ellipseIn: CGRect(x: point.x - 3, y: point.y - 3, width: 6, height: 6)), with: .color(color))
                    }
                    context.stroke(line, with: .color(color), lineWidth: 2)
                }.frame(width: 80, height: 34).accessibilityHidden(true)
            }
        }.padding(.vertical, 6)
    }
}

private struct LabReportView: View {
    @AppStorage(LabChinese.preference) private var chinese = true
    private enum Action: String, Identifiable {
        case edit, recheck
        var id: String { rawValue }
    }
    let id: UUID
    let navigate: (String?) -> Void
    @Environment(HealthModel.self) private var model
    @State private var action: Action?
    @State private var confirmDelete = false
    @State private var flaggedOnly = false
    @State private var issue: String?

    var body: some View {
        if let report = model.labReports.first(where: { $0.id == id }) {
            let count = report.flaggedCount
            List {
                Section {
                    if report.isOriginalOnly {
                        VStack(alignment: .leading, spacing: 6) {
                            Label("Original only", systemImage: "doc.text.fill")
                                .font(.headline).foregroundStyle(.tint)
                            Text("Review the original and confirm the results before they appear in your charts.")
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    if let date = report.date {
                        LabeledContent(report.dateLabel) { Text(date, style: .date) }
                    } else if let imported = report.importedAt {
                        LabeledContent("Imported") {
                            Text(imported.formatted(date: .abbreviated, time: .shortened))
                        }
                    } else {
                        LabeledContent("Collected", value: "Date not set")
                    }
                    if let format = report.attachment {
                        NavigationLink {
                            StoredDocument(id: report.id, format: format)
                        } label: { Label("View original", systemImage: "doc.text.magnifyingglass") }
                        if !report.isOriginalOnly {
                            Button { action = .recheck } label: {
                                Label("Recheck report", systemImage: "doc.viewfinder")
                            }.accessibilityIdentifier("recheckReport")
                        }
                    } else if report.fingerprint != nil {
                        Text("To check for missed results, select the same file again from Labs → +.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    if report.isOriginalOnly {
                        Button { action = .edit } label: {
                            Label("Review and rescan", systemImage: "doc.viewfinder")
                                .font(.headline).frame(maxWidth: .infinity).padding(.vertical, 4)
                        }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("reviewOriginal")
                    } else if count > 0 || flaggedOnly {
                        if report.rows.contains(where: { LabGuide.make($0, report: report, age: nil) != nil }) {
                            NavigationLink {
                                FlagGuideView(reportID: report.id)
                            } label: {
                                Label("Explain flagged results", systemImage: "text.book.closed.fill")
                                    .foregroundStyle(.tint).font(.headline)
                            }.accessibilityIdentifier("explainLabFlags")
                        }
                        Toggle(isOn: $flaggedOnly) {
                            Label("Flagged only (\(count))", systemImage: "flag.fill")
                                .foregroundStyle(Color.labFlag)
                        }
                    }
                }
                if !report.rows.isEmpty {
                    Section("Tap a result for its trend") {
                        ForEach(report.rows.filter { !flaggedOnly || $0.assessment.isFlagged }) { row in
                            Button { navigate(row.seriesID(in: report.rows)) } label: {
                                VStack(alignment: .leading, spacing: 6) {
                                    LabTestLabel(name: row.name)
                                    Text(row.resultText(chinese)).monospacedDigit()
                                    LabReference(row: row, context: model.labContexts[row.id])
                                }.padding(.vertical, 4).frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                            }.buttonStyle(.plain)
                        }
                    }
                }
                Section {
                    if let issue { Text(issue).foregroundStyle(.red) }
                    Button("Delete report", role: .destructive) { confirmDelete = true }
                        .confirmationDialog("Delete the report, its results and any saved original from this iPhone?",
                                            isPresented: $confirmDelete, titleVisibility: .visible) {
                            Button("Delete report", role: .destructive) {
                                do { try model.deleteReport(id); navigate(nil) }
                                catch { issue = "Couldn’t delete this report. Please try again." }
                            }
                        }
                }
            }
            .navigationTitle(report.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !report.isOriginalOnly {
                    ToolbarItem(placement: .topBarTrailing) { Button("Edit") { action = .edit } }
                }
            }
            .sheet(item: $action) { choice in
                LabReview(existing: report, recheck: choice == .recheck) { _ in flaggedOnly = false }
            }
        }
    }
}

struct LabReference: View {
    @AppStorage(LabChinese.preference) private var defaultChinese = true
    var languageOverride: Bool? = nil
    private var chinese: Bool { languageOverride ?? defaultChinese }
    let row: LabRow
    var context: LabContext? = nil
    var compact = false

    private func icon(_ assessment: LabAssessment) -> String {
        switch assessment {
        case .high: "arrow.up.circle.fill"
        case .low: "arrow.down.circle.fill"
        case .flagged: "flag.fill"
        case .conflict: "exclamationmark.triangle.fill"
        case .inRange, .reportedNormal: "checkmark.circle"
        case .unassessed: "questionmark.circle"
        }
    }

    var body: some View {
        let assessment = row.assessment
        let reference = row.referenceLabel(chinese: chinese)
        let replacesStatus = assessment == .inRange || context?.confirmed == true
        let status = context.map { chinese ? $0.chineseTitle : $0.title } ?? LabChinese.both(row.assessmentTitle, enabled: chinese)
        let title = replacesStatus ? (reference ?? "No reference provided") : status
        let symbol = context.map { $0.confirmed ? "checkmark.circle" : "info.circle" } ?? icon(assessment)
        let tint: Color = assessment.isFlagged ? .labFlag : .secondary
        VStack(alignment: .leading, spacing: 4) {
            Label(title, systemImage: symbol)
                .fixedSize(horizontal: false, vertical: true)
                .font(.caption.bold()).foregroundStyle(tint)
                .padding(.horizontal, 8).padding(.vertical, 4)
                .background(tint.opacity(0.11), in: Capsule())
                .accessibilityIdentifier("labStatus-\(context?.title ?? row.assessmentTitle)")
            if !compact || assessment.isFlagged || (!replacesStatus && reference != nil) {
                let details = [row.flag.isEmpty ? "" : "Flag \(LabChinese.both(row.flag, enabled: chinese))", replacesStatus ? "" : (reference ?? "")]
                    .filter { !$0.isEmpty }.joined(separator: " · ")
                if !details.isEmpty { Text(details).font(.caption).foregroundStyle(.secondary) }
            }
            if !compact, row.name == "Pap cytology", let note = row.specimenNote {
                Text(chinese ? "Specimen adequacy · 标本满意度" : "Specimen adequacy").font(.caption.bold())
                Text(LabChinese.both(note, enabled: chinese)).font(.footnote).foregroundStyle(.secondary)
            }
            if !compact && assessment == .conflict {
                Text(chinese ? "标记与参考范围不一致，请核对原报告中的结果、单位和参考范围。" : "The flag and range disagree. Verify the value, unit and limits on the report.")
                    .font(.caption).foregroundStyle(Color.labFlag)
            } else if !compact, let context {
                Text(chinese ? context.chineseDetail : context.detail)
                    .font(.caption).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            } else if !compact && assessment == .unassessed {
                let missing = row.reference.isEmpty
                let unspecified = row.reference.lowercased().hasPrefix("not estab")
                let reason = missing
                    ? (chinese ? "未记录参考范围，请核对原报告。" : "No reference recorded. Check the original report.")
                    : unspecified
                    ? (chinese ? "实验室未设定此项的参考范围。" : "The lab did not establish a reference range for this test.")
                    : (chinese ? "无法明确判断，请核对报告中的标记和参考范围。" : "No clear comparison. Check the printed flag and reference range.")
                Text(reason)
                    .font(.caption).foregroundStyle(.secondary)
                    .lineLimit(nil)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

struct StoredDocument: View {
    let id: UUID
    let format: LabAttachment
    var page = 1
    @Environment(HealthModel.self) private var model
    @State private var data: Data?
    @State private var failed = false
    var body: some View {
        Group {
            if let data { LabDocumentPreview(data: data, isPDF: format == .pdf, page: page) }
            else if failed { ContentUnavailableView("Couldn’t open the original", systemImage: "doc") }
            else { ProgressView() }
        }.navigationTitle("Original").navigationBarTitleDisplayMode(.inline)
            .task {
                do { data = try model.reportFile(id) } catch { failed = true }
            }
    }
}

/// Use the report ID to keep each explanation tied to the exact collection.
struct FlagGuideView: View {
    @AppStorage(LabChinese.preference) private var chinese = true
    @State private var selectedChinese: Bool?
    private var useChinese: Bool { selectedChinese ?? chinese }
    let reportID: UUID
    var onlyRow: UUID? = nil
    @Environment(HealthModel.self) private var model

    var body: some View {
        if let report = model.labReports.first(where: { $0.id == reportID }), let date = report.date {
            let guides = report.rows.filter { onlyRow == nil || $0.id == onlyRow }
                .compactMap { LabGuide.make($0, report: report, age: model.profile.age(), chinese: useChinese) }
            List {
                Picker("Language", selection: Binding(get: { useChinese }, set: { selectedChinese = $0 })) {
                    Text("Chinese").tag(true)
                    Text("English").tag(false)
                }.pickerStyle(.segmented).listRowBackground(Color.clear).listRowInsets(EdgeInsets())
                Section {
                    let kind = report.dateLabel
                    Label(kind + " · " + date.formatted(date: .long, time: .omitted), systemImage: "calendar")
                        .fixedSize(horizontal: false, vertical: true)
                        .font(.headline)
                    Text("These explanations are based on this report. Newer tests and symptoms may change what you need today.")
                        .font(.subheadline).foregroundStyle(.secondary)
                    if onlyRow == nil && guides.count < report.flaggedCount {
                        Text("Guidance is available for \(guides.count) of \(report.flaggedCount) flags. Review the others with your clinician.")
                    }
                }
                ForEach(guides) { guide in
                    Section {
                        VStack(alignment: .leading, spacing: 8) {
                            LabTestLabel(name: guide.row.name, languageOverride: useChinese)
                            Text(guide.row.resultText(useChinese)).font(.title2.bold()).monospacedDigit()
                            LabReference(languageOverride: useChinese, row: guide.row)
                            Text(guide.meaning).padding(.top, 4)
                        }.padding(.vertical, 6)
                        if !guide.context.isEmpty {
                            block("From the same report", guide.context)
                        }
                        block("What you can do", guide.action)
                        if let urgent = guide.urgent {
                            VStack(alignment: .leading, spacing: 6) {
                                Label("When to seek care today", systemImage: "cross.case.fill")
                                    .font(.subheadline.bold()).foregroundStyle(Color.labFlag)
                                Text(urgent)
                            }.padding(.vertical, 4)
                        }
                        block("Ask your clinician", guide.question)
                        DisclosureGroup("Medical sources") {
                            ForEach(guide.links.indices, id: \.self) { index in
                                let link = guide.links[index]
                                if let url = URL(string: link.1) {
                                    Link(link.0, destination: url)
                                }
                            }
                        }
                    }
                }
                Section {
                    Text("For education only. Check with your care team before changing medicines or supplement doses.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle(onlyRow == nil ? "Your flagged results" : "Your result")
            .navigationBarTitleDisplayMode(.inline)
        } else {
            ContentUnavailableView("Report unavailable", systemImage: "doc")
        }
    }

    private func block(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.subheadline.bold()).foregroundStyle(.tint)
            Text(text)
        }.padding(.vertical, 4)
    }
}


private struct LabBatchReview: View {
    let batch: LabRescanBatch
    @Environment(HealthModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var selected: Set<UUID>
    @State private var error: String?

    init(batch: LabRescanBatch) {
        self.batch = batch
        _selected = State(initialValue: Set(batch.reviews.flatMap { $0.suggestions.map(\.id) }))
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(batch.reviews.isEmpty ? "No changes ready to save." : "Check each suggestion against the original. Deselect any tests you previously left out. Existing values and flags will stay as saved.")
                    let missing = batch.snapshot.filter { $0.attachment == nil }.count
                    if missing > 0 { Text("Without a saved original (\(missing)). Select the same file again from Labs → + to check it.") }
                }
                ForEach(batch.reviews, id: \.saved.id) { review in
                    Section {
                        if let format = review.saved.attachment {
                            NavigationLink("View original") { StoredDocument(id: review.saved.id, format: format) }
                        }
                        ForEach(review.suggestions) { row in
                            Toggle(isOn: Binding(get: { selected.contains(row.id) }, set: { include in
                                if include { selected.insert(row.id) } else { selected.remove(row.id) }
                            })) {
                                VStack(alignment: .leading) {
                                    LabTestLabel(name: row.name)
                                    Text(row.displayValue).monospacedDigit()
                                    Text(review.saved.rows.contains(where: { $0.id == row.id }) ? "Add flag \(row.flag)" : "Add result" + (row.flag.isEmpty ? "" : " · Flag \(row.flag)"))
                                        .font(.caption.bold())
                                    Text(row.evidence).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    } header: {
                        Text(review.saved.title + " · " + review.saved.dateLabel + " " + (review.saved.date?.formatted(date: .abbreviated, time: .omitted) ?? ""))
                    }
                }
                if !batch.skipped.isEmpty {
                    Section("Needs manual review") {
                        ForEach(batch.skipped.indices, id: \.self) { i in Text(batch.skipped[i]) }
                    }
                }
                if let error { Text(error).foregroundStyle(.red) }
                if !batch.reviews.isEmpty {
                    Button("Save selected updates (\(selected.count))") {
                        do {
                            try model.applyRescan(batch, selected: selected)
                            dismiss()
                        } catch { self.error = error.localizedDescription }
                    }.disabled(selected.isEmpty)
                }
            }
            .navigationTitle("Check updates")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }
}
