import SwiftUI

extension Color {
    static let lagoon = Color(red: 0.015, green: 0.46, blue: 0.41)
    static let seaGlass = Color(red: 0.57, green: 0.96, blue: 0.82)
    static let labFlag = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 1, green: 0.71, blue: 0.37, alpha: 1)
            : UIColor(red: 0.62, green: 0.22, blue: 0.015, alpha: 1)
    })
}

extension ShapeStyle where Self == LinearGradient {
    static var tide: LinearGradient {
        LinearGradient(colors: [Color(red: 0.025, green: 0.25, blue: 0.28),
                                Color(red: 0, green: 0.43, blue: 0.4)],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

struct HealthMark: View {
    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 100, y: size.height / 100)
            var ribbon = Path()
            ribbon.move(to: CGPoint(x: 8, y: 49))
            ribbon.addCurve(to: CGPoint(x: 50, y: 21), control1: CGPoint(x: -5, y: 20), control2: CGPoint(x: 24, y: -1))
            ribbon.addCurve(to: CGPoint(x: 94, y: 40), control1: CGPoint(x: 72, y: -1), control2: CGPoint(x: 100, y: 16))
            ribbon.addCurve(to: CGPoint(x: 50, y: 91), control1: CGPoint(x: 91, y: 60), control2: CGPoint(x: 62, y: 83))
            ribbon.addCurve(to: CGPoint(x: 22, y: 67), control1: CGPoint(x: 41, y: 85), control2: CGPoint(x: 31, y: 76))
            let style = StrokeStyle(lineWidth: 10, lineCap: .round, lineJoin: .round)
            context.stroke(ribbon, with: .color(.white), style: style)
            var pulse = Path()
            pulse.addLines([CGPoint(x: 8, y: 49), CGPoint(x: 32, y: 49), CGPoint(x: 41, y: 34),
                            CGPoint(x: 54, y: 63), CGPoint(x: 63, y: 48), CGPoint(x: 72, y: 48)])
            context.stroke(pulse, with: .linearGradient(Gradient(colors: [.white, .seaGlass]),
                                                      startPoint: CGPoint(x: 8, y: 49),
                                                      endPoint: CGPoint(x: 55, y: 49)), style: style)
        }.aspectRatio(1, contentMode: .fit).accessibilityHidden(true)
    }
}

extension Metric {
    var title: String {
        switch self {
        case .weight: "Weight"
        case .bloodPressure: "Blood pressure"
        case .sleep: "Sleep"
        case .sleepScore: "Sleep score"
        case .steps: "Steps"
        case .exercise: "Exercise"
        case .restingHeartRate: "Resting heart rate"
        }
    }

    var icon: String {
        switch self {
        case .weight: "scalemass.fill"
        case .bloodPressure: "waveform.path.ecg"
        case .sleep: "moon.stars.fill"
        case .sleepScore: "bed.double.fill"
        case .steps: "shoeprints.fill"
        case .exercise: "figure.run"
        case .restingHeartRate: "heart.fill"
        }
    }

    var tint: Color {
        switch self {
        case .weight: Color(red: 0.07, green: 0.47, blue: 0.82)
        case .bloodPressure: Color(red: 0.86, green: 0.28, blue: 0.32)
        case .sleep: .indigo
        case .sleepScore: .purple
        case .steps: .lagoon
        case .exercise: Color(red: 0.9, green: 0.46, blue: 0.05)
        case .restingHeartRate: .pink
        }
    }

    var badge: some View {
        Image(systemName: icon)
            .font(.body.weight(.medium)).foregroundStyle(tint)
            .frame(width: 34, height: 34)
            .background(tint.opacity(0.12), in: Circle())
            .accessibilityHidden(true)
    }
}

struct ReadingLabel: View {
    let item: Reading
    let pounds: Bool

    var body: some View {
        let unit = item.metric.unit(pounds: pounds)
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(item.metric.display(item, pounds: pounds)).bold().monospacedDigit()
            if !unit.isEmpty {
                Text(unit).font(.caption).foregroundStyle(.secondary)
            }
        }.lineLimit(1).minimumScaleFactor(0.68)
    }
}

struct AddMenu: View {
    @Environment(HealthModel.self) var model
    var body: some View {
        Menu {
            ForEach(Metric.loggable) { metric in
                Button { model.sheet = .entry(metric, nil) } label: {
                    Label(metric.title, systemImage: metric.icon)
                }
                .accessibilityIdentifier("log-\(metric.id)")
            }
        } label: {
            Label("Add reading", systemImage: "plus")
                .font(.title3.weight(.semibold)).labelStyle(.iconOnly)
                .frame(width: 44, height: 44)
                .foregroundStyle(.white).background(Color.lagoon, in: Circle())
        }
        .accessibilityIdentifier("addReading")
    }
}
