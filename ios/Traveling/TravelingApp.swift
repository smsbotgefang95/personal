import SwiftUI

@main
struct TravelingApp: App {
    private let plan = Result { try TripStore.bundled() }

    var body: some Scene {
        WindowGroup {
            switch plan {
            case .success(let trip):
                TripTabs(trip: trip)
                    .tint(.teal)
            case .failure(let error):
                ContentUnavailableView("Cannot open itinerary", systemImage: "suitcase",
                                       description: Text(error.localizedDescription))
            }
        }
    }
}

private struct TripTabs: View {
    let trip: Trip
    @Environment(\.scenePhase) private var phase
    @StateObject private var sync = TripSync()
    @State private var selectedDate: String?
    @State private var editingDay: TripDay?
    @State private var sharedDay: TripDay?
    @State private var selectedTab = 0

    var body: some View {
        let plan = sync.itinerary ?? trip
        let selection = Binding<Int>(get: {
            plan.days.firstIndex(where: { $0.date == selectedDate }) ?? plan.dayIndex(at: .now) ?? 0
        }, set: { index in
            if plan.days.indices.contains(index) { selectedDate = plan.days[index].date }
        })
        let day = plan.days[selection.wrappedValue]
        TabView(selection: $selectedTab) {
            NavigationStack {
                VStack(spacing: 0) {
                    DayPicker(trip: plan, index: selection)
                    ItineraryView(trip: plan, day: day, syncingNotes: sync.canSyncNotes, busy: sync.busy) {
                        sync.editing = true
                        editingDay = day
                    }
                        .id(day.id)
                        .refreshable { await sync.refresh() }
                }
                .navigationTitle(plan.title)
                .toolbar {
                    ToolbarItem(placement: .primaryAction) {
                        Button {
                            if sync.canEdit {
                                sync.editing = true
                                sharedDay = day
                            } else {
                                selectedTab = 3
                            }
                        } label: {
                            Label(sync.canEdit ? "Edit day" : "Enable editing",
                                  systemImage: sync.canEdit ? "square.and.pencil" : "lock")
                                .labelStyle(.titleAndIcon)
                        }
                        .disabled(sync.busy)
                    }
                }
                .safeAreaInset(edge: .bottom) {
                    if sync.pending {
                        Button { selectedTab = 3 } label: {
                            Label(sync.conflict != nil ? "Review conflicting edits" :
                                    sync.busy ? "Sending changes…" : "Changes saved on this phone",
                                  systemImage: sync.conflict == nil ? "arrow.triangle.2.circlepath" : "exclamationmark.triangle")
                                .font(.footnote.weight(.medium))
                                .padding(10).frame(maxWidth: .infinity)
                                .background(.thinMaterial)
                        }
                    }
                }
            }
            .id("itinerary-" + sync.presentationID.uuidString)
            .tag(0)
            .tabItem { Label("Itinerary", systemImage: "list.bullet.rectangle") }

            NavigationStack {
                VStack(spacing: 0) {
                    DayPicker(trip: plan, index: selection)
                    DayMap(day: day).id(day.id)
                }
                .navigationTitle("Day map")
                #if os(iOS)
                .navigationBarTitleDisplayMode(.inline)
                #endif
            }
            .id(sync.presentationID)
            .tag(1)
            .tabItem { Label("Map", systemImage: "map") }

            NavigationStack {
                StaysView(stays: plan.stays, lodgingNote: plan.lodgingNote)
                    .navigationTitle("Hotel stays")
            }
            .tag(2)
            .tabItem { Label("Stays", systemImage: "bed.double") }

            NavigationStack {
                SyncSettings(sync: sync)
            }
            .tag(3)
            .tabItem { Label("Sync", systemImage: "arrow.triangle.2.circlepath") }
            .badge(sync.failure == nil && sync.notesFailure == nil && !sync.pending && !sync.notesPending ? 0 : 1)
        }
        .sheet(item: $editingDay, onDismiss: {
            sync.editing = false
            Task { await sync.refreshNotes() }
        }) { day in
            DayNoteEditor(sync: sync, date: day.date)
        }
        .sheet(item: $sharedDay, onDismiss: {
            sync.editing = false
            Task { await sync.refresh() }
        }) { day in
            ItineraryEditor(trip: plan, date: day.date, save: sync.save)
        }
        .task(id: phase) {
            guard phase == .active else { return }
            // Foreground checks cover both reconnection and edits made while
            // the phone stays open. Don't retry a conflict without a decision.
            while !Task.isCancelled {
                if !sync.needsCode {
                    if sync.conflict == nil { await sync.refresh() }
                    else { await sync.refreshNotes() }
                }
                let retry = (sync.pending && sync.conflict == nil) || (sync.notesPending && sync.noteConflicts.isEmpty)
                do { try await Task.sleep(for: .seconds(retry ? 10 : 30)) }
                catch { return }
            }
        }
    }
}

private struct DayPicker: View {
    let trip: Trip
    @Binding var index: Int

    var body: some View {
        HStack {
            Button { index -= 1 } label: {
                Image(systemName: "chevron.left").frame(width: 44, height: 44)
            }
            .accessibilityLabel("Previous day")
            .disabled(index == 0)
            Spacer()
            Menu {
                Picker("Travel day", selection: $index) {
                    ForEach(trip.days.indices, id: \.self) { i in
                        let day = trip.days[i]
                        Text("\(TripCalendar.label(day.date)) · \(day.city)").tag(i)
                    }
                }
            } label: {
                Label("Day \(index + 1) · \(TripCalendar.label(trip.days[index].date))",
                      systemImage: "calendar")
                    .font(.headline)
                    .frame(minHeight: 44)
            }
            Spacer()
            Button { index += 1 } label: {
                Image(systemName: "chevron.right").frame(width: 44, height: 44)
            }
            .accessibilityLabel("Next day")
            .disabled(index == trip.days.count - 1)
        }
        .padding(.horizontal, 8)
    }
}

