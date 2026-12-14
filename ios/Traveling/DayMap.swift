import MapKit
import SwiftUI

struct DayMap: View {
    let day: TripDay
    @State private var selected: Coordinate?

    var body: some View {
        let pins = day.pins
        if pins.isEmpty {
            ContentUnavailableView("No mapped stops", systemImage: "map",
                                   description: Text("The schedule is available in Itinerary."))
        } else {
            Map(initialPosition: .automatic, selection: $selected) {
                ForEach(pins) { pin in
                    let stop = pin.visits[0]
                    Marker(stop.labelEn ?? stop.en, coordinate: CLLocationCoordinate2D(
                        latitude: pin.id.latitude, longitude: pin.id.longitude
                    ))
                    .tint(stop.kind == "hotel" ? .orange : .teal)
                    .tag(pin.id)
                }
            }
            .safeAreaInset(edge: .bottom) {
                if let pin = pins.first(where: { $0.id == selected }) {
                    List(pin.visits) { visit in
                        NavigationLink {
                            VisitDetail(visit: visit)
                        } label: {
                            VStack(alignment: .leading) {
                                Text(visit.en).font(.headline)
                                Text(visit.timeLabel).font(.subheadline).monospacedDigit()
                            }
                        }
                    }
                    .listStyle(.plain)
                    .frame(height: pin.visits.count == 1 ? 110 : 190)
                } else {
                    Text("Tap a pin for times and directions")
                        .font(.footnote.weight(.medium)).padding()
                        .background(.regularMaterial, in: Capsule()).padding(.bottom)
                }
            }
        }
    }
}
