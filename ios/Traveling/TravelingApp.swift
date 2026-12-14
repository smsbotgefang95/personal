import SwiftUI

@main
struct TravelingApp: App {
    @UIApplicationDelegateAdaptor(TravelBackground.self) private var background
    private let plan = Result { try TripStore.bundled() }

    var body: some Scene {
        WindowGroup {
            switch plan {
            case .success(let trip):
                TripTabs(trip: trip, sync: background.sync)
                    .environmentObject(background)
                    .tint(TripStyle.indigo)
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
    @ObservedObject var sync: TripSync
    @EnvironmentObject private var background: TravelBackground
    @State private var selectedDate: String?
    @State private var editingDay: TripDay?
    @State private var sharedDay: TripDay?
    @State private var selectedTab = 0
    @State private var focusedVisit: Visit?
    @State private var selectedStayID: Stay.ID?
    @State private var stopEdit: StopEdit?

    private struct StopEdit: Identifiable {
        let day: TripDay
        let visit: Visit
        var id: String { visit.id }
    }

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
                    TripHeader(trip: plan, index: selection)
                    ScrollView {
                        ItineraryView(trip: plan, day: day, dayIndex: selection.wrappedValue,
                                      syncingNotes: sync.canSyncNotes, canEdit: sync.canEdit, busy: sync.busy,
                                      editDay: {
                            if sync.canEdit {
                                sync.editing = true
                                sharedDay = day
                            } else {
                                selectedTab = 3
                            }
                        }, editNote: {
                            sync.editing = true
                            editingDay = day
                        }, editVisit: { visit in
                            sync.editing = true
                            stopEdit = StopEdit(day: day, visit: visit)
                        }, showMap: { visit in
                            focusedVisit = visit
                            selectedTab = 1
                        }, showStay: { stay in
                            selectedStayID = stay.id
                            selectedTab = 2
                        })
                    }
                    .id(day.id)
                    .refreshable { await sync.refresh() }
                }
                .background(TripStyle.canvas)
                .toolbar(.hidden, for: .navigationBar)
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
                    TripHeader(trip: plan, index: selection)
                    DayMap(day: day, dayIndex: selection.wrappedValue, focusedVisit: $focusedVisit)
                        .id(day.id)
                }
                .toolbar(.hidden, for: .navigationBar)
            }
            .id(sync.presentationID)
            .tag(1)
            .tabItem { Label("Map", systemImage: "map") }

            VStack(spacing: 0) {
                TripBanner(title: "Hotel stays", symbol: "bed.double.fill") {
                    Text(plan.dateRange).font(.footnote.bold())
                }
                StaysView(stays: plan.stays, lodgingNote: plan.lodgingNote, selectedID: $selectedStayID)
            }
            .tag(2)
            .tabItem { Label("Stays", systemImage: "bed.double") }

            VStack(spacing: 0) {
                TripBanner(title: "Sync", symbol: "arrow.triangle.2.circlepath") {
                    Text(plan.title).font(.subheadline.bold())
                }
                SyncSettings(sync: sync)
            }
            .tag(3)
            .tabItem { Label("Sync", systemImage: "arrow.triangle.2.circlepath") }
            .badge(sync.failure == nil && sync.notesFailure == nil && !sync.pending && !sync.notesPending ? 0 : 1)
        }
        .onChange(of: day.id) { _, _ in focusedVisit = nil }
        .sheet(item: $stopEdit, onDismiss: {
            sync.editing = false
            Task { await sync.refresh() }
        }) { edit in
            VisitForm(visit: edit.visit, isNew: !edit.day.visits.contains { $0.id == edit.id },
                      update: { visit in
                          var draft = edit.day
                          try draft.updateVisit(visit)
                          try sync.save(plan.applying(draft))
                      }, remove: {
                          var draft = edit.day
                          draft.visits.removeAll { $0.id == edit.id && $0.isAdded }
                          try sync.save(plan.applying(draft))
                      })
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
        .onChange(of: sync.paired) { _, _ in background.updateSchedule() }
        .onChange(of: sync.needsCode) { _, _ in background.updateSchedule() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.backgroundRefreshStatusDidChangeNotification)) { _ in
            background.updateSchedule()
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.protectedDataDidBecomeAvailableNotification)) { _ in
            sync.restoreIfNeeded()
            background.updateSchedule()
        }
        .task(id: phase) {
            if phase == .active { sync.restoreIfNeeded() }
            background.updateSchedule()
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
            if sync.paired {
                BackgroundSyncSection(sync: sync)
            }
            if sync.paired || sync.published != nil {
                Section {
                    if sync.paired {
                        Button("Refresh now") { Task { await sync.refresh() } }
                    }
                    Button("Disconnect", role: .destructive) { confirmDisconnect = true }
                } footer: {
                    Text("Traveling checks for updates when opened and during background refreshes. Tap Refresh now for an immediate check.")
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
        .scrollContentBackground(.hidden)
        .background(TripStyle.canvas)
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

private struct BackgroundSyncSection: View {
    @ObservedObject var sync: TripSync
    @EnvironmentObject private var background: TravelBackground
    @State private var confirmAccess = false
    @State private var protectionError = false

    var body: some View {
        Section {
            LabeledContent("Background sync", value: background.status)
            if let last = background.lastSuccess {
                LabeledContent("Last background sync", value: last.formatted(date: .abbreviated, time: .shortened))
            }
            Toggle("Sync while locked", isOn: Binding(get: { sync.syncWhileLocked }, set: { enabled in
                if enabled { confirmAccess = true } else { changeProtection(false) }
            }))
            .disabled(sync.busy || sync.needsCode)
            if protectionError {
                Text("Couldn’t change lock protection. Unlock your phone and try again.").foregroundStyle(.red)
            }
        } footer: {
            VStack(alignment: .leading, spacing: 5) {
                Text("iOS chooses when to refresh. Leave Traveling in the app switcher.")
                if UIApplication.shared.backgroundRefreshStatus != .available {
                    Text("Check Settings → General → Background App Refresh and turn off Low Power Mode.")
                }
                Text(sync.syncWhileLocked
                     ? "After a restart, unlock your iPhone once before syncing."
                     : "Background sync waits until your phone is unlocked.")
            }
        }
        .confirmationDialog("Allow sync while locked?", isPresented: $confirmAccess, titleVisibility: .visible) {
            Button("Allow while locked") { changeProtection(true) }
        } message: {
            Text(sync.canSyncNotes
                 ? "After the first unlock following a restart, Traveling can access your sync code, itinerary and private notes while the iPhone is locked. You can switch this off at any time."
                 : "After the first unlock following a restart, Traveling can access your sync code and itinerary while the iPhone is locked. Phone-only notes stay locked.")
        }
    }

    private func changeProtection(_ enabled: Bool) {
        do {
            try sync.setSyncWhileLocked(enabled)
            protectionError = false
        } catch { protectionError = true }
    }
}
