import SwiftUI

struct Journal: View {
    @Environment(HealthModel.self) private var model
    @State private var manualOnly = false

    var body: some View {
        let entries = manualOnly ? model.readings.filter(model.isManual) : model.readings
        let days = Dictionary(grouping: entries) { Calendar.current.startOfDay(for: $0.date) }
        NavigationStack {
            List {
                Picker("Source", selection: $manualOnly) {
                    Text("All readings").tag(false)
                    Text("Manual entries").tag(true)
                }
                .pickerStyle(.segmented)
                .listRowInsets(EdgeInsets()).listRowBackground(Color.clear)

                if days.isEmpty {
                    ContentUnavailableView("No entries yet", systemImage: "book.closed",
                                           description: Text("Use + to log your first reading."))
                        .listRowBackground(Color.clear)
                }
                ForEach(days.keys.sorted(by: >), id: \.self) { date in
                    Section(date.formatted(date: .abbreviated, time: .omitted)) {
                        ForEach(days[date] ?? []) { item in
                            if model.isManual(item) {
                                Button { model.sheet = .entry(item.metric, item) } label: {
                                    row(item, manual: true)
                                }.buttonStyle(.plain).accessibilityIdentifier("edit-\(item.metric.id)")
                            } else {
                                NavigationLink(value: item.metric) { row(item, manual: false) }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Journal")
            .navigationDestination(for: Metric.self) { MetricDetail(metric: $0) }
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AddMenu() } }
            .refreshable { await model.refresh() }
        }
    }

    private func row(_ item: Reading, manual: Bool) -> some View {
        let source = manual ? "Manual" : (model.demo ? "Sample" : (item.metric == .sleepScore ? "Daily" : "Apple Health"))
        let showTime = [.weight, .bloodPressure, .restingHeartRate].contains(item.metric)
        return HStack(spacing: 10) {
            item.metric.badge
            VStack(alignment: .leading, spacing: 4) {
                Text(item.metric.title).font(.subheadline.weight(.medium))
                Text(showTime ? "\(source) · \(item.date.formatted(date: .omitted, time: .shortened))" : source)
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            ReadingLabel(item: item, pounds: model.profile.usePounds).font(.subheadline)
                .layoutPriority(1)
            if manual {
                Image(systemName: "pencil").font(.caption).foregroundStyle(.tint)
            }
        }
        .padding(.vertical, 4).contentShape(Rectangle())
    }
}
