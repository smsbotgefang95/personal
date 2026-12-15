import SwiftUI
import ImageIO

enum TripStyle {
    private static func rgb(_ value: Int) -> Color {
        Color(red: Double(value >> 16) / 255, green: Double(value >> 8 & 255) / 255,
              blue: Double(value & 255) / 255)
    }

    private static func adaptive(_ light: Int, _ dark: Int) -> Color {
        #if canImport(UIKit)
        Color(uiColor: UIColor { traits in
            UIColor(rgb(traits.userInterfaceStyle == .dark ? dark : light))
        })
        #else
        Color(nsColor: NSColor(name: nil) { appearance in
            NSColor(rgb(appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? dark : light))
        })
        #endif
    }

    static let canvas = adaptive(0xf7f8fa, 0x12151c)
    static let surface = adaptive(0xffffff, 0x202530)
    static let ink = adaptive(0x202124, 0xf6f7fc)
    static let muted = adaptive(0x536175, 0xb9c5da)
    static let indigo = adaptive(0x4f46e5, 0xafaaff)
    static let navy = adaptive(0x214976, 0xbcd9ff)
    static let mapFill = rgb(0x214976)
    static let mapTint = adaptive(0xedf3fa, 0x26354d)
    static let lavender = adaptive(0xf2eafa, 0x322841)
    static let plum = adaptive(0x382754, 0xf0e4ff)
    static let purple = adaptive(0x633799, 0xceb3ff)
    static let timeText = adaptive(0x393586, 0xdad9ff)
    static let timeFill = adaptive(0xececfd, 0x312f59)
    static let legFill = adaptive(0xedf1f5, 0x202935)
    static let line = adaptive(0xccd4df, 0x495567)
    static let header = LinearGradient(colors: [rgb(0x173a88), rgb(0x0f766e), rgb(0xa85512)],
                                       startPoint: .leading, endPoint: .trailing)

    // The colors follow the day order and place categories in traveling.html.
    private static let palette = [0x4f46e5, 0xea580c, 0x16a34a, 0x9333ea, 0x0891b2, 0xdb2777,
                                  0xa16207, 0x2563eb, 0xbe123c, 0x0f766e, 0x00558c, 0x475569]

    static func day(_ index: Int) -> Color { rgb(palette[index % palette.count]) }

    static func marker(_ kind: String) -> (symbol: String?, color: Color)? {
        switch kind {
        case "hotel": return ("bed.double.fill", rgb(0x80482e))
        case "airport": return ("airplane", rgb(0x08786b))
        case "rail": return ("tram.fill", rgb(0x172f50))
        case "restaurant": return (nil, rgb(0xa33d32))
        case "ferry": return ("ferry.fill", rgb(0x176379))
        case "bus": return ("bus.fill", rgb(0x946100))
        default: return nil
        }
    }
}

// The same apple outline used by the website's restaurant pins.
private struct RestaurantIcon: Shape {
    func path(in rect: CGRect) -> Path {
        func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + x * rect.width / 24, y: rect.minY + y * rect.height / 24)
        }
        var path = Path()
        path.move(to: point(12, 7))
        path.addCurve(to: point(4.9, 7.1), control1: point(10, 5.4), control2: point(6.8, 5.2))
        path.addCurve(to: point(9, 20), control1: point(1.8, 10.3), control2: point(5.2, 20))
        path.addCurve(to: point(12, 18.6), control1: point(10.2, 20), control2: point(11, 19.2))
        path.addCurve(to: point(15, 20), control1: point(13, 19.2), control2: point(13.8, 20))
        path.addCurve(to: point(19.1, 7.1), control1: point(18.8, 20), control2: point(22.2, 10.3))
        path.addCurve(to: point(12, 7), control1: point(17.2, 5.2), control2: point(14, 5.4))
        path.addCurve(to: point(16, 2), control1: point(12, 4.4), control2: point(13.5, 2.8))
        path.addCurve(to: point(12, 7), control1: point(15.9, 4.5), control2: point(14.5, 6.3))
        return path
    }
}

struct StopBadge: View {
    let visit: Visit
    let number: Int?
    let dayColor: Color

    var body: some View {
        Group {
            if let marker = TripStyle.marker(visit.kind) {
                HStack(spacing: 2) {
                    if let symbol = marker.symbol {
                        Image(systemName: symbol).font(.system(size: 13, weight: .semibold))
                    } else {
                        RestaurantIcon().stroke(lineWidth: 1.45).frame(width: 17, height: 17)
                    }
                    if let number { Text("\(number)") }
                }
                .padding(.horizontal, 2)
                .frame(width: number == nil ? 26 : 40, height: 26)
                .background(marker.color, in: RoundedRectangle(cornerRadius: 7))
            } else if let number {
                Text("\(number)").frame(width: 26, height: 26).background(dayColor, in: Circle())
            } else {
                Circle().strokeBorder(dayColor, lineWidth: 2).frame(width: 12, height: 12)
                    .frame(width: 26, height: 26).background(TripStyle.surface, in: Circle())
            }
        }
        .font(.system(size: 14, weight: .bold))
        .monospacedDigit()
        .minimumScaleFactor(0.7)
        .foregroundStyle(.white)
        .frame(width: 40, height: 28)
        .accessibilityHidden(true)
    }
}

