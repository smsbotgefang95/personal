import Charts
import SwiftUI

struct LabTrend: View {
    @AppStorage(LabChinese.preference) private var chinese = true
    let series: LabSeries
    let openReport: (UUID) -> Void
    @Environment(\.colorScheme) private var scheme
    @Environment(HealthModel.self) private var model
    @State private var selection: Date?

    private var accent: Color { scheme == .dark ? .seaGlass : .lagoon }
    private var flaggedColor: Color { scheme == .dark ? .orange : Color(red: 0.75, green: 0.30, blue: 0.02) }

    private var shortTitle: String? {
        switch series.name {
        case "Hepatitis B surface antibody, quantitative": return "Hep B surface antibody"
        case "Urobilinogen, semi-quantitative (urine)": return "Urine urobilinogen"
        default: return nil
        }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 16) {
                if let latest = series.points.first {
                    if shortTitle != nil {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(verbatim: series.name)
                                .font(.title3.bold())
                                .accessibilityAddTraits(.isHeader)
                            if chinese, let title = LabChinese.names[series.name] {
                                Text(title).font(.headline).foregroundStyle(.secondary)
                            }
                        }
                        .lineLimit(nil)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityIdentifier("labTrendFullName")
                    } else if chinese, let title = LabChinese.names[series.name] {
                        Text(title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
                    }
                    overview(latest)
                    Text("Result history")
                        .font(.title3.bold())
                        .accessibilityAddTraits(.isHeader)
                        .padding(.top, 6)
                    ForEach(series.points) { point in
                        Button { openReport(point.reportID) } label: {
                            historyRow(point)
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint("Open this lab report")
                        .accessibilityIdentifier("labTrendReport")
                    }
                } else {
                    ContentUnavailableView("No results", systemImage: "testtube.2")
                }
            }
            .padding()
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle(shortTitle ?? series.name)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func overview(_ latest: LabPoint) -> some View {
        let samples = series.points.reversed().compactMap { Sample($0) }
        let selected = selection.flatMap { date in
            samples.min { abs($0.day.timeIntervalSince(date)) < abs($1.day.timeIntervalSince(date)) }
        }
        let date = selected?.day ?? latest.date
        let results = series.points.filter { Calendar.current.isDate($0.date, inSameDayAs: date) }
        return VStack(alignment: .leading, spacing: 12) {
            HStack {
                let heading = selected == nil ? "Latest" : "Selected"
                Text("\(heading) · \(date.formatted(date: .abbreviated, time: .omitted))")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(accent)
                Spacer()
                if selected != nil {
                    Button("Reset") { selection = nil }.font(.subheadline)
                }
            }
            ForEach(results) { point in
                VStack(alignment: .leading, spacing: 6) {
                    if results.count > 1 && !point.lab.isEmpty {
                        Text(point.lab).font(.caption).foregroundStyle(.secondary)
                    }
                    resultLabel(point.row)
                        .font(.title.bold()).monospacedDigit()
                        .fixedSize(horizontal: false, vertical: true)
                    LabReference(row: point.row, context: model.labContexts[point.id])
                    if let report = model.labReports.first(where: { $0.id == point.reportID }),
                       LabGuide.make(point.row, report: report, age: nil) != nil {
                        NavigationLink {
                            FlagGuideView(reportID: point.reportID, onlyRow: point.row.id)
                        } label: {
                            Label("What this means for me", systemImage: "text.book.closed.fill")
                                .font(.subheadline.bold()).padding(.vertical, 6)
                        }
                    }
                }
            }
            if let first = samples.first, let last = samples.last {
                graph(samples, first: first.day, last: last.day, selected: selected?.day)
                if samples.contains(where: \.isFlagged) {
                    Label("Flagged result", systemImage: "diamond.fill")
                        .font(.caption.weight(.medium)).foregroundStyle(flaggedColor)
                }
            }
            if samples.isEmpty {
                Text(latest.row.isUrineGradeTest
                     ? "Urinalysis grades appear as reported. Compare them by date in the history below."
                     : "No exact numbers to chart. See the reported values below.")
                    .font(.caption).foregroundStyle(.secondary)
            } else if samples.count < series.points.count {
                Text("Only exact numbers appear on the chart. The history includes every result.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 20))
    }

    private func graph(_ samples: [Sample], first: Date, last: Date, selected: Date?) -> some View {
        let days = Set(samples.map(\.day))
        // No connecting lines through qualified results or between unordered same-day samples.
        let connect = days.count > 1 && days.count == series.points.count
        let margin = max(3600, last.timeIntervalSince(first) * 0.06)
        let dates = first.addingTimeInterval(-margin)...last.addingTimeInterval(margin)
        return Chart {
            if let selected {
                RuleMark(x: .value("Selected date", selected))
                    .foregroundStyle(.secondary.opacity(0.4))
            }
            ForEach(samples) { sample in
                let x = PlottableValue.value("Date", sample.day)
                let y = PlottableValue.value(series.name, sample.value)
                if connect {
                    LineMark(x: x, y: y)
                        .lineStyle(StrokeStyle(lineWidth: 2, lineJoin: .round))
                        .foregroundStyle(accent.opacity(0.55))
                        .accessibilityHidden(true)
                }
                PointMark(x: x, y: y)
                    .foregroundStyle(sample.isFlagged ? flaggedColor : accent)
                    .symbol(sample.isFlagged ? BasicChartSymbolShape.diamond : .circle)
                    .symbolSize(sample.day == selected ? 110 : (sample.isFlagged ? 72 : 44))
                    .accessibilityLabel("\(sample.day.formatted(date: .abbreviated, time: .omitted)), \(sample.status)")
                    .accessibilityValue(sample.point.row.resultText(chinese))
            }
        }
        .chartXScale(domain: dates)
        .chartYScale(domain: verticalRange(samples))
        .chartXAxis {
            if days.count == 1 {
                AxisMarks(values: [first]) {
                    AxisValueLabel { Text(first.formatted(date: .abbreviated, time: .omitted)) }
                }
            } else if last.timeIntervalSince(first) < 7 * 86_400 {
                AxisMarks(values: [first, last]) { mark in
                    AxisValueLabel {
                        if let day = mark.as(Date.self) { Text(day.formatted(.dateTime.month().day())) }
                    }
                }
            } else {
                AxisMarks(values: .automatic(desiredCount: 4))
            }
        }
        .chartYAxis {
            AxisMarks(values: .automatic(desiredCount: 4))
        }
        .chartXSelection(value: $selection)
        .frame(height: 175)
    }

    private func verticalRange(_ samples: [Sample]) -> ClosedRange<Double> {
        let values = samples.map(\.value)
        guard let low = values.min(), let high = values.max() else { return 0...1 }
        // Give even a single result, including zero, some room above and below the point.
        let margin = high == low ? (low == 0 ? 1 : abs(low) * 0.1) : (high - low) * 0.2
        return (low - margin)...(high + margin)
    }

    private func resultLabel(_ row: LabRow) -> some View {
        let value = row.resultText(chinese)
        // VoiceOver may skip the plus sign at lower punctuation settings.
        return Text(verbatim: value)
            .accessibilityLabel(row.isUrineGradeTest ? value.replacingOccurrences(of: "+", with: " plus") : value)
    }

    private func historyRow(_ point: LabPoint) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
                Text(point.date.formatted(date: .abbreviated, time: .omitted))
                    .font(.subheadline.weight(.medium))
                resultLabel(point.row).font(.headline).monospacedDigit()
                LabReference(row: point.row, context: model.labContexts[point.id])
                if !point.lab.isEmpty {
                    Text(point.lab).font(.caption).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
            Image(systemName: "chevron.right")
                .font(.caption.bold()).foregroundStyle(.tertiary).accessibilityHidden(true)
        }
        .padding()
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 16))
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private struct Sample: Identifiable {
        let point: LabPoint
        let day: Date
        let value: Double
        let isFlagged: Bool
        let status: String
        var id: UUID { point.id }

        init?(_ point: LabPoint) {
            guard !point.row.isUrineGradeTest, let value = point.exactValue, value.isFinite else { return nil }
            self.point = point
            self.day = Calendar.current.startOfDay(for: point.date)
            self.value = value
            let assessment = point.row.assessment
            self.isFlagged = assessment.isFlagged
            self.status = assessment.title
        }
    }
}
