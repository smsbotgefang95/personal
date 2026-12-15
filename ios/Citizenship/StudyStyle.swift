import SwiftUI

extension Color {
    private static func adaptive(_ light: Int, _ dark: Int) -> Color {
        Color(uiColor: UIColor { traits in
            let rgb = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
                           blue: CGFloat(rgb & 255) / 255, alpha: 1)
        })
    }
    static let ink = adaptive(0x132F44, 0xEDF7FA)
    static let paper = adaptive(0xF2F7F6, 0x0D171E)
    static let card = adaptive(0xFFFFFF, 0x192932)
    static let ocean = adaptive(0x006F68, 0x63DFCA)
    static let sun = adaptive(0xF5B847, 0xFAD073)
    static let deepSea = LinearGradient(colors: [Color(red: 0.045, green: 0.20, blue: 0.32),
                                                Color(red: 0, green: 0.45, blue: 0.43)],
                                        startPoint: .topLeading, endPoint: .bottomTrailing)
}

extension View {
    func studyCard() -> some View {
        padding(17)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.card, in: RoundedRectangle(cornerRadius: 19))
            .shadow(color: .black.opacity(0.035), radius: 6, y: 3)
    }

    func studyCanvas() -> some View {
        frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.paper.ignoresSafeArea())
    }
}

extension StudyStatus {
    var name: String {
        switch self {
        case .tolearn: return "To learn"
        case .learning: return "Learning"
        case .review: return "Review"
        case .learned: return "Learned"
        }
    }

    var icon: String {
        switch self {
        case .tolearn: return "circle.dashed"
        case .learning: return "circle.lefthalf.filled"
        case .review: return "arrow.counterclockwise.circle.fill"
        case .learned: return "checkmark.circle.fill"
        }
    }

    var tint: Color {
        switch self {
        case .tolearn: return .secondary
        case .learning: return .blue
        case .review: return .orange
        case .learned: return .ocean
        }
    }
}

extension StudyFilter {
    var name: String {
        switch self {
        case .all: return "All"
        case .automatic: return "Auto"
        case .marked(let status): return status.name
        }
    }
}

struct StatusFilters<Item>: View {
    @Binding var selection: StudyFilter
    let groups: StudyGroups<Item>
    @ScaledMetric(relativeTo: .subheadline) private var minimumWidth: CGFloat = 101

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: minimumWidth), spacing: 8)], spacing: 8) {
            ForEach(StudyFilter.allCases, id: \.self) { filter in
                chip(filter, groups[filter].count)
            }
        }.padding(.horizontal)
    }

    private func chip(_ status: StudyFilter, _ count: Int) -> some View {
        let selected = selection == status
        return Button { selection = status } label: {
            HStack(spacing: 6) {
                Text(status.name).fontWeight(.semibold)
                Text("\(count)").monospacedDigit().opacity(0.8)
            }
            .font(.subheadline)
            .foregroundStyle(selected ? Color.card : Color.ink)
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(selected ? Color.ocean : Color.card, in: Capsule())
        }
        .accessibilityLabel(status.name)
        .accessibilityValue("\(count)")
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

struct SpeakButton: View {
    @Environment(StudyPlayer.self) private var player
    let text: String
    var language = "en-US"
    var body: some View {
        Button {
            if player.preview == text { player.stopPreview() }
            else { player.say(text, language: language) }
        } label: {
            Image(systemName: player.preview == text ? "stop.fill" : "speaker.wave.2.fill")
                .font(.body).foregroundStyle(Color.ocean)
                .frame(width: 36, height: 36)
                .background(Color.ocean.opacity(0.09), in: Circle())
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(player.preview == text ? "Stop speaking" : "Listen to \(text)")
    }
}

struct StatusChoices: View {
    let current: StudyStatus?
    let select: (StudyStatus) -> Void

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 9) {
            ForEach(StudyStatus.allCases, id: \.self) { status in
                Button { select(status) } label: {
                    Label(status.name, systemImage: status.icon)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(status == current ? Color.card : Color.ink)
                        .padding(.horizontal, 4)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(status == current ? Color.ocean : Color.card,
                                    in: RoundedRectangle(cornerRadius: 13))
                }
                .accessibilityAddTraits(status == current ? .isSelected : [])
            }
        }
    }
}

enum StudyLinks {
    static let updates = URL(string: "https://www.uscis.gov/citizenship/testupdates")!
    static let site = URL(string: "https://personal.homehomehooray.com/citizenship-interview-prep.html")!
}
