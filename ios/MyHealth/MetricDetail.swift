import Charts
import SwiftUI

struct MetricDetail: View {
    let metric: Metric
    @Environment(HealthModel.self) private var model
    @State private var days = 30
    @State private var selection: Date?

    private var pounds: Bool { model.profile.usePounds }

    private var goal: Double? {
        switch metric {
        case .weight: model.profile.weightGoalKG
        case .steps: model.profile.stepGoal.map(Double.init)
        case .sleep: model.profile.sleepGoalMinutes.map(Double.init)
        default: nil
        }
    }

    var body: some View {
        let readings = model.readings(for: metric)
        let period = ChartPeriod(readings: readings, days: days)
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 16) {
                Picker("Chart range", selection: $days) {
                    Text("7D").tag(7)
                    Text("30D").tag(30)
                    Text("90D").tag(90)
                    Text("1Y").tag(365)
                }
                .pickerStyle(.segmented)
                .onChange(of: days) { selection = nil }

                if model.snapshot.failed.contains(metric) {
                    Label("Apple Health couldn’t load this measurement. Refresh the dashboard to try again.",
                          systemImage: "exclamationmark.circle")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }

                VStack(alignment: .leading, spacing: 16) {
                    if period.daily.isEmpty {
                        ContentUnavailableView {
                            Label("No readings in \(days) days", systemImage: metric.icon)
                        } description: {
                            Text(emptyHint(hasHistory: !readings.isEmpty))
                        } actions: {
                            if metric.canLog { addReading }
                        }
                    } else {
                        summary(period)
                        graph(period)
                        if metric == .bloodPressure {
                            HStack(spacing: 16) {
                                key("Systolic", color: metric.tint)
                                key("Diastolic", color: .indigo)
                            }
                        }
                        if let goal {
                            let target = Reading(metric: metric, date: period.start, value: goal)
                            Label("Goal  \(valueText(target))", systemImage: "line.diagonal")
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(.tint)
                        }
                        Text("\(period.daily.count) of \(days) days recorded · \(period.start.formatted(.dateTime.month().day())) – \(period.today.formatted(.dateTime.month().day()))")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(18)
                .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 20))

                if !readings.isEmpty {
                    Text("All readings")
                        .font(.title3.bold())
                        .accessibilityAddTraits(.isHeader)
                        .padding(.top, 6)
                    ForEach(readings) { reading in
                        if model.isManual(reading) {
                            Button { model.sheet = .entry(metric, reading) } label: {
                                row(reading, manual: true)
                            }
                            .buttonStyle(.plain)
                            .accessibilityIdentifier("editReading")
                            .accessibilityHint("Edit or delete this reading")
                        } else {
                            row(reading, manual: false)
                        }
                    }
                }
            }
            .padding()
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle(metric.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if metric.canLog {
                ToolbarItem(placement: .topBarTrailing) { addReading }
            }
        }
    }

    private var addReading: some View {
        Button { model.sheet = .entry(metric, nil) } label: {
            Label("Add reading", systemImage: "plus")
        }
    }

    private func emptyHint(hasHistory: Bool) -> String {
        if hasHistory { return "Find older readings below." }
        if metric == .sleepScore { return "Add a score from your sleep tracker to start your history." }
        if metric.canLog { return "Add a reading here or share this measurement from Apple Health." }
        return "Check your Apple Health sharing settings and make sure this measurement has been recorded."
    }

    private func valueText(_ item: Reading) -> String {
        let value = metric.display(item, pounds: pounds)
        let unit = metric.unit(pounds: pounds)
        return unit.isEmpty || unit.hasPrefix("/") ? value + unit : value + " " + unit
    }

    private func row(_ item: Reading, manual: Bool) -> some View {
        let withTime = metric == .weight || metric == .bloodPressure || metric == .restingHeartRate
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(valueText(item)).font(.headline).monospacedDigit()
                Text(item.date.formatted(date: .abbreviated, time: withTime ? .shortened : .omitted))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 2)
            Text(manual ? "Manual" : (model.demo ? "Sample" : (item.metric == .sleepScore ? "Daily" : "Apple Health")))
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
            if manual {
                Image(systemName: "pencil").foregroundStyle(.tint).accessibilityHidden(true)
            }
        }
        .padding()
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 16))
        .accessibilityElement(children: .combine)
    }

    private func summary(_ period: ChartPeriod) -> some View {
        let day = selection.map { Calendar.current.startOfDay(for: $0) }
        let selected = day.flatMap { date in period.daily.first { $0.date == date } }
        return VStack(alignment: .leading, spacing: 4) {
            HStack {
                Label(day?.formatted(date: .abbreviated, time: .omitted) ?? "Daily average",
                      systemImage: metric.icon)
                    .font(.subheadline.weight(.semibold)).foregroundStyle(metric.tint)
                Spacer()
                if day != nil {
                    Button("Reset") { selection = nil }.font(.subheadline)
                }
            }
            Text((day == nil ? period.average : selected).map(valueText) ?? "No reading")
                .font(.title.bold()).monospacedDigit()
            Text(metric == .steps || metric == .exercise
                 ? "Includes today’s activity so far. Missing days are excluded."
                 : "Each day counts once. Missing days are excluded.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    private func key(_ title: String, color: Color) -> some View {
        HStack(spacing: 5) {
            Circle().fill(color).frame(width: 8, height: 8)
            Text(title).font(.caption)
        }
    }

    private var usesBars: Bool { metric == .sleep || metric == .exercise || metric == .steps }

    private func y(_ raw: Double) -> Double {
        metric == .sleep ? raw / 60 : metric.converted(raw, pounds: pounds)
    }

    private func bounds(_ period: ChartPeriod) -> ClosedRange<Double> {
        let values = (period.daily.map(\.value) + period.daily.compactMap(\.secondary) + [goal].compactMap { $0 }).map(y)
        let low = values.min() ?? 0
        let high = values.max() ?? 0
        let padding = max((high - low) * 0.12, 1)
        if metric == .sleepScore { return 0...100 }
        return (usesBars ? 0 : max(0, low - padding))...(high + padding)
    }

    private func graph(_ period: ChartPeriod) -> some View {
        Chart {
            if let goal {
                RuleMark(y: .value("Goal", y(goal)))
                    .foregroundStyle(.tint)
                    .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [4, 4]))
            }
            if let selection {
                RuleMark(x: .value("Selected day", selection, unit: .day))
                    .foregroundStyle(.secondary.opacity(0.4))
            }
            ForEach(period.daily) { item in
                let date = PlottableValue.value("Date", item.date, unit: .day)
                if let bottom = item.secondary {
                    RuleMark(x: date, yStart: .value("Diastolic", bottom), yEnd: .value("Systolic", item.value))
                        .foregroundStyle(metric.tint.opacity(0.35))
                        .lineStyle(StrokeStyle(lineWidth: 2))
                    PointMark(x: date, y: .value("Systolic", item.value))
                        .foregroundStyle(metric.tint)
                    PointMark(x: date, y: .value("Diastolic", bottom))
                        .foregroundStyle(.indigo)
                } else if usesBars {
                    BarMark(x: date, y: .value(metric == .sleep ? "Hours" : metric.title, y(item.value)))
                        .foregroundStyle(metric.tint.gradient)
                        .cornerRadius(4)
                } else {
                    PointMark(x: date, y: .value(metric.title, y(item.value)))
                        .foregroundStyle(metric.tint)
                        .symbolSize(days > 90 ? 8 : 28)
                }
            }
        }
        .chartXScale(domain: period.start...period.end)
        .chartYScale(domain: bounds(period))
        .chartYAxis {
            AxisMarks(values: .automatic(desiredCount: 4)) { tick in
                AxisGridLine()
                AxisValueLabel {
                    if let value = tick.as(Double.self) {
                        Text(value.formatted(.number.notation(.compactName)) + (metric == .sleep ? "h" : ""))
                    }
                }
            }
        }
        .chartXAxis {
            AxisMarks(values: .automatic(desiredCount: 4)) { tick in
                AxisValueLabel {
                    if let date = tick.as(Date.self) {
                        Text(days == 365 ? date.formatted(.dateTime.month(.abbreviated))
                             : date.formatted(.dateTime.month(.defaultDigits).day()))
                    }
                }
            }
        }
        .chartXSelection(value: $selection)
        .frame(height: 175)
    }
}
