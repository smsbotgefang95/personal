import SwiftUI

struct Dashboard: View {
    @AppStorage(LabChinese.preference) private var chinese = true
    let reviewLabs: () -> Void
    @Environment(HealthModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize
    private let order: [Metric] = [.weight, .bloodPressure, .steps, .exercise, .restingHeartRate, .sleepScore, .sleep]

    var body: some View {
        let sleep = model.readings(for: .sleep)
        let empty = model.readings.isEmpty
        let flagged = model.labSeries.filter { $0.latestAssessment.isFlagged }
        let items = empty ? Metric.loggable : order.filter { $0 != .sleep || sleep.isEmpty }
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    if !model.demo { PeriodHistoryCard() }
                    if !flagged.isEmpty {
                        Button(action: reviewLabs) {
                            HStack(spacing: 12) {
                                Image(systemName: "flag.fill").font(.title3)
                                    .foregroundStyle(Color.labFlag)
                                    .frame(width: 40, height: 40)
                                    .background(Color.labFlag.opacity(0.12), in: Circle())
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(flagged.count == 1 ? "1 lab result flagged" : "\(flagged.count) lab results flagged")
                                        .font(.headline)
                                    Text("Latest per test · " + flagged.map { chinese ? (LabChinese.names[$0.name] ?? $0.name) : $0.name }.joined(separator: ", "))
                                        .font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                                }
                                Spacer(minLength: 4)
                                Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(.secondary)
                            }
                            .padding().background(.background, in: .rect(cornerRadius: 20))
                        }.buttonStyle(.plain).accessibilityIdentifier("todayLabFlags")
                    }
                    if !sleep.isEmpty {
                        NavigationLink(value: Metric.sleep) {
                            SleepHighlight(readings: sleep, goal: model.profile.sleepGoalMinutes)
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("card-sleep")
                    } else if empty && !model.useHealth {
                        welcome
                    }
                    if !model.demo && (model.useHealth || !empty) {
                        syncInfo
                    }
                    if model.profile == HealthProfile() && !model.demo {
                        Button { model.sheet = .profile } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "person.crop.circle").font(.title)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text("Set up your profile").font(.headline)
                                    Text("Choose units and personal goals.").font(.subheadline).foregroundStyle(.secondary)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(.caption.bold())
                            }
                            .padding().background(.background, in: .rect(cornerRadius: 20))
                        }.buttonStyle(.plain).accessibilityIdentifier("setupProfile")
                    }
                    Text(empty ? "Log a reading" : "Latest readings")
                        .font(.title3.bold()).accessibilityAddTraits(.isHeader)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12),
                                             count: typeSize.isAccessibilitySize ? 1 : 2), spacing: 12) {
                        ForEach(items) { metric in
                            let latest = model.readings.first { $0.metric == metric }
                            if latest == nil && metric.canLog {
                                Button { model.sheet = .entry(metric, nil) } label: {
                                    MetricTile(metric: metric, item: nil, pounds: model.profile.usePounds)
                                }
                                .accessibilityIdentifier("add-\(metric.id)")
                            } else {
                                NavigationLink(value: metric) {
                                    MetricTile(metric: metric, item: latest, pounds: model.profile.usePounds)
                                }
                                .accessibilityIdentifier("card-\(metric.id)")
                            }
                        }
                    }.buttonStyle(.plain)
                    if model.canPreview {
                        Button("Explore sample data") { model.preview() }
                            .frame(maxWidth: .infinity).padding(.vertical, 8)
                            .accessibilityIdentifier("tryDemo")
                    }
                }
                .padding(.horizontal, 18).padding(.vertical, 12)
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationDestination(for: Metric.self) { MetricDetail(metric: $0) }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar(.hidden, for: .navigationBar)
            .refreshable { await model.refresh() }
        }
    }

    private var header: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(Date.now.formatted(.dateTime.weekday(.wide).month(.wide).day()).uppercased())
                    .font(.caption.bold()).tracking(1).foregroundStyle(.secondary)
                Text(model.profile.name.isEmpty ? "My Health" : "Hello, \(model.profile.name)")
                    .font(.largeTitle.bold()).lineLimit(2).minimumScaleFactor(0.75)
                    .accessibilityAddTraits(.isHeader)
            }
            Spacer()
            AddMenu()
        }
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 14) {
            HealthMark().frame(width: 46, height: 46)
            Text("Your day at a glance").font(.title2.bold())
            Text("Bring your sleep, activity and vital signs together. Choose what to share or add readings by hand.")
                .font(.subheadline).lineSpacing(3)
            Button { model.sheet = .access } label: {
                Label(model.busy ? "Checking Apple Health…" : "Connect Apple Health", systemImage: model.busy ? "hourglass" : "heart.fill")
                    .font(.headline).foregroundStyle(Color(red: 0, green: 0.29, blue: 0.27))
                    .padding(14).frame(maxWidth: .infinity)
                    .background(Color.seaGlass, in: Capsule())
            }
            .disabled(model.busy)
            .accessibilityIdentifier("setupHealth")
        }
        .padding(22).foregroundStyle(.white)
        .background(.tide, in: .rect(cornerRadius: 26))
    }

    private var syncInfo: some View {
        Button { model.sheet = .access } label: {
            HStack(spacing: 7) {
                if model.busy {
                    ProgressView().controlSize(.small)
                    Text("Checking Apple Health…")
                } else if !model.useHealth {
                    Label("Connect Apple Health", systemImage: "heart.fill")
                } else if !model.snapshot.failed.isEmpty {
                    Label("Some readings couldn’t load. Review access.", systemImage: "exclamationmark.circle")
                } else if model.snapshot.readings.isEmpty {
                    Label("No readings from Apple Health. Review access.", systemImage: "heart")
                } else if let date = model.lastRefresh {
                    Image(systemName: "heart.fill")
                    Text("Apple Health · Checked \(date.formatted(date: .omitted, time: .shortened))")
                }
                Spacer()
                Image(systemName: "chevron.right").font(.caption2.bold())
            }.font(.subheadline.weight(.medium)).contentShape(Rectangle())
        }
        .disabled(model.busy)
    }
}

