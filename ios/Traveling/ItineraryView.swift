import SwiftUI

struct ItineraryView: View {
    let trip: Trip
    let day: TripDay
    let dayIndex: Int
    let syncingNotes: Bool
    let canEdit: Bool
    let busy: Bool
    let editDay: () -> Void
    let editNote: () -> Void
    let editVisit: (Visit) -> Void
    let showMap: (Visit?) -> Void
    let showStay: (Stay) -> Void

    private var heading: String {
        if let heading = day.subheading, !heading.isEmpty { return heading }
        return [day.city.itineraryLabel, day.area.itineraryLabel].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(day.dateLabel).font(.title3.bold()).accessibilityAddTraits(.isHeader)
                Spacer()
                Button(action: editDay) {
                    Label(canEdit ? "Edit day" : "Enable editing", systemImage: canEdit ? "square.and.pencil" : "lock")
                        .frame(minHeight: 44)
                }
                .disabled(busy)
                .font(.subheadline.bold()).foregroundStyle(TripStyle.indigo)
            }
            Text(verbatim: heading)
                .font(.subheadline.weight(.medium)).foregroundStyle(TripStyle.muted)
                .fixedSize(horizontal: false, vertical: true)

            ForEach(trip.stays) { stay in
                if let event = stay.event(on: day.date) {
                    Button { showStay(stay) } label: {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(event.title).font(.footnote.bold()).foregroundStyle(TripStyle.purple)
                                Text(stay.name).font(.subheadline.bold())
                                if !event.detail.isEmpty { Text(event.detail).font(.footnote) }
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "bed.double.fill").foregroundStyle(TripStyle.purple)
                        }
                        .padding(12).foregroundStyle(TripStyle.plum)
                        .background(TripStyle.lavender, in: RoundedRectangle(cornerRadius: 11))
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("Open this reservation in Stays")
                    .padding(.top, 10)
                }
            }
            if let lodging = day.lodgingNote, day.flight == nil, trip.night(on: day.date) == nil {
                Label(lodging, systemImage: "moon.stars.fill").font(.subheadline.bold())
                    .foregroundStyle(TripStyle.purple).padding(.top, 10)
            }

            ViewThatFits(in: .horizontal) {
                HStack { dayActions }
                VStack(alignment: .leading, spacing: 0) { dayActions }
            }
            .font(.subheadline.bold()).padding(.vertical, 4)

            Divider()
            Text("Local time · Arrive / Depart · Estimated · TBD")
                .font(.caption).foregroundStyle(TripStyle.muted).padding(.vertical, 10)
            if let flight = day.flight {
                VStack(alignment: .leading, spacing: 4) {
                    Text(flight).font(.footnote.bold())
                    if trip.id == "italy-2027" {
                        Text("TAP Portugal · Economy · 1 stop in Lisbon included in travel time")
                        Text("Round-trip total for 2 travelers · US$1,180.26")
                    }
                }
                .font(.caption).foregroundStyle(TripStyle.navy)
                .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                .background(TripStyle.mapTint, in: RoundedRectangle(cornerRadius: 10))
                .padding(.bottom, 12)
            }
            ForEach(Array(day.visits.enumerated()), id: \.element.id) { index, visit in
                TimelineStop(visit: visit, next: index + 1 < day.visits.count ? day.visits[index + 1] : nil,
                             dayColor: TripStyle.day(dayIndex),
                             canEdit: canEdit, busy: busy, edit: { editVisit(visit) }, locate: { showMap(visit) })
            }

            if canEdit {
                Button { editVisit(day.newPlace()) } label: {
                    Label("Add place", systemImage: "plus.circle")
                        .font(.subheadline.bold()).foregroundStyle(TripStyle.indigo).frame(minHeight: 44)
                }
                .disabled(busy)
            }
            Divider().padding(.vertical, 12)
            if let note = day.note, !note.isEmpty {
                Label("Shared day note", systemImage: "person.2").font(.headline)
                Text(verbatim: note).textSelection(.enabled).padding(.vertical, 8)
            }
            Text(day.tip.itineraryLabel).font(.subheadline).foregroundStyle(TripStyle.muted)
            privateNote.padding(.top, 6)
        }
        .buttonStyle(.plain)
        .foregroundStyle(TripStyle.ink)
        .padding(.horizontal, 10).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(TripStyle.surface, in: RoundedRectangle(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(TripStyle.line) }
        .padding(10)
    }

    @ViewBuilder private var dayActions: some View {
        Button { showMap(nil) } label: {
            Label("Show on map", systemImage: "map")
                .frame(minHeight: 44).foregroundStyle(TripStyle.indigo)
        }
        .disabled(day.pins.isEmpty)
        Spacer(minLength: 8)
        privateNote
    }

    private var privateNote: some View {
        Button(action: editNote) {
            Label(syncingNotes ? "Private note" : "Private note on phone", systemImage: "lock")
                .frame(minHeight: 44).foregroundStyle(TripStyle.indigo)
                .font(.subheadline.bold())
        }
        .disabled(busy)
        .accessibilityHint(syncingNotes ? "Edit your private day note" : "Edit a private note stored only on this phone")
    }
}

