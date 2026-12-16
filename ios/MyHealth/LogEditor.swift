import SwiftUI

struct LogEditor: View {
    let metric: Metric
    let item: Reading?
    let pounds: Bool
    @Environment(HealthModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var date: Date
    @State private var first: String
    @State private var second: String
    @State private var error: String?
    @State private var confirmDelete = false

    init(metric: Metric, item: Reading?, pounds: Bool) {
        self.metric = metric
        self.item = item
        self.pounds = pounds
        _date = State(initialValue: item?.date ?? .now)
        _first = State(initialValue: item.map {
            if metric == .sleep { return String(Int($0.value) / 60) }
            return metric.converted($0.value, pounds: pounds).formatted(.number.grouping(.never).precision(.fractionLength(0...3)))
        } ?? "")
        _second = State(initialValue: item.map {
            if metric == .sleep { return String(Int($0.value) % 60) }
            return $0.secondary.map { String(Int($0)) } ?? ""
        } ?? "")
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker(metric == .sleep || metric == .sleepScore ? "Wake date" : "Measured",
                               selection: $date, in: ...Date(),
                               displayedComponents: metric == .sleep || metric == .sleepScore ? [.date] : [.date, .hourAndMinute])
                    switch metric {
                    case .weight:
                        field("Weight", $first, metric.unit(pounds: pounds), decimal: true)
                    case .bloodPressure:
                        field("Systolic", $first, "mmHg")
                        field("Diastolic", $second, "mmHg")
                    case .sleep:
                        field("Hours", $first, "h")
                        field("Minutes", $second, "min")
                    case .sleepScore:
                        field("Sleep score", $first, "/100")
                    default: EmptyView()
                    }
                } header: {
                    Label(metric.title, systemImage: metric.icon).foregroundStyle(metric.tint)
                } footer: {
                    VStack(alignment: .leading, spacing: 8) {
                        if let error {
                            Label(error, systemImage: "exclamationmark.circle").foregroundStyle(.red)
                        }
                        if metric == .sleep {
                            Text("Enter total time asleep for the wake date. A manual total replaces that day’s Apple Health sleep here until you delete the entry.")
                        } else if metric == .sleepScore {
                            Text("Copy your tracker’s score for this wake date. The score is separate from time asleep.")
                        }
                        Text(model.demo ? "This sample change disappears when you exit." : "Saved on this iPhone only. Apple Health stays unchanged.")
                    }
                }
                if item != nil {
                    Button("Delete reading", role: .destructive) { confirmDelete = true }
                        .accessibilityIdentifier("deleteReading")
                        .confirmationDialog("Delete this reading?", isPresented: $confirmDelete, titleVisibility: .visible) {
                            Button("Delete", role: .destructive) {
                                guard let item else { return }
                                do { try model.delete(item); dismiss() }
                                catch { self.error = "Couldn’t delete the reading. Please try again." }
                            }
                        }
                }
            }
            .navigationTitle(item == nil ? "Add reading" : "Edit reading")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", action: save).accessibilityIdentifier("saveReading")
                }
            }
        }
    }

    private func field(_ title: String, _ value: Binding<String>, _ unit: String, decimal: Bool = false) -> some View {
        LabeledContent(title) {
            TextField("—", text: value)
                .keyboardType(decimal ? .decimalPad : .numberPad)
                .monospacedDigit().multilineTextAlignment(.trailing)
                .accessibilityLabel("\(title), \(unit)")
                .accessibilityIdentifier("input-\(title)")
            Text(unit).foregroundStyle(.secondary).fixedSize()
        }
    }

    private func save() {
        do {
            let value: Double
            var low: Double?
            let a = ProfileNumbers.normalized(first)
            let b = ProfileNumbers.normalized(second)
            switch metric {
            case .weight:
                guard let weight = ProfileNumbers.decimal(first) else { throw HealthArchive.EntryError.weight }
                value = weight * (pounds ? Metric.kilogramsPerPound : 1)
            case .bloodPressure:
                guard let top = Int(a), let bottom = Int(b) else { throw HealthArchive.EntryError.pressure }
                value = Double(top)
                low = Double(bottom)
            case .sleep:
                guard !a.isEmpty || !b.isEmpty, let hours = Int(a.isEmpty ? "0" : a),
                      let minutes = Int(b.isEmpty ? "0" : b), (0...24).contains(hours),
                      (0...59).contains(minutes) else { throw HealthArchive.EntryError.sleep }
                value = Double(hours * 60 + minutes)
            case .sleepScore:
                guard let score = Int(a) else { throw HealthArchive.EntryError.score }
                value = Double(score)
            default: throw HealthArchive.EntryError.unavailable
            }
            let dayOnly = metric == .sleep || metric == .sleepScore
            let timestamp = dayOnly ? Calendar.current.startOfDay(for: date) : date
            try model.save(Reading(id: item?.id ?? UUID(), metric: metric, date: timestamp, value: value, secondary: low))
            dismiss()
        } catch let issue as HealthArchive.EntryError {
            error = issue.rawValue
        } catch {
            self.error = "Couldn’t save this reading. Please try again."
        }
    }
}