extension PlacePhoto {
    // Decode only what a small screen needs. Reuse thumbnails while the trip
    // refreshes and let iOS evict them under memory pressure.
    private static let cache = NSCache<NSString, CGImage>()

    func image(maxPixels: Int) -> Image? {
        guard let url = imageURL else { return nil }
        let key = "\(url.lastPathComponent)-\(maxPixels)" as NSString
        if let cached = Self.cache.object(forKey: key) {
            return Image(decorative: cached, scale: 2)
        }
        let options = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                       kCGImageSourceCreateThumbnailWithTransform: true,
                       kCGImageSourceThumbnailMaxPixelSize: maxPixels] as CFDictionary
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options) else { return nil }
        Self.cache.setObject(image, forKey: key)
        return Image(decorative: image, scale: 2)
    }
}

struct PlaceThumbnail: View {
    let visit: Visit
    let width: CGFloat

    var body: some View {
        if let image = PlacePhoto.forVisit(visit)?.image(maxPixels: 300) {
            image.resizable().scaledToFill()
                .frame(width: width, height: width * 2 / 3)
                .clipShape(RoundedRectangle(cornerRadius: 9))
        }
    }
}

struct TripBanner<Accessory: View>: View {
    let title: String
    let symbol: String
    @ViewBuilder let accessory: () -> Accessory

    var body: some View {
        HStack(spacing: 8) {
            Label(title, systemImage: symbol)
                .font(.title3.bold())
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            accessory()
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 16).padding(.vertical, 5)
        .frame(minHeight: 54)
        .background { TripStyle.header }
    }
}

struct TripHeader: View {
    let trip: Trip
    @Binding var index: Int
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        VStack(spacing: 0) {
            TripBanner(title: trip.id == "italy-2027" ? "Trip to Italy" : trip.title, symbol: "airplane") {
                Menu {
                    Picker("Travel day", selection: $index) {
                        ForEach(trip.days.indices, id: \.self) { i in
                            let day = trip.days[i]
                            Text("\(day.dateLabel) · \(day.city.itineraryLabel)").tag(i)
                        }
                    }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "calendar")
                        if !typeSize.isAccessibilitySize {
                            Text(trip.dateRange).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        Image(systemName: "chevron.down").imageScale(.small)
                    }
                    .font(.footnote.bold())
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(.white.opacity(0.18), in: Capsule())
                    .overlay { Capsule().strokeBorder(.white.opacity(0.34)) }
                    .frame(minHeight: 44)
                    .contentShape(Capsule())
                }
                .menuIndicator(.hidden)
                .tint(.white)
                .accessibilityLabel("All days, \(trip.dateRange)")
                .accessibilityValue(trip.days[index].dateLabel)
            }

            ScrollViewReader { proxy in
                ScrollView(.horizontal) {
                    HStack(spacing: 5) {
                        ForEach(trip.days.indices, id: \.self) { i in
                            let day = trip.days[i]
                            Button { index = i } label: {
                                HStack(spacing: 6) {
                                    Circle().fill(TripStyle.day(i)).frame(width: 8, height: 8)
                                    Text(day.dateLabel).font(.subheadline.weight(i == index ? .bold : .medium))
                                }
                                .foregroundStyle(i == index ? TripStyle.ink : TripStyle.muted)
                                .padding(.horizontal, 11).padding(.vertical, 9)
                                .background(i == index ? TripStyle.timeFill : .clear, in: RoundedRectangle(cornerRadius: 10))
                                .overlay {
                                    if i == index {
                                        RoundedRectangle(cornerRadius: 10).strokeBorder(TripStyle.indigo.opacity(0.4))
                                    }
                                }
                                .frame(minHeight: 44)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Day \(i + 1), \(day.dateLabel), \(day.city.itineraryLabel)")
                            .accessibilityAddTraits(i == index ? .isSelected : [])
                            .id(i)
                        }
                    }
                    .padding(.horizontal, 10).padding(.vertical, 3)
                }
                .scrollIndicators(.hidden)
                .onAppear { proxy.scrollTo(index, anchor: .center) }
                .onChange(of: index) { _, value in
                    withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo(value, anchor: .center) }
                }
            }
            .background(TripStyle.surface)
            Divider()
        }
    }
}