private struct TimelineStop: View {
    let visit: Visit
    let next: Visit?
    let dayColor: Color
    let canEdit: Bool
    let busy: Bool
    let edit: () -> Void
    let locate: () -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    private var name: String { visit.entry == nil ? visit.en : visit.labelEn ?? visit.en }

    var body: some View {
        HStack(alignment: .top, spacing: 6) {
            let badge = StopBadge(visit: visit, number: nil, dayColor: dayColor)
            if visit.coordinate != nil {
                Button(action: locate) {
                    badge.frame(width: 44, height: 44, alignment: .top).contentShape(Rectangle())
                }
                .accessibilityLabel("Show \(name) on map")
            } else {
                badge.frame(width: 44)
            }

            VStack(alignment: .leading, spacing: 0) {
                NavigationLink {
                    VisitDetail(visit: visit)
                } label: {
                    HStack(alignment: .top, spacing: 8) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(verbatim: name).font(.subheadline.bold())
                                .foregroundStyle(visit.transfer ? TripStyle.muted : TripStyle.ink)
                            if let entry = visit.entry {
                                Text("Entry target \(entry)")
                                    .font(.caption).foregroundStyle(TripStyle.muted)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        if !typeSize.isAccessibilitySize { PlaceThumbnail(visit: visit, width: 82) }
                    }
                    .frame(minHeight: 26, alignment: .top)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Open stop details")

                timeControl
                if let url = visit.ticketURL {
                    Link(destination: url) {
                        Text(visit.ticketLabel?.itineraryLabel ?? "Official tickets")
                            .font(.subheadline.bold()).underline().foregroundStyle(TripStyle.navy)
                            .frame(minHeight: 44)
                    }
                }
                if let next {
                    if let mode = next.inboundMode {
                        TravelLeg(mode: mode.itineraryLabel, duration: next.duration,
                                  available: TripCalendar.interval(visit.depart, next.arrive))
                            .padding(.top, 10)
                    }
                }
            }
            .padding(.bottom, 10)
        }
        .background(alignment: .topLeading) {
            if next != nil {
                GeometryReader { bounds in
                    Path { path in
                        path.move(to: CGPoint(x: 22, y: 28))
                        path.addLine(to: CGPoint(x: 22, y: bounds.size.height))
                    }
                    .stroke(TripStyle.line, style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [1, 4]))
                }
            }
        }
    }

    @ViewBuilder private var timeControl: some View {
        let time = HStack(spacing: 5) {
            Text(visit.displayTime.replacingOccurrences(of: "≈", with: "")).monospacedDigit()
            if canEdit { Image(systemName: "pencil") }
        }
        .font(.footnote.bold()).foregroundStyle(TripStyle.timeText)
        .padding(.horizontal, 8).padding(.vertical, 5)
        .background(TripStyle.timeFill, in: RoundedRectangle(cornerRadius: 6))
        if canEdit {
            Button(action: edit) { time.frame(minHeight: 44).contentShape(Rectangle()) }
                .disabled(busy).accessibilityHint("Edit this stop and its local times")
        } else {
            time.padding(.vertical, 5)
        }

    }
}

private struct TravelLeg: View {
    let mode: String
    let duration, available: String?

    private var symbol: String {
        let text = mode.lowercased()
        if text.contains("flight") || text.contains("overnight") { return "airplane" }
        if text.contains("water bus") { return "ferry.fill" }
        if text.contains("bus") { return "bus" }
        if text.contains("taxi") { return "car" }
        if text.hasPrefix("walk") || text.contains("museum route") { return "figure.walk" }
        if ["metro", "train", "circumvesuviana", "express"].contains(where: text.contains) { return "tram" }
        return "arrow.right"
    }

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).font(.body)
            Text(mode).fontWeight(.semibold).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            if let duration {
                Text(duration)
            } else if let available, symbol != "airplane" {
                Text("\(available) available")
            }
        }
        .font(.caption)
        .foregroundStyle(TripStyle.muted).padding(10)
        .background(TripStyle.legFill, in: RoundedRectangle(cornerRadius: 6))
        .overlay(alignment: .leading) { Rectangle().fill(TripStyle.line).frame(width: 2) }
    }
}

