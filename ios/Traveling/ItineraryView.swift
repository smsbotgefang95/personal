import SwiftUI

struct ItineraryView: View {
    let trip: Trip
    let day: TripDay
    let syncingNotes: Bool
    let busy: Bool
    let editNote: () -> Void

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    Text(day.city).font(.title2.bold())
                    if let heading = day.subheading, !heading.isEmpty {
                        Text(verbatim: heading).font(.headline)
                    }
                    Text(day.area).foregroundStyle(.secondary)
                    if let flight = day.flight {
                        Label(flight, systemImage: "airplane")
                    }
                    if let lodging = trip.night(on: day.date)?.name ?? day.lodgingNote {
                        Label(lodging, systemImage: "moon.stars")
                    }
                }
                .font(.subheadline)
                .padding(.vertical, 6)
            }
            Section {
                ForEach(day.visits) { visit in
                    NavigationLink {
                        VisitDetail(visit: visit)
                    } label: {
                        VisitRow(visit: visit)
                    }
                }
            } header: {
                Text("Schedule · local times")
            } footer: {
                Text("≈ means approximate. Entry targets are planned times.")
            }
            if let note = day.note, !note.isEmpty {
                Section("Shared day note") { Text(verbatim: note).textSelection(.enabled) }
            }
            Section("For this day") {
                Text(day.tip).font(.subheadline)
                Button(action: editNote) {
                    Label(syncingNotes ? "Private note" : "Private note on this phone", systemImage: "lock")
                }
                .disabled(busy)
            }
        }
    }
}

struct VisitRow: View {
    let visit: Visit

    private var symbol: String {
        switch visit.kind {
        case "hotel": return "bed.double"
        case "airport": return "airplane"
        case "rail": return "tram"
        case "ferry": return "ferry"
        case "bus": return "bus"
        case "break", "restaurant": return "fork.knife"
        default: return "mappin.and.ellipse"
        }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .font(.body.weight(.medium))
                .frame(width: 34, height: 34)
                .foregroundStyle(visit.transfer ? Color.secondary : .teal)
                .background(.quaternary, in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(visit.timeLabel).font(.subheadline.weight(.semibold)).monospacedDigit()
                Text(visit.en).font(.body.weight(.medium))
                Text(visit.zh).font(.subheadline).foregroundStyle(.secondary)
                if let mode = visit.inboundMode {
                    Text([mode, visit.duration].compactMap { $0 }.joined(separator: " · "))
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
        }
        .padding(.vertical, 5)
    }
}

struct VisitDetail: View {
    let visit: Visit

    var body: some View {
        List {
            Section {
                Text(visit.en).font(.title2.bold())
                Text(visit.zh).foregroundStyle(.secondary)
                if let note = visit.visitNote { Text(note) }
            }
            if let note = visit.placeNote, !note.isEmpty {
                Section("Shared place note") { Text(verbatim: note).textSelection(.enabled) }
            }
            Section("Local schedule") {
                if let arrival = visit.arrive { LabeledContent("Arrive", value: arrival) }
                if let departure = visit.depart { LabeledContent("Depart", value: departure) }
                if let entry = visit.entry { LabeledContent("Entry target", value: entry) }
                if let mode = visit.inboundMode { LabeledContent("Getting here", value: mode) }
                if let duration = visit.duration { LabeledContent("Planned travel", value: duration) }
                if !visit.before.isEmpty {
                    LabeledContent("Via", value: visit.before.map(\.en).joined(separator: " → "))
                }
                if !visit.after.isEmpty {
                    LabeledContent("Continue via", value: visit.after.map(\.en).joined(separator: " → "))
                }
            }
            if let coordinate = visit.coordinate {
                Section {
                    WalkingLinks(coordinate: coordinate)
                } footer: {
                    if visit.indoor {
                        Text("For indoor visits, follow the venue’s visitor route.")
                    }
                }
            } else {
                Label("Location to be decided", systemImage: "mappin.slash")
            }
            if let url = visit.ticketURL {
                Section("Tickets") {
                    Link(visit.ticketLabel ?? "Official ticket website", destination: url)
                }
            }
        }
        .navigationTitle("Stop details")
    }
}

struct WalkingLinks: View {
    let coordinate: Coordinate

    var body: some View {
        if let url = coordinate.appleWalk {
            Link(destination: url) {
                Label("Walk with Apple Maps", systemImage: "figure.walk").fontWeight(.semibold)
            }
        }
        if let url = coordinate.googleWalk {
            Link(destination: url) {
                Label("Walk with Google Maps", systemImage: "arrow.up.right.square")
            }
        }
    }
}

struct StaysView: View {
    let stays: [Stay]
    let lodgingNote: String?

    var body: some View {
        List {
            if let note = lodgingNote, !note.isEmpty {
                Section("Shared lodging note") { Text(verbatim: note).textSelection(.enabled) }
            }
            ForEach(stays) { stay in
                staySection(stay)
            }
        }
    }

    private func staySection(_ stay: Stay) -> some View {
        Section(stay.heading) {
            VStack(alignment: .leading, spacing: 8) {
                Text(stay.name).font(.headline)
                Text(stay.address).textSelection(.enabled)
                Text("\(TripCalendar.label(stay.checkIn)) → \(TripCalendar.label(stay.checkOut))")
                    .font(.subheadline).foregroundStyle(.secondary)
                if let note = stay.checkoutNotes?[stay.checkOut] { Text(note).font(.footnote) }
            }
            WalkingLinks(coordinate: stay.coordinate)
        }
    }
}

struct DayNoteEditor: View {
    @ObservedObject var sync: TripSync
    let date: String
    @Environment(\.dismiss) private var dismiss
    @State private var draft = ""
    @State private var loaded = false
    @State private var failure: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $draft)
                        .frame(minHeight: 180)
                        .accessibilityLabel("Private day note")
                        .disabled(!loaded)
                } footer: {
                    Text(sync.canSyncNotes
                         ? "Saved on this phone and synced with the publishing browser and owner phones. Leave blank to delete."
                         : "Saved on this phone. Use an owner code in Sync to include this note on the website.")
                }
                if let failure { Text(failure).foregroundStyle(.red) }
            }
            .navigationTitle(TripCalendar.label(date))
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        do {
                            try sync.saveNote(draft, date: date)
                            dismiss()
                        } catch {
                            failure = "Couldn’t save this note. \(error.localizedDescription)"
                        }
                    }
                    .disabled(!loaded)
                }
            }
            .onAppear {
                guard !loaded else { return }
                do {
                    draft = try sync.readNote(date: date)
                    loaded = true
                } catch {
                    failure = "Couldn’t open this note. \(error.localizedDescription)"
                }
            }
        }
        .interactiveDismissDisabled()
    }
}
