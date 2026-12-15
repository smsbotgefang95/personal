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

    static let canvas = adaptive(0xf5f8fa, 0x12151c)
    static let surface = adaptive(0xffffff, 0x202530)
    static let ink = adaptive(0x182d40, 0xf6f7fc)
    static let muted = adaptive(0x58697a, 0xb9c5da)
    static let indigo = adaptive(0x096b66, 0x86e2d1)
    static let navy = adaptive(0x214976, 0xbcd9ff)
    static let mapFill = rgb(0x214976)
    static let mapTint = adaptive(0xedf3fa, 0x26354d)
    static let lavender = adaptive(0xf2eafa, 0x322841)
    static let plum = adaptive(0x382754, 0xf0e4ff)
    static let purple = adaptive(0x633799, 0xceb3ff)
    static let timeText = adaptive(0x0a615c, 0xa3f2e9)
    static let timeFill = adaptive(0xe6f5f2, 0x153e39)
    static let legFill = adaptive(0xf4f7fa, 0x202935)
    static let line = adaptive(0xdce4ea, 0x495567)
    static let header = LinearGradient(colors: [rgb(0x173a88), rgb(0x0f766e), rgb(0xa85512)],
                                       startPoint: .leading, endPoint: .trailing)

    // The colors follow the day order and place categories in traveling.html.
    private static let palette = [0x4f46e5, 0xea580c, 0x16a34a, 0x9333ea, 0x0891b2, 0xdb2777,
                                  0xa16207, 0x2563eb, 0xbe123c, 0x0f766e, 0x00558c, 0x475569]

    static func day(_ index: Int) -> Color { rgb(palette[index % palette.count]) }

    static func marker(_ kind: String, dayColor: Color) -> Color {
        switch kind {
        case "hotel": return rgb(0xf53d93)
        case "airport": return rgb(0x1695ff)
        case "rail": return rgb(0x5655fa)
        case "restaurant": return rgb(0xff573c)
        case "ferry": return rgb(0x00bcaf)
        case "bus": return rgb(0x009fc4)
        case "sight": return rgb(0xffa000)
        default: return dayColor
        }
    }
}

struct StopBadge: View {
    let visit: Visit
    let number: Int?
    let dayColor: Color

    var body: some View {
        let kind = visit.iconKind
        HStack(spacing: 2) {
            Image("trip-" + kind).resizable().frame(width: 17, height: 17)
            if let number { Text(String(number)).font(.caption.bold()).minimumScaleFactor(0.7) }
        }
        .foregroundStyle(.white)
        .frame(width: number == nil ? 26 : 40, height: 26)
        .background(TripStyle.marker(kind, dayColor: dayColor), in: RoundedRectangle(cornerRadius: 7))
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
    let symbol: String?
    @ViewBuilder let accessory: () -> Accessory

    var body: some View {
        HStack(spacing: 8) {
            Group {
                if let symbol {
                    Label(title, systemImage: symbol)
                } else {
                    HStack(spacing: 8) {
                        HStack(spacing: 0) {
                            Color(red: 0.07, green: 0.51, blue: 0.39)
                            Color.white
                            Color(red: 0.83, green: 0.27, blue: 0.27)
                        }
                        .frame(width: 27, height: 18).clipShape(RoundedRectangle(cornerRadius: 3))
                        Text(title)
                    }
                }
            }
                .font(.title3.bold())
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            accessory()
        }
        .foregroundStyle(TripStyle.ink)
        .padding(.horizontal, 16).padding(.vertical, 5)
        .frame(minHeight: 54)
        .background(TripStyle.surface)
    }
}

struct TripHeader: View {
    let trip: Trip
    @Binding var index: Int
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        VStack(spacing: 0) {
            TripBanner(title: trip.id == "italy-2027" ? "Trip to Italy" : trip.title, symbol: nil) {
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
                    .background(TripStyle.legFill, in: RoundedRectangle(cornerRadius: 6))
                    .frame(minHeight: 44)
                    .contentShape(Capsule())
                }
                .menuIndicator(.hidden)
                .tint(TripStyle.ink)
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
                                .foregroundStyle(i == index ? TripStyle.timeText : TripStyle.muted)
                                .padding(.horizontal, 11).padding(.vertical, 9)
                                .background(i == index ? TripStyle.timeFill : .clear, in: RoundedRectangle(cornerRadius: 10))
                                .overlay {
                                    if i == index {
                                        HStack { TripStyle.indigo.frame(width: 3); Spacer() }.allowsHitTesting(false)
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
