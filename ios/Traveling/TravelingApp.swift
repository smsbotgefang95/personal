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

    var body: some View {
        let plan = sync.published?.trip ?? trip
        let selection = Binding<Int>(get: {
            plan.days.firstIndex(where: { $0.date == selectedDate }) ?? plan.dayIndex(at: .now) ?? 0
        }, set: { index in
            if plan.days.indices.contains(index) { selectedDate = plan.days[index].date }
        })
        let day = plan.days[selection.wrappedValue]
        TabView {
            NavigationStack {
                VStack(spacing: 0) {
                    DayPicker(trip: plan, index: selection)
                    ItineraryView(trip: plan, day: day) { editingDay = day }
                        .id(day.id)
                        .refreshable { await sync.refresh() }
                }
                .navigationTitle(plan.title)
            }
            .id("itinerary-" + (sync.published?.revision ?? "bundle"))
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
            .id(sync.published?.revision)
            .tabItem { Label("Map", systemImage: "map") }

            NavigationStack {
                StaysView(stays: plan.stays, lodgingNote: plan.lodgingNote)
                    .navigationTitle("Hotel stays")
            }
            .tabItem { Label("Stays", systemImage: "bed.double") }

            NavigationStack {
                SyncSettings(sync: sync)
            }
            .tabItem { Label("Sync", systemImage: "arrow.triangle.2.circlepath") }
            .badge(sync.failure == nil ? 0 : 1)
        }
        .sheet(item: $editingDay) { day in
            DayNoteEditor(tripID: trip.id, date: day.date)
        }
        .task(id: phase) {
            if phase == .active { await sync.refresh() }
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

    var body: some View {
        Form {
            Section("Itinerary source") {
                Label(sync.published == nil ? "Included with the app" : "Website · available offline",
                      systemImage: sync.published == nil ? "suitcase" : "checkmark.icloud")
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

            if sync.paired || sync.published != nil {
                Section {
                    if sync.paired {
                        Button("Refresh now") { Task { await sync.refresh() } }
                    }
                    Button("Disconnect", role: .destructive) { confirmDisconnect = true }
                } footer: {
                    Text("Traveling checks for updates when you open it. Notes you write on this phone stay here.")
                }
                .disabled(sync.busy)
            }
            if !sync.paired || sync.needsCode {
                Section(sync.paired ? "Replace iPhone code" : "Connect this phone") {
                    Text("On your computer, open Traveling → iPhone sync. Publish your plan, then copy the private iPhone code.")
                    SecureField("Paste iPhone code", text: $code)
                        .autocorrectionDisabled()
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        #endif
                    Button("Connect and download") {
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
        .confirmationDialog("Remove the downloaded plan and code? Your phone notes will stay here.",
                            isPresented: $confirmDisconnect, titleVisibility: .visible) {
            Button("Disconnect", role: .destructive) { sync.disconnect() }
        }
    }
}
