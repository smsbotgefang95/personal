import MapKit
import SwiftUI

struct DayMap: View {
    let day: TripDay
    let dayIndex: Int
    @Binding var focusedVisit: Visit?
    @State private var camera: MapCameraPosition = .automatic
    @Environment(\.dynamicTypeSize) private var typeSize

    private var tint: Color { TripStyle.day(dayIndex) }
    private var selected: Visit? {
        day.visits.first { $0.id == focusedVisit?.id && $0.coordinate != nil }
    }

    var body: some View {
        let pins = day.pins
        if pins.isEmpty {
            ContentUnavailableView("No mapped stops", systemImage: "map",
                                   description: Text("The schedule is available in Itinerary."))
        } else {
            GeometryReader { geometry in
                let sideBySide = geometry.size.width > 520 && geometry.size.width > geometry.size.height
                let layout = sideBySide ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
                layout {
                    map(pins)
                    if let visit = selected, let pin = pins.first(where: { $0.id == visit.coordinate }) {
                        // Keep the selected pin above the panel. A long group
                        // or large text scrolls independently of the map.
                        ViewThatFits(in: .vertical) {
                            placeCard(visit, pin: pin).fixedSize(horizontal: false, vertical: true)
                            ScrollView { placeCard(visit, pin: pin) }
                        }
                        .id(visit.id)
                        .frame(width: sideBySide ? min(350, geometry.size.width * 0.46) : nil)
                        .frame(maxHeight: sideBySide ? .infinity : geometry.size.height * 0.48)
                    }
                }
                .background(TripStyle.canvas)
            }
            .onChange(of: selected, initial: true) { _, visit in
                center(on: visit)
            }
        }
    }

    private func location(_ point: Coordinate) -> CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: point.latitude, longitude: point.longitude)
    }

    private func center(on visit: Visit?) {
        if let point = visit?.coordinate {
            camera = .region(MKCoordinateRegion(center: location(point),
                                                 latitudinalMeters: 950, longitudinalMeters: 950))
        } else {
            camera = .automatic
        }
    }

    private func map(_ pins: [MapPin]) -> some View {
        Map(position: $camera, interactionModes: [.pan, .zoom]) {
            ForEach(pins) { pin in
                let active = selected?.coordinate == pin.id
                let stop = pin.visits.first { $0.id == selected?.id } ?? pin.visits[0]
                Annotation(stop.labelEn ?? stop.en, coordinate: location(pin.id)) {
                    Button { focusedVisit = stop } label: {
                        StopBadge(visit: stop, number: day.number(for: stop), dayColor: tint)
                            .padding(3)
                            .background(TripStyle.surface, in: RoundedRectangle(cornerRadius: 10))
                            .overlay {
                                if active { RoundedRectangle(cornerRadius: 10).stroke(TripStyle.indigo, lineWidth: 3) }
                            }
                            .overlay(alignment: .topTrailing) {
                                if pin.visits.count > 1 {
                                    Text("×\(pin.visits.count)").font(.caption2.bold())
                                        .foregroundStyle(TripStyle.navy)
                                        .padding(.horizontal, 4).padding(.vertical, 2)
                                        .background(TripStyle.surface, in: Capsule())
                                        .offset(x: 7, y: -10)
                                }
                            }
                            .shadow(color: .black.opacity(0.22), radius: 3, y: 2)
                            .frame(minWidth: 44, minHeight: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text("\(stop.en) · \(stop.zh) · \(stop.displayTime)"))
                    .accessibilityValue(pin.visits.count > 1 ? "\(pin.visits.count) visits" : "")
                    .accessibilityAddTraits(active ? .isSelected : [])
                    .accessibilityHint("Show stop details and walking directions")
                }
                .annotationTitles(.hidden)
            }
        }
        .mapStyle(.standard(emphasis: .muted))
        .overlay(alignment: .topLeading) {
            // An ordered alternative to overlapping pins, including every
            // scheduled return to the same hotel or station.
            HStack(spacing: 8) {
                Menu {
                    ForEach(day.visits.filter { $0.coordinate != nil }) { visit in
                        Button {
                            if visit.id == selected?.id { center(on: visit) }
                            else { focusedVisit = visit }
                        } label: {
                            Text("\(visit.displayTime) · \(visit.en) · \(visit.zh)")
                            if visit.id == selected?.id { Image(systemName: "checkmark") }
                        }
                    }
                } label: {
                    Label("Stops", systemImage: "list.bullet")
                        .font(.subheadline.bold())
                        .padding(.horizontal, 13).frame(minHeight: 44)
                        .background(TripStyle.surface, in: Capsule())
                }
                Button {
                    focusedVisit = nil
                    camera = .automatic
                } label: {
                    Image(systemName: "arrow.up.left.and.arrow.down.right")
                        .font(.body.bold()).frame(width: 44, height: 44)
                        .background(TripStyle.surface, in: Circle())
                }
                .accessibilityLabel("Fit all stops")
            }
            .foregroundStyle(TripStyle.navy)
            .shadow(color: .black.opacity(0.16), radius: 5, y: 2)
            .padding(10)
        }
    }

    private func placeCard(_ visit: Visit, pin: MapPin) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 8) {
                NavigationLink {
                    VisitDetail(visit: visit)
                } label: {
                    HStack(spacing: 10) {
                        if !typeSize.isAccessibilitySize { PlaceThumbnail(visit: visit, width: 82) }
                        VStack(alignment: .leading, spacing: 3) {
                            Text(visit.labelEn ?? visit.en).font(.headline).foregroundStyle(TripStyle.navy)
                            Text(visit.labelZh ?? visit.zh).font(.subheadline).foregroundStyle(TripStyle.muted)
                            Text(visit.displayTime).font(.subheadline.bold()).monospacedDigit()
                                .foregroundStyle(TripStyle.indigo)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(TripStyle.muted)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Open full stop details")
                Button { focusedVisit = nil } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.title2).foregroundStyle(TripStyle.muted)
                        .frame(width: 44, height: 44)
                }
                .accessibilityLabel("Close place card")
            }

            if pin.visits.count > 1 {
                Divider()
                ForEach(pin.visits.filter { $0.id != visit.id }) { other in
                    Button { focusedVisit = other } label: {
                        HStack {
                            StopBadge(visit: other, number: day.number(for: other), dayColor: tint)
                            Text(other.displayTime).font(.subheadline.weight(.semibold)).monospacedDigit()
                            Text(other.en).font(.footnote).foregroundStyle(TripStyle.muted).lineLimit(2)
                        }
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("Show this visit at the same location")
                }
            }

            MapButtons(coordinate: pin.id)
        }
        .padding(12)
        .background(TripStyle.surface, in: RoundedRectangle(cornerRadius: 16))
        .padding(9)
    }
}
