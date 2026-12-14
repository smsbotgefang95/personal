import SwiftUI

struct ItineraryEditor: View {
    let trip: Trip
    let date: String
    let save: (Trip) throws -> Void

    var body: some View {
        NavigationStack {
            if let index = trip.days.firstIndex(where: { $0.date == date }) {
                DayForm(original: trip.days[index], dayIndex: index) { draft in
                    try save(trip.applying(draft))
                }
            } else {
                ContentUnavailableView("Travel day unavailable", systemImage: "calendar")
            }
        }
    }
}

private extension Binding where Value == String? {
    var text: Binding<String> {
        Binding<String>(get: { wrappedValue ?? "" }, set: { wrappedValue = $0.isEmpty ? nil : $0 })
    }
}

private struct DayForm: View {
    let original: TripDay
    let dayIndex: Int
    let save: (TripDay) throws -> Void
    @State private var day: TripDay
    @State private var selected: Visit?
    @State private var mode = EditMode.inactive
    @State private var failure: String?
    @State private var discard = false
    @Environment(\.dismiss) private var dismiss

    init(original: TripDay, dayIndex: Int, save: @escaping (TripDay) throws -> Void) {
        self.original = original
        self.dayIndex = dayIndex
        self.save = save
        _day = State(initialValue: original)
    }

    var body: some View {
        Form {
            Section {
                Text(day.city).font(.headline)
                TextField("Subheading · 小标题", text: $day.subheading.text, axis: .vertical)
                TextField("Shared day note · 当天备注", text: $day.note.text, axis: .vertical)
                    .lineLimit(2...8)
            } footer: {
                Text("Anyone with access to the plan can see these changes. For a private note, use the lock button in the itinerary.")
            }
            Section {
                ForEach(day.visits) { visit in
                    Button { selected = visit } label: {
                        HStack {
                            StopBadge(visit: visit, number: day.number(for: visit), dayColor: TripStyle.day(dayIndex))
                            VStack(alignment: .leading, spacing: 3) {
                                Text(visit.displayTime).font(.caption.weight(.semibold))
                                    .monospacedDigit().foregroundStyle(TripStyle.timeText)
                                Text(verbatim: visit.en).foregroundStyle(.primary)
                                Text(verbatim: visit.zh).font(.subheadline).foregroundStyle(.secondary)
                            }
                            Spacer()
                            if !mode.isEditing {
                                Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                .onMove { indices, offset in day.visits.move(fromOffsets: indices, toOffset: offset) }
                if !mode.isEditing {
                    Button { selected = day.newPlace() } label: {
                        Label("Add place", systemImage: "plus.circle")
                    }
                }
            } header: {
                HStack {
                    Text("Local schedule")
                    Spacer()
                    Button(mode.isEditing ? "Done" : "Reorder") {
                        withAnimation { mode = mode.isEditing ? .inactive : .active }
                    }
                    .textCase(nil)
                }
            } footer: {
                Text("Tap a stop to edit it. Reordering keeps the original times and clears directions for changed connections.")
            }
        }
        .environment(\.editMode, $mode)
        .navigationTitle(TripCalendar.label(day.date))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Cancel") {
                    if day == original { dismiss() } else { discard = true }
                }
            }
            ToolbarItem(placement: .confirmationAction) {
                Button("Save day") {
                    do {
                        try save(day)
                        dismiss()
                    } catch { failure = error.localizedDescription }
                }
                .disabled(day == original)
            }
        }
        .sheet(item: $selected) { visit in
            VisitForm(visit: visit, isNew: !day.visits.contains { $0.id == visit.id },
                      update: { try day.updateVisit($0) },
                      remove: { day.visits.removeAll { $0.id == visit.id && $0.isAdded } })
        }
        .interactiveDismissDisabled(day != original)
        .confirmationDialog("Discard day changes?", isPresented: $discard, titleVisibility: .visible) {
            Button("Discard changes", role: .destructive) { dismiss() }
        }
        .editFailure($failure)
    }
}

struct VisitForm: View {
    let isNew: Bool
    let update: (Visit) throws -> Void
    let remove: () throws -> Void
    @State private var visit: Visit
    @State private var latitude: String
    @State private var longitude: String
    @State private var failure: String?
    @State private var confirmDelete = false
    @Environment(\.dismiss) private var dismiss

