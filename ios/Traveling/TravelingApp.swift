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
    @State private var dayIndex: Int

    init(trip: Trip) {
        self.trip = trip
        _dayIndex = State(initialValue: trip.dayIndex(at: .now) ?? 0)
    }

    var body: some View {
        let day = trip.days[dayIndex]
        TabView {
            NavigationStack {
                VStack(spacing: 0) {
                    DayPicker(trip: trip, index: $dayIndex)
                    ItineraryView(trip: trip, day: day).id(day.id)
                }
                .navigationTitle(trip.title)
            }
            .tabItem { Label("Itinerary", systemImage: "list.bullet.rectangle") }

            NavigationStack {
                VStack(spacing: 0) {
                    DayPicker(trip: trip, index: $dayIndex)
                    DayMap(day: day).id(day.id)
                }
                .navigationTitle("Day map")
                #if os(iOS)
                .navigationBarTitleDisplayMode(.inline)
                #endif
            }
            .tabItem { Label("Map", systemImage: "map") }

            NavigationStack {
                StaysView(stays: trip.stays)
                    .navigationTitle("Hotel stays")
            }
            .tabItem { Label("Stays", systemImage: "bed.double") }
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
