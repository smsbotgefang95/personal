import SwiftUI

struct ProfileView: View {
    @Environment(HealthModel.self) private var model
    @State private var confirmErase = false

    var body: some View {
        let profile = model.profile
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 16) {
                        Image(systemName: "person.fill")
                            .font(.title2).foregroundStyle(.white).frame(width: 54, height: 54)
                            .background(.tide, in: Circle())
                        VStack(alignment: .leading, spacing: 5) {
                            Text(profile.name.isEmpty ? "My profile" : profile.name).font(.title2.bold())
                            Text(summary(profile)).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }.padding(.vertical, 6)
                    Button { model.sheet = .profile } label: {
                        Label("Edit health profile", systemImage: "pencil")
                    }.accessibilityIdentifier("editProfile")
                } footer: {
                    Text("Add personal details, goals and private medical notes. Every field is optional.")
                }

                if profile.stepGoal != nil || profile.sleepGoalMinutes != nil || profile.weightGoalKG != nil || !profile.goals.isEmpty {
                    Section("My goals") {
                        if let steps = profile.stepGoal {
                            LabeledContent("Daily steps", value: steps.formatted())
                        }
                        if let sleep = profile.sleepGoalMinutes {
                            LabeledContent("Sleep", value: "\(sleep / 60)h \(sleep % 60)m")
                        }
                        if let kg = profile.weightGoalKG {
                            LabeledContent("Weight") {
                                ReadingLabel(item: Reading(metric: .weight, date: .now, value: kg), pounds: profile.usePounds)
                            }
                        }
                        if !profile.goals.isEmpty { Text(profile.goals) }
                    }
                }

                if !model.demo {
                    Section {
                        NavigationLink { BackupView() } label: {
                            Label("Backup & recovery", systemImage: "lock.doc")
                        }.accessibilityIdentifier("backup-link")
                    }
                    Section("Data sources") {
                        Button { model.sheet = .access } label: {
                            HStack {
                                Label("Apple Health", systemImage: "heart.fill")
                                Spacer()
                                Text(model.useHealth ? "Review" : "Connect").foregroundStyle(.secondary)
                                Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(.secondary)
                            }
                        }
                        if model.useHealth {
                            Button { Task { await model.refresh() } } label: {
                                Label(model.busy ? "Refreshing…" : "Refresh readings", systemImage: "arrow.clockwise")
                            }.disabled(model.busy)
                        }
                    }
                    Section {
                        Toggle(isOn: Binding(get: { model.lockEnabled }, set: { value in
                            Task { await model.changeLock(to: value) }
                        })) {
                            Label("App lock", systemImage: "lock")
                        }.disabled(model.authenticating)
                    } header: {
                        Text("Privacy")
                    } footer: {
                        Text("Require Face ID, Touch ID or your device passcode when returning to My Health. Save changes before switching apps when the lock is on.")
                    }
                    Section {
                        Button("Erase local data", role: .destructive) { confirmErase = true }
                            .confirmationDialog("Erase your profile, manual entries, lab results and saved reports?", isPresented: $confirmErase,
                                                titleVisibility: .visible) {
                                Button("Erase local data", role: .destructive) { model.reset() }
                            } message: {
                                Text("This also clears this phone’s Daily history and drafts, and disconnects Apple Health. Apple Health records stay unchanged. This can’t be undone.")
                            }
                    } footer: {
                        Text("Your files are excluded from automatic iCloud backup. Manual encrypted backups are separate and survive erasing records here. Apple Health readings are held in memory. Daily history stays on this iPhone and is included in encrypted backups.")
                    }
                } else {
                    Text("In sample mode, changes disappear when you exit. Apple Health is off.")
                }
            }
            .navigationTitle("Profile")
        }
    }

    private func summary(_ profile: HealthProfile) -> String {
        var labels: [String] = []
        if let age = profile.age() { labels.append("Age \(age)") }
        if let height = profile.heightCM {
            labels.append(ProfileNumbers.heightText(height, pounds: profile.usePounds) + (profile.usePounds ? " in" : " cm"))
        }
        labels.append(profile.usePounds ? "Pounds" : "Kilograms")
        return labels.joined(separator: " · ")
    }
}

struct HealthAccessView: View {
    @Environment(HealthModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("Read only", systemImage: "lock.shield.fill").font(.headline)
                    Text("Choose individual categories on the Apple Health permission screen. My Health never changes your Apple Health records.")
                    Text("Readings from the last 365 days refresh when you open the app or pull down on Today. Review birth date, biological sex and height in Edit health profile before saving them.")
                }
                if model.useHealth {
                    Section {
                        ForEach(Metric.allCases.filter { $0 != .sleepScore }) { metric in
                            LabeledContent(metric.title, value: status(metric))
                        }
                    } header: {
                        Text("Available readings")
                    } footer: {
                        Text("No data can mean there are no records or access is limited. To change permissions, open Health, tap your profile picture and find My Health under Apps.")
                    }
                }
                Section {
                    if model.available {
                        Button(model.useHealth ? "Request any new categories" : "Continue to Apple Health") {
                            model.requestHealthAfterDismissal()
                        }.disabled(model.busy).accessibilityIdentifier("requestHealth")
                    } else {
                        Text("Health data isn’t available on this device. You can still enter readings manually.")
                    }
                    if model.useHealth {
                        Button("Disconnect Apple Health", role: .destructive) {
                            model.disconnect()
                            dismiss()
                        }
                    }
                } footer: {
                    Text(model.useHealth
                         ? "Disconnecting stops reads and clears imported readings here. Saved profile details and local entries remain. Manage sharing permissions in Health."
                         : "If you’ve already chosen permissions, My Health will check for readings without asking again. You can change access in the Health app.")
                }
            }
            .navigationTitle("Apple Health")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }

    private func status(_ metric: Metric) -> String {
        if model.busy { return "Checking…" }
        if model.snapshot.failed.contains(metric) { return "Couldn’t load" }
        if model.snapshot.readings.contains(where: { $0.metric == metric }) { return "Available" }
        return "No data"
    }
}