private struct SyncSettings: View {
    @ObservedObject var sync: TripSync
    @State private var code = ""
    @State private var confirmDisconnect = false
    @State private var resolution: Bool?
    @State private var noteChoice: PrivateNoteConflict?
    @State private var usePhoneNote = false

    var body: some View {
        Form {
            Section("Itinerary source") {
                Label(sync.published == nil ? "Included with the app" : "Website · available offline",
                      systemImage: sync.published == nil ? "suitcase" : "checkmark.icloud")
                if sync.paired {
                    LabeledContent("Access", value: sync.canEdit ? "Two-way sync" : "View only")
                }
                if sync.pending {
                    Label("Edits saved on this phone, awaiting sync", systemImage: "clock")
                        .foregroundStyle(.orange)
                }
                if let date = sync.published?.updatedAt {
                    LabeledContent("Published", value: date.formatted())
                }
                if let checked = sync.checked {
                    LabeledContent("Last checked", value: checked.formatted())
                }
                if let error = sync.failure {
                    Text(error).foregroundStyle(.red)
                }
                if sync.busy { ProgressView("Checking itinerary…") }
            }

            Section {
                LabeledContent("Private notes", value: sync.canSyncNotes ? "Owner access" : "This phone only")
                if let error = sync.notesFailure {
                    Text(error).foregroundStyle(.red)
                } else if sync.notesPending && sync.noteConflicts.isEmpty {
                    Label("Private notes waiting to sync", systemImage: "clock").foregroundStyle(.orange)
                }
                ForEach(sync.noteConflicts) { note in
                    DisclosureGroup("Review " + TripCalendar.label(note.date)) {
                        Text("On this phone").font(.caption.bold())
                        Text(verbatim: note.local.isEmpty ? "(Deleted)" : note.local).textSelection(.enabled)
                        Text("On the website").font(.caption.bold())
                        Text(verbatim: note.remote.isEmpty ? "(Deleted)" : note.remote).textSelection(.enabled)
                        Button("Keep iPhone note") { usePhoneNote = true; noteChoice = note }
                        Button("Keep website note") { usePhoneNote = false; noteChoice = note }
                    }
                    .disabled(sync.busy || sync.needsCode)
                }
            } footer: {
                Text(sync.canSyncNotes
                     ? "Only the publishing browser and phones with the owner code can sync private notes."
                     : "An owner code syncs all your private day notes, including existing ones. Regular editing and view-only codes keep them on this phone.")
            }
            if let conflict = sync.conflict {
                Section("Review overlapping edits") {
                    Text("Both devices changed the same part of the trip. Choose which edits to keep for the items below. Other edits will be combined.")
                    ForEach(conflict.conflicts, id: \.self) { item in
                        Text(item).font(.subheadline)
                    }
                    Button("Keep my iPhone edits") { resolution = true }
                    Button("Keep website edits") { resolution = false }
                }
                .disabled(sync.busy)
            }
            if sync.paired || sync.published != nil {
                Section {
                    if sync.paired {
                        Button("Refresh now") { Task { await sync.refresh() } }
                    }
                    Button("Disconnect", role: .destructive) { confirmDisconnect = true }
                } footer: {
                    Text("Traveling syncs while open and retries saved edits when you reconnect.")
                }
                .disabled(sync.busy)
            }
            if !sync.paired || sync.needsCode || !sync.canSyncNotes {
                Section(sync.needsCode ? "Replace iPhone code" : sync.canEdit ? "Sync private notes" : sync.paired ? "Enable editing" : "Connect this phone") {
                    Text("On your computer, open Traveling → iPhone sync. Choose Owner → Copy owner code to include private notes, or Edit and view for the shared trip alone.")
                    SecureField("Paste iPhone code", text: $code)
                        .autocorrectionDisabled()
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        #endif
                    Button(sync.paired ? "Update access" : "Connect and download") {
                        let key = code.trimmingCharacters(in: .whitespacesAndNewlines)
                        Task {
                            await sync.refresh(pairingCode: key)
                            if sync.failure == nil { code = "" }
                        }
                    }
                    .disabled(sync.busy || code.isEmpty)
                }
            }
        }
        .navigationTitle("Sync")
        .confirmationDialog("Replace the other private note?",
                            isPresented: Binding(get: { noteChoice != nil }, set: { if !$0 { noteChoice = nil } }),
                            titleVisibility: .visible, presenting: noteChoice) { note in
            Button(usePhoneNote ? "Keep iPhone note" : "Keep website note") {
                let local = usePhoneNote
                Task { await sync.resolveNote(note, preferLocal: local) }
            }
        } message: { note in
            Text("This applies only to the private note for " + TripCalendar.label(note.date) + ".")
        }
        .confirmationDialog("Keep the selected edits?",
                            isPresented: Binding(get: { resolution != nil }, set: { if !$0 { resolution = nil } }),
                            titleVisibility: .visible, presenting: resolution) { local in
            Button(local ? "Keep iPhone edits" : "Keep website edits") {
                Task { await sync.refresh(preferLocal: local) }
            }
        } message: { _ in
            Text("This replaces the conflicting values on the other device at the next sync.")
        }
        .confirmationDialog(sync.pending
                            ? "Discard unsynced changes and disconnect? Your private notes will stay here."
                            : "Remove the downloaded plan and code? Your private notes will stay here.",
                            isPresented: $confirmDisconnect, titleVisibility: .visible) {
            Button("Disconnect", role: .destructive) { sync.disconnect() }
        }
    }
}
