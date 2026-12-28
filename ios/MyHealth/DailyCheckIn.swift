import SwiftUI

struct CheckInLink: Equatable {
    enum Source: String { case mood, late, skip, calendar }
    let date: String
    let source: Source
}

struct DailyCheckIn: View {
    let store: DailyStore
    let day: DailyDraft
    var first: CheckInLink.Source = .calendar
    @Environment(HealthModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize

    static let labels = [
        "workout": "Workout", "stretch": "Stretch", "footbath": "Foot bath", "massage": "Massage",
        "workoutNotes": "Workout reason", "sleepOnTime": "Sleep on time", "sleepTracked": "Sleep tracked",
        "wakeOnTime": "Get up on time", "sleepScore": "Sleep score", "minutesAwake": "Minutes awake",
        "lateSleepReason": "Late reason", "badMood": "Bad mood", "moodReason": "Mood note",
        "water": "Water total", "stopWaterTime": "Last drink", "nightUrination": "Nighttime trips"
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Daily check-in").font(.title2.bold())
                Text("Tap again to clear an answer. Save your changes before switching dates.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            // Preserve the full editor and bring the section that was tapped to the top.
            if first == .mood { mood }
            if first == .late { sleep.id("daily-sleep") }
            habits
            if first != .late { sleep.id("daily-sleep") }
            if first != .mood { mood }
            hydration
        }
    }

    private var habits: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Activity", systemImage: "figure.run").font(.headline)
            if let exercise = reading(.exercise) {
                Text("Exercise · \(Int(exercise.value.rounded())) min on your iPhone")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
            answer("workout", na: true)
            if day["workout"] == "No" || !day["workoutNotes"].isEmpty {
                reason("workoutNotes", options: ["Trip/Activity", "Forget", "Period", "Work"])
            }
            answer("stretch", na: true)
            answer("footbath", na: true)
            answer("massage", na: true)
            Divider()
            Button("Period · Mark all four N/A") {
                for key in ["workout", "stretch", "footbath", "massage"] { store.edit(key, "NA") }
            }.font(.subheadline.weight(.medium))
        }.dailyCard()
    }

    private var sleep: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Sleep", systemImage: "moon.stars.fill").font(.headline)
            if let sleep = reading(.sleep) {
                Text("Woke on this date · \(Metric.sleep.display(sleep, pounds: false)) asleep")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
            if model.useHealth && !model.demo {
                AppleSleepDetails(session: model.snapshot.sleepSessions
                    .filter { DailyDate.day($0.wake) == day.date }
                    .max { $0.asleepSeconds < $1.asleepSeconds })
                Divider()
            }
            answer("sleepOnTime", na: true)
            if day["sleepOnTime"] == "No" || !day["lateSleepReason"].isEmpty {
                reason("lateSleepReason", options: ["Trip/Activity", "Buy stuff", "Help family and friends",
                                                   "Talk to family and friends", "Watch YouTube", "Work"])
            }
            answer("wakeOnTime")
            answer("sleepTracked")
            Divider()
            number("sleepScore", suffix: "/100")
            if let saved = reading(.sleepScore), model.isManual(saved),
               day["sleepScore"] != String(Int(saved.value)) {
                Button("Use my private score of \(Int(saved.value)) for this date") {
                    store.edit("sleepScore", String(Int(saved.value)))
                }.font(.footnote.weight(.medium))
                Text("Saving adds this score to your check-in.").font(.caption).foregroundStyle(.secondary)
            }
            number("minutesAwake", suffix: "min")
            Text("Minutes awake means time between waking and getting up.")
                .font(.caption).foregroundStyle(.secondary)
        }.dailyCard()
    }

    private var mood: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Mood", systemImage: "face.smiling").font(.headline)
            answer("badMood")
            if day["badMood"] == "Yes" || !day["moodReason"].isEmpty {
                TextField("Reason (optional)", text: field("moodReason"))
                    .textFieldStyle(.roundedBorder).accessibilityIdentifier("daily-moodReason")
            }
        }.dailyCard()
    }

    private var hydration: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Hydration summary", systemImage: "drop").font(.headline)
            number("nightUrination", suffix: "trips")
            Text("Each urine entry counts as one trip. Entries before 6 am count toward the previous day.")
                .font(.footnote).foregroundStyle(.secondary)
            HStack {
                Text("Last drink")
                Spacer()
                if day["stopWaterTime"].isEmpty {
                    Button("Set time") { store.edit("stopWaterTime", DailyDate.time(.now)) }
                } else {
                    DatePicker("Last drink", selection: Binding(get: {
                        DailyDate.date("2000-01-01", time: day["stopWaterTime"]) ?? .now
                    }, set: { store.edit("stopWaterTime", DailyDate.time($0)) }), displayedComponents: .hourAndMinute)
                        .labelsHidden()
                    Button { store.edit("stopWaterTime", "") } label: {
                        Label("Clear time", systemImage: "xmark.circle.fill").labelStyle(.iconOnly)
                    }
                }
            }
            number("water", suffix: "mL")
            Text("Logged drinks already update the total. Only adjust it here to correct the full day’s amount.")
                .font(.caption).foregroundStyle(.secondary)
        }.dailyCard()
    }

    private func field(_ key: String) -> Binding<String> {
        Binding(get: { store.draft?[key] ?? "" }, set: { store.edit(key, $0) })
    }

    private func reading(_ metric: Metric) -> Reading? {
        model.readings(for: metric).first { DailyDate.day($0.date) == day.date }
    }

    private func number(_ key: String, suffix: String) -> some View {
        let title = Self.labels[key] ?? key
        return LabeledContent(title) {
            TextField("—", text: field(key)).keyboardType(.numberPad)
                .textFieldStyle(.roundedBorder).multilineTextAlignment(.trailing)
                .monospacedDigit().frame(maxWidth: 88)
                .accessibilityLabel(title).accessibilityIdentifier("daily-\(key)")
            Text(suffix).fixedSize().foregroundStyle(.secondary)
        }
    }

    private func reason(_ key: String, options: [String]) -> some View {
        let all = options.contains(day[key]) || day[key].isEmpty ? options : options + [day[key]]
        return Picker(Self.labels[key] ?? key, selection: field(key)) {
            Text("No reason").tag("")
            ForEach(all, id: \.self) { Text($0) }
        }.pickerStyle(.menu).accessibilityIdentifier("daily-\(key)")
    }

    private func answer(_ key: String, na: Bool = false) -> some View {
        let title = Self.labels[key] ?? key
        let choices = na ? ["Yes", "No", "NA"] : ["Yes", "No"]
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(spacing: 6))
        return layout {
            Text(title).font(.subheadline.weight(.medium)).frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 4) {
                ForEach(choices, id: \.self) { value in
                    let selected = day[key] == value
                    let option = value == "NA" ? "N/A" : value
                    Button { store.edit(key, selected ? "" : value) } label: {
                        Text(option).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.75)
                            .frame(minWidth: 46, minHeight: 40).padding(.horizontal, 2)
                            .foregroundStyle(selected ? Color.white : Color.primary)
                            .background(selected ? Color.lagoon : Color.secondary.opacity(0.1), in: .rect(cornerRadius: 12))
                    }.buttonStyle(.plain)
                    .accessibilityLabel("\(title), \(option)")
                    .accessibilityAddTraits(selected ? .isSelected : [])
                    .accessibilityIdentifier("daily-\(key)-\(value)")
                }
            }
        }
    }
}

