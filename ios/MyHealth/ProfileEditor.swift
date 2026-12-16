import SwiftUI

struct ProfileEditor: View {
    let snapshot: HealthSnapshot
    let onSave: (HealthProfile) -> Bool
    private let original: HealthProfile
    @State private var draft: HealthProfile
    @State private var numbers: ProfileNumbers
    @State private var choosingBirthday = false
    @State private var confirmDiscard = false
    @State private var saveFailed = false
    @Environment(\.dismiss) private var dismiss

    init(profile: HealthProfile, snapshot: HealthSnapshot, onSave: @escaping (HealthProfile) -> Bool) {
        self.snapshot = snapshot
        self.onSave = onSave
        original = profile
        _draft = State(initialValue: profile)
        _numbers = State(initialValue: ProfileNumbers(profile))
    }

    private var changed: Bool {
        original != draft || numbers != ProfileNumbers(original)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Preferred name", text: $draft.name)
                        .textInputAutocapitalization(.words)
                        .accessibilityIdentifier("profileName")
                    Picker("Units", selection: Binding(get: { draft.usePounds }, set: switchUnits)) {
                        Text("lb, in").tag(true)
                        Text("kg, cm").tag(false)
                    }
                    .disabled(numbers.measurementError != nil)
                } footer: {
                    Text("All fields are optional. Your profile stays on this iPhone.")
                }
                healthSuggestions
                basics
                goals
                notes
            }
            .autocorrectionDisabled()
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("Health profile")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        if changed { confirmDiscard = true } else { dismiss() }
                    }
                    .confirmationDialog("Discard your changes?", isPresented: $confirmDiscard, titleVisibility: .visible) {
                        Button("Discard changes", role: .destructive) { dismiss() }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", action: save)
                        .disabled(numbers.measurementError != nil || numbers.goalError != nil)
                        .accessibilityIdentifier("Save")
                }
            }
            .safeAreaInset(edge: .bottom) {
                if let error = numbers.measurementError ?? numbers.goalError ?? (saveFailed ? "Couldn’t save this profile. Your edits are still here. Try saving again." : nil) {
                    Label(error, systemImage: "exclamationmark.triangle.fill")
                        .font(.callout).padding().frame(maxWidth: .infinity)
                        .foregroundStyle(.red)
                        .background(.regularMaterial)
                }
            }
            .sheet(isPresented: $choosingBirthday) {
                BirthdayPicker(selected: draft.birthDate ?? Date()) { draft.birthDate = $0 }
            }
        }
        .interactiveDismissDisabled(changed)
    }

    private var basics: some View {
        Section("About you") {
            Button { choosingBirthday = true } label: {
                LabeledContent("Date of birth") {
                    if let date = draft.birthDate { Text(date, style: .date) }
                    else { Text("Add") }
                }
            }
            if let age = draft.age() {
                HStack {
                    Text("Age \(age)").foregroundStyle(.secondary)
                    Spacer()
                    Button("Clear date") { draft.birthday = nil }
                }.font(.subheadline)
            }
            Picker("Biological sex", selection: $draft.biologicalSex) {
                Text("Unspecified").tag("")
                ForEach(["Female", "Male", "Other"], id: \.self) { Text($0).tag($0) }
            }
            LabeledContent("Gender") {
                TextField("Optional", text: $draft.gender).multilineTextAlignment(.trailing)
                    .accessibilityLabel("Gender")
            }
            numberRow("Height", text: $numbers.height, unit: draft.usePounds ? "in" : "cm")
        }
    }

    private var goals: some View {
        Section {
            numberRow("Daily steps", text: $numbers.steps, unit: "steps", decimal: false)
            LabeledContent("Nightly sleep") {
                numberField("Hours", text: $numbers.hours, unit: "h", decimal: false)
                numberField("Minutes", text: $numbers.minutes, unit: "min", decimal: false)
            }
            numberRow("Target weight", text: $numbers.weight, unit: draft.usePounds ? "lb" : "kg")
            noteField("Personal goals", text: $draft.goals)
            noteField("Targets from your clinician", text: $draft.clinicianTargets)
        } header: {
            Text("Your goals")
        } footer: {
            Text("Clear a goal to remove it. These are targets you choose.")
        }
    }

    private var notes: some View {
        Section("Private notes") {
            DisclosureGroup("Medical history") {
                noteField("Health conditions", text: $draft.conditions)
                noteField("Family history", text: $draft.familyHistory)
                noteField("Medications and supplements", text: $draft.medications)
                noteField("Allergies", text: $draft.allergies)
                noteField("Surgeries", text: $draft.surgeries)
            }
            DisclosureGroup("Background and habits") {
                noteField("Ethnicity", text: $draft.ethnicity)
                noteField("Smoking and tobacco", text: $draft.smoking)
                noteField("Alcohol", text: $draft.alcohol)
            }
        }
    }

    private func noteField(_ title: String, text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.subheadline.weight(.medium))
            TextField("Add a note", text: text, axis: .vertical)
                .accessibilityLabel(title)
        }
    }

    private func numberRow(_ title: String, text: Binding<String>, unit: String, decimal: Bool = true) -> some View {
        LabeledContent(title) { numberField(title, text: text, unit: unit, decimal: decimal) }
    }

    private func numberField(_ title: String, text: Binding<String>, unit: String, decimal: Bool) -> some View {
        HStack(spacing: 4) {
            TextField("—", text: text).keyboardType(decimal ? .decimalPad : .numberPad)
                .multilineTextAlignment(.trailing).monospacedDigit()
                .frame(minWidth: 32, maxWidth: decimal || unit == "steps" ? 110 : 45)
                .accessibilityLabel("\(title), \(unit)")
            Text(unit).foregroundStyle(.secondary).fixedSize()
        }
    }

    @ViewBuilder private var healthSuggestions: some View {
        let birthday = HealthProfile(birthday: snapshot.birthday).birthDate
        let sex = snapshot.biologicalSex
        let height = snapshot.heightCM
        if birthday != nil || sex != nil || height != nil {
            Section {
                if let birthday, birthday <= Date() {
                    suggestion("Date of birth", birthday.formatted(date: .abbreviated, time: .omitted),
                               matches: draft.birthDate == birthday) { draft.birthDate = birthday }
                }
                if let sex {
                    suggestion("Biological sex", sex, matches: draft.biologicalSex == sex) { draft.biologicalSex = sex }
                }
                if let height, height.isFinite, height > 0 {
                    let proposed = ProfileNumbers.heightText(height, pounds: draft.usePounds)
                    suggestion("Height", proposed + (draft.usePounds ? " in" : " cm"), matches: numbers.height == proposed) {
                        draft.heightCM = height
                        numbers.height = proposed
                    }
                }
            } header: {
                Label("From Apple Health", systemImage: "heart.fill")
            } footer: {
                Text("Tap a value to use it in your draft. Saving won’t change Apple Health.")
            }
        }
    }

    private func suggestion(_ title: String, _ value: String, matches: Bool, apply: @escaping () -> Void) -> some View {
        Button(action: apply) {
            LabeledContent(title) {
                Label(value, systemImage: matches ? "checkmark.circle.fill" : "plus.circle")
            }
        }
        .accessibilityHint(matches ? "Already in your profile" : "Use in profile")
        .disabled(matches)
    }

    private func switchUnits(_ pounds: Bool) {
        numbers.switchUnits(to: pounds, profile: &draft)
    }

    private func save() {
        guard numbers.measurementError == nil, numbers.goalError == nil else { return }
        var profile = draft
        profile.name = profile.name.trimmingCharacters(in: .whitespacesAndNewlines)
        numbers.applyMeasurements(to: &profile)
        profile.stepGoal = numbers.stepGoal
        profile.sleepGoalMinutes = numbers.sleepMinutes
        if onSave(profile) { dismiss() } else { saveFailed = true }
    }
}

private struct BirthdayPicker: View {
    @State var selected: Date
    let apply: (Date) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            DatePicker("Date of birth", selection: $selected, in: ...Date(), displayedComponents: .date)
                .datePickerStyle(.wheel).labelsHidden()
                .navigationTitle("Date of birth").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) { Button("Set") { apply(selected); dismiss() } }
                }
        }
        .presentationDetents([.medium, .large])
    }
}