private struct SleepHighlight: View {
    let readings: [Reading]
    let goal: Int?

    var body: some View {
        let latest = readings[0]
        let calendar = Calendar.current
        let lastDay = calendar.startOfDay(for: latest.date)
        let days = (-6...0).compactMap { calendar.date(byAdding: .day, value: $0, to: lastDay) }
        let scale = max(1, readings.prefix(7).map(\.value).max() ?? 1, Double(goal ?? 0))
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Label("Sleep", systemImage: "moon.stars.fill").foregroundStyle(Color.seaGlass)
                Spacer()
                Text(calendar.isDateInToday(latest.date) ? "Today" : latest.date.formatted(.dateTime.month().day().year()))
                Image(systemName: "chevron.right").font(.caption.bold())
            }.font(.subheadline.weight(.semibold))
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .bottom) { total(latest); Spacer(); goalLabel }
                VStack(alignment: .leading) { total(latest); goalLabel }
            }
            HStack(alignment: .bottom, spacing: 12) {
                ForEach(days, id: \.self) { day in
                    let sample = readings.prefix(7).first { calendar.isDate($0.date, inSameDayAs: day) }
                    let duration = sample?.value ?? 0
                    VStack(spacing: 8) {
                        ZStack(alignment: .bottom) {
                            Capsule().fill(.white.opacity(0.1)).frame(height: 56)
                            if sample != nil {
                                Capsule().fill(day == lastDay ? Color.seaGlass : Color.white.opacity(0.74))
                                    .frame(height: max(3, 56 * duration / scale))
                            }
                        }
                        .frame(maxWidth: 24)
                        Text(day.formatted(.dateTime.weekday(.abbreviated)))
                            .font(.caption2.bold()).lineLimit(1).minimumScaleFactor(0.6)
                    }.frame(maxWidth: .infinity)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(day.formatted(date: .abbreviated, time: .omitted))
                    .accessibilityValue(sample.map { Metric.sleep.display($0, pounds: false) } ?? "No reading")
                }
            }
        }
        .padding(20).foregroundStyle(.white)
        .background(.tide, in: .rect(cornerRadius: 26))
    }

    private func total(_ reading: Reading) -> some View {
        Text(Metric.sleep.display(reading, pounds: false))
            .font(.system(.largeTitle, design: .rounded, weight: .bold))
            .fixedSize()
    }

    @ViewBuilder private var goalLabel: some View {
        if let goal {
            Text("Goal \(goal / 60)h \(goal % 60)m").font(.subheadline.weight(.medium))
                .foregroundStyle(Color.seaGlass).fixedSize().padding(.bottom, 5)
        }
    }
}