    init(visit: Visit, isNew: Bool, update: @escaping (Visit) throws -> Void, remove: @escaping () throws -> Void) {
        self.isNew = isNew
        self.update = update
        self.remove = remove
        _visit = State(initialValue: visit)
        _latitude = State(initialValue: visit.coordinate.map { String($0.latitude) } ?? "")
        _longitude = State(initialValue: visit.coordinate.map { String($0.longitude) } ?? "")
    }

    var body: some View {
        NavigationStack {
            Form {
                if visit.isAdded {
                    Section("Place") {
                        TextField("Name in English", text: $visit.en)
                        TextField("Chinese name · 中文名称", text: $visit.zh)
                        Picker("Type", selection: $visit.kind) {
                            Text("Sight").tag("sight")
                            Text("Restaurant").tag("restaurant")
                            Text("Hotel").tag("hotel")
                            Text("Train or metro").tag("rail")
                            Text("Water bus").tag("ferry")
                            Text("Bus or tour pickup").tag("bus")
                            Text("Airport").tag("airport")
                        }
                    }
                    Section("Map location · optional") {
                        field("Latitude", "41.8909", $latitude)
                        field("Longitude", "12.4919", $longitude)
                    }
                } else {
                    Section {
                        Text(verbatim: visit.en).font(.headline)
                        Text(verbatim: visit.zh).foregroundStyle(.secondary)
                        if let entry = visit.entry { LabeledContent("Entry target", value: entry) }
                    }
                }
                Section {
                    field("Arrive", "09:30", $visit.arrive.text)
                    field("Depart", "11:00", $visit.depart.text)
                } header: {
                    Text("Local time")
                } footer: {
                    Text("Use 09:30 or 3:15 PM. Edited times are exact. Clear either field to leave it open.")
                }
                if visit.sightName != nil {
                    Section {
                        TextField("Shared place note · 地点备注", text: $visit.placeNote.text, axis: .vertical)
                            .lineLimit(3...8)
                    } footer: {
                        Text("This note appears on every visit to this sight.")
                    }
                }
                if visit.isAdded && !isNew {
                    Button("Remove place", role: .destructive) { confirmDelete = true }
                }
            }
            .navigationTitle(isNew ? "Add place" : "Edit stop")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(isNew ? "Add" : "Done") {
                        do {
                            if visit.isAdded {
                                visit.coordinate = try Coordinate.parse(latitude: latitude, longitude: longitude)
                            }
                            try update(visit)
                            dismiss()
                        } catch { failure = error.localizedDescription }
                    }
                }
            }
            .confirmationDialog("Remove this place from the day?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Remove place", role: .destructive) {
                    do {
                        try remove()
                        dismiss()
                    } catch { failure = error.localizedDescription }
                }
            }
            .editFailure($failure)
        }
        .interactiveDismissDisabled()
    }

    private func field(_ title: String, _ placeholder: String, _ value: Binding<String>) -> some View {
        LabeledContent(title) {
            TextField(placeholder, text: value)
                .multilineTextAlignment(.trailing)
                .monospacedDigit()
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .accessibilityLabel(title)
        }
    }
}

private extension View {
    func editFailure(_ failure: Binding<String?>) -> some View {
        alert("Couldn’t save changes", isPresented: Binding(
            get: { failure.wrappedValue != nil },
            set: { if !$0 { failure.wrappedValue = nil } }
        )) {
            Button("OK") {}
        } message: {
            Text(verbatim: failure.wrappedValue ?? "")
        }
    }
}