struct MapButtons: View {
    let coordinate: Coordinate
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let layout = typeSize >= .xxLarge
            ? AnyLayout(VStackLayout(alignment: .leading))
            : AnyLayout(HStackLayout(spacing: 6))
        layout {
            if let url = coordinate.appleWalk {
                Link(destination: url) {
                    Text("Apple Maps").foregroundStyle(.white)
                        .padding(.horizontal, 12).frame(minHeight: 44)
                        .background(TripStyle.mapFill, in: RoundedRectangle(cornerRadius: 10))
                }
                .accessibilityHint("Open walking directions")
            }
            if let url = coordinate.googleWalk {
                Link(destination: url) {
                    Text("Google Maps").foregroundStyle(TripStyle.navy)
                        .padding(.horizontal, 12).frame(minHeight: 44)
                        .background(TripStyle.mapTint, in: RoundedRectangle(cornerRadius: 10))
                }
                .accessibilityHint("Open walking directions")
            }
        }
        .buttonStyle(.plain)
        .font(.footnote.bold())
    }
}

struct VisitDetail: View {
    let visit: Visit

    var body: some View {
        List {
            Section {
                if let photo = PlacePhoto.forVisit(visit), let image = photo.image(maxPixels: 1200) {
                    VStack(alignment: .leading, spacing: 7) {
                        image.resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: 12))
                        HStack {
                            Link("Photo by \(photo.author)", destination: photo.sourceURL)
                            Spacer()
                            Link(photo.license, destination: photo.licenseURL)
                        }
                        .font(.caption)
                    }
                    .padding(.vertical, 5)
                }
                Text(visit.en).font(.title2.bold())
                if let note = visit.visitNote { Text(note.itineraryLabel) }
            }
            if let note = visit.placeNote, !note.isEmpty {
                Section("Shared place note") { Text(verbatim: note).textSelection(.enabled) }
            }
            Section("Local schedule") {
                if let length = visit.stayLength { LabeledContent("Stay", value: length) }
                if let arrival = visit.arrive { LabeledContent("Arrive", value: TripCalendar.clockLabel(arrival)) }
                if let departure = visit.depart { LabeledContent("Depart", value: TripCalendar.clockLabel(departure)) }
                if let entry = visit.entry { LabeledContent("Entry target", value: entry) }
                if let mode = visit.inboundMode { LabeledContent("Getting here", value: mode.itineraryLabel) }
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
                    MapButtons(coordinate: coordinate)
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
                    Link(visit.ticketLabel?.itineraryLabel ?? "Official ticket website", destination: url)
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(TripStyle.surface, in: RoundedRectangle(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(TripStyle.line) }
        .padding(10)
        .navigationTitle("Stop details")
        #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        #endif
    }
}

struct StaysView: View {
    let stays: [Stay]
    let lodgingNote: String?
    @Binding var selectedID: Stay.ID?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let note = lodgingNote, !note.isEmpty {
                    Label("Shared lodging note", systemImage: "person.2").font(.headline)
                    Text(verbatim: note).textSelection(.enabled)
                }
                ForEach(stays) { stay in
                    VStack(alignment: .leading, spacing: 10) {
                        Label(stay.heading.itineraryLabel, systemImage: "bed.double.fill")
                            .font(.footnote.bold()).foregroundStyle(TripStyle.purple)
                        Text(stay.name).font(.headline).foregroundStyle(TripStyle.plum)
                        let nights = TripCalendar.nights(stay.checkIn, stay.checkOut)
                        Text(TripCalendar.range(stay.checkIn, stay.checkOut) + " · " +
                             (nights == 1 ? "1 night" : "\(nights) nights"))
                            .font(.subheadline.weight(.medium))
                        Text(stay.address.itineraryLabel).textSelection(.enabled).font(.subheadline)
                        if let note = stay.checkoutNotes?[stay.checkOut] {
                            Text("Check-out · \(note)").font(.footnote).foregroundStyle(TripStyle.muted)
                        }
                        MapButtons(coordinate: stay.coordinate)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .background(TripStyle.lavender, in: RoundedRectangle(cornerRadius: 14))
                    .id(stay.id)
                }
            }
            .scrollTargetLayout()
            .padding()
        }
        .scrollPosition(id: $selectedID, anchor: .top)
        .background(TripStyle.surface, in: RoundedRectangle(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(TripStyle.line) }
        .padding(10)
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