private struct MetricTile: View {
    let metric: Metric
    let item: Reading?
    let pounds: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                metric.badge
                Spacer()
                Image(systemName: item == nil && metric.canLog ? "plus" : "chevron.right")
                    .font(.caption.weight(.bold)).foregroundStyle(.tertiary).accessibilityHidden(true)
            }
            Text(metric.title).font(.subheadline.weight(.medium))
                .lineLimit(1).minimumScaleFactor(0.75)
            if let item {
                ReadingLabel(item: item, pounds: pounds).font(.title2)
                Text(stamp(item)).font(.caption).foregroundStyle(.secondary)
            } else {
                Text(metric.canLog ? "Add reading" : "No data")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
        }
        .padding(15).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: .rect(cornerRadius: 20))
        .contentShape(Rectangle()).accessibilityElement(children: .combine)
    }

    private func stamp(_ reading: Reading) -> String {
        let calendar = Calendar.current
        if calendar.isDateInToday(reading.date) {
            if metric == .steps || metric == .exercise || metric == .sleepScore { return "Today" }
            return "Today, " + reading.date.formatted(date: .omitted, time: .shortened)
        }
        if calendar.isDateInYesterday(reading.date) { return "Yesterday" }
        return reading.date.formatted(date: .abbreviated, time: .omitted)
    }
}

private struct PeriodHistoryCard: View {
    @State private var periods: [[String]] = []
    @State private var failed = false

    var body: some View {
        VStack {
            if failed {
                Text("Couldn’t read period history.").foregroundStyle(.secondary)
            } else if let latest = periods.last?.first {
                NavigationLink {
                    List {
                        Section {
                            ForEach(periods.indices.reversed(), id: \.self) { index in
                                let days = periods[index]
                                DisclosureGroup {
                                    ForEach(days, id: \.self) { day in Text(day) }
                                } label: {
                                    VStack(alignment: .leading, spacing: 5) {
                                        Text(days[0]).font(.headline)
                                        Text("\(days.count) recorded days").foregroundStyle(.secondary)
                                    }
                                }
                            }
                        } header: {
                            Text("My Cycle · \(periods.count) periods")
                        } footer: {
                            Text("Dates are period starts. Expand each entry to see the recorded days. Predictions are excluded.")
                        }
                    }.navigationTitle("Period history")
                } label: {
                    HStack {
                        Image(systemName: "drop.fill").foregroundStyle(.pink)
                        VStack(alignment: .leading) {
                            Text("Period history").font(.headline)
                            Text("Latest recorded start · \(latest)").font(.subheadline).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(.secondary)
                    }.padding().background(.background, in: .rect(cornerRadius: 20))
                }.buttonStyle(.plain)
            }
        }.task {
            let url = HealthFile().directory.appending(path: "periods-v1.json")
            do {
                let records = try JSONDecoder().decode([[String]].self, from: Data(contentsOf: url))
                guard records.allSatisfy({ !$0.isEmpty }) else { failed = true; return }
                periods = records
            } catch CocoaError.fileReadNoSuchFile { periods = [] }
            catch { failed = true }
        }
    }
}