private struct AppleSleepDetails: View {
    let session: SleepSession?
    @AppStorage("sleep.compareSchedule") private var compare = false
    @AppStorage("sleep.bedMinute") private var bed = 23 * 60
    @AppStorage("sleep.wakeMinute") private var wake = 7 * 60

    private func clock(_ minute: Binding<Int>) -> Binding<Date> {
        Binding(get: {
            Calendar.current.date(bySettingHour: minute.wrappedValue / 60,
                                  minute: minute.wrappedValue % 60, second: 0, of: .now) ?? .now
        }, set: { date in
            minute.wrappedValue = Calendar.current.component(.hour, from: date) * 60
                + Calendar.current.component(.minute, from: date)
        })
    }

    private func timing(_ label: String, _ date: Date, target: Int) -> some View {
        LabeledContent(label) {
            VStack(alignment: .trailing) {
                Text(date, format: .dateTime.month().day().hour().minute())
                if compare {
                    Text(SleepSession.onTime(date, target: target) ? "On time" : "Late")
                        .font(.caption.bold())
                }
            }
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Apple Health · Longest sleep").font(.subheadline.bold())
            if let session {
                timing("Fell asleep", session.onset, target: bed)
                timing("Woke up", session.wake, target: wake)
                let minutes = Int((session.asleepSeconds / 60).rounded())
                LabeledContent("Time asleep", value: "\(minutes / 60) hr \(minutes % 60) min")
                let awake = session.awakeSeconds
                LabeledContent("Nighttime awake", value: awake == 0 ? "None recorded" :
                    (awake < 60 ? "<1 min" : "\(Int((awake / 60).rounded())) min"))
                Text("Only recorded awakenings during this sleep count. Minutes awake below starts after waking up.")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                Text("No sleep stages available for this wake date.").foregroundStyle(.secondary)
            }
            Toggle("Compare with my schedule", isOn: $compare)
            if compare {
                DatePicker("Asleep by", selection: clock($bed), displayedComponents: .hourAndMinute)
                DatePicker("Wake by", selection: clock($wake), displayedComponents: .hourAndMinute)
                Text("These comparisons stay on your iPhone. Waking up and getting out of bed can differ. Your check-in answers stay manual.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .font(.subheadline)
    }
}
