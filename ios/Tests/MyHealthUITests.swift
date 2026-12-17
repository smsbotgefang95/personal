import XCTest

@MainActor
final class MyHealthUITests: XCTestCase {
    private func launch(demo: Bool = false) -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchEnvironment["MYHEALTH_TEST_ID"] = UUID().uuidString
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        if demo { app.launchArguments.append("--demo") }
        app.launch()
        return app
    }

    #if !targetEnvironment(simulator)
    func testAutomaticBackup() throws {
        let env = ProcessInfo.processInfo.environment
        guard env["AUTOMATIC_AUDIT"] == "verify" else { throw XCTSkip("No automatic backup audit requested") }
        continueAfterFailure = false
        let app = XCUIApplication()
        func audit(manual: Bool = false) throws -> String {
            app.launch()
            let tabs = app.tabBars.buttons.matching(identifier: "Profile")
            XCTAssertTrue(tabs.firstMatch.waitForExistence(timeout: 30))
            let deadline = Date().addingTimeInterval(25)
            while !tabs.allElementsBoundByIndex.contains(where: { $0.isHittable }) && Date() < deadline {
                RunLoop.current.run(until: Date().addingTimeInterval(0.4))
            }
            try XCTUnwrap(tabs.allElementsBoundByIndex.first(where: { $0.isHittable })).tap()
            let link = app.buttons["backup-link"].firstMatch
            XCTAssertTrue(link.waitForExistence(timeout: 15))
            link.tap()
            let status = app.staticTexts["automatic-status"].firstMatch
            XCTAssertTrue(status.waitForExistence(timeout: 10))
            let ready = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label == 'Up to date'"), object: status)
            XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 25), .completed, status.label)
            let verify = app.buttons[manual ? "backup-check" : "automatic-verify"].firstMatch
            if !verify.isHittable { app.swipeUp() }
            verify.tap()
            let result = app.staticTexts["backup-verified"].firstMatch
            XCTAssertTrue(result.waitForExistence(timeout: 20))
            let digest = app.staticTexts["backup-checksum"].firstMatch.label
            XCTAssertEqual(digest.count, 64)
            let comparison = app.staticTexts["backup-comparison"].firstMatch.label
            print("Backup audit comparison " + comparison)
            if manual { return digest }
            XCTAssertTrue(comparison.contains("match"))
            if let expected = env["AUTOMATIC_SHA256"] { XCTAssertEqual(digest, expected) }
            print("Backup audit automatic " + result.label.replacingOccurrences(of: "\n", with: " ") + " SHA256 " + digest)
            return digest
        }
        let first = try audit()
        app.terminate()
        let second = try audit()
        XCTAssertEqual(first, second, "Unchanged records should reuse their verified snapshot")
        if let manual = env["MANUAL_SHA256"] {
            app.terminate()
            let prior = try audit(manual: true)
            XCTAssertEqual(prior, manual)
            print("Backup audit matched previous manual file")
        }
    }

    func testEncryptedBackup() throws {
        let env = ProcessInfo.processInfo.environment
        guard env["BACKUP_AUDIT"] == "verify" else { throw XCTSkip("No recovery audit requested") }
        continueAfterFailure = false
        let app = XCUIApplication()
        func openBackup() throws {
            app.launch()
            let tabs = app.tabBars.buttons.matching(identifier: "Profile")
            XCTAssertTrue(tabs.firstMatch.waitForExistence(timeout: 30))
            let deadline = Date().addingTimeInterval(25)
            while !tabs.allElementsBoundByIndex.contains(where: { $0.isHittable }) && Date() < deadline {
                RunLoop.current.run(until: Date().addingTimeInterval(0.4))
            }
            try XCTUnwrap(tabs.allElementsBoundByIndex.first(where: { $0.isHittable })).tap()
            let link = app.buttons["backup-link"].firstMatch
            XCTAssertTrue(link.waitForExistence(timeout: 15))
            link.tap()
        }
        try openBackup()
        let verified = app.staticTexts["backup-verified"].firstMatch
        let checksum = app.staticTexts["backup-checksum"].firstMatch
        func check(_ action: String) throws {
            let button = app.buttons[action].firstMatch
            XCTAssertTrue(button.waitForExistence(timeout: 10))
            if !button.isHittable { app.swipeUp() }
            button.tap()
            if !verified.waitForExistence(timeout: 15) {
                let error = app.staticTexts["backup-error"].firstMatch
                XCTFail(error.exists ? error.label : "No backup preview")
                return
            }
            XCTAssertEqual(checksum.label.count, 64)
            print("Backup audit " + verified.label.replacingOccurrences(of: "\n", with: " ") + " SHA256 " + checksum.label)
        }
        try check(env["BACKUP_CREATE"] == "yes" ? "backup-create" : "backup-check")
        let digest = checksum.label
        if let expected = env["BACKUP_EXPECTED_SHA256"] { XCTAssertEqual(digest, expected) }
        app.terminate()
        try openBackup()
        try check("backup-check")
        XCTAssertEqual(digest, checksum.label)
        if let expected = env["BACKUP_MAC_FINGERPRINT"] {
            let recipient = app.staticTexts["backup-pair-id"].firstMatch
            XCTAssertEqual(recipient.label, expected)
            app.buttons["backup-pair"].firstMatch.tap()
            XCTAssertTrue(app.staticTexts["backup-paired"].firstMatch.waitForExistence(timeout: 10))
            print("Backup audit verified Mac recipient and prepared encrypted key")
        }
    }

    // Optional read-only acceptance check. Supply independently measured summaries in
    // the test runner's environment. Never supply credentials or create test entries.
    func testConnectedTrendsReadOnly() throws {
        let env = ProcessInfo.processInfo.environment
        let keys = ["SLEEP", "AWAKE", "WATER", "NIGHT", "PAIRED"]
        try XCTSkipUnless(keys.allSatisfy { env["KPI_EXPECT_" + $0]?.isEmpty == false })
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let daily = app.tabBars.buttons["Daily"]
        XCTAssertTrue(daily.waitForExistence(timeout: 30))
        daily.tap()
        let trends = app.buttons["daily-trends"]
        XCTAssertTrue(trends.waitForExistence(timeout: 20))
        trends.tap()
        func verify(_ key: String, id: String) {
            let item = app.staticTexts[id].firstMatch
            XCTAssertTrue(item.waitForExistence(timeout: 60))
            XCTAssertTrue(item.label.contains(env["KPI_EXPECT_" + key]!))
            print("Verified live Trends " + key)
        }
        verify("SLEEP", id: "trend-summary-Weekly sleep score")
        verify("AWAKE", id: "trend-summary-Weekly minutes awake")
        app.segmentedControls.buttons["Hydration"].tap()
        verify("WATER", id: "trend-summary-Daily water")
        app.switches["trends-paired"].firstMatch.tap()
        verify("PAIRED", id: "trend-paired-count")
        app.segmentedControls.buttons["Night"].tap()
        verify("NIGHT", id: "trend-summary-Nighttime bathroom trips")
        app.buttons["trends-range"].tap()
        app.buttons["30 days"].firstMatch.tap()
        app.segmentedControls.buttons["Sleep"].tap()
        XCTAssertTrue(app.staticTexts["trend-summary-Daily sleep score"].waitForExistence(timeout: 8))
    }
    func testConnectedHabitsReadOnly() throws {
        let env = ProcessInfo.processInfo.environment
        let keys = ["workout", "stretch", "footbath", "massage"]
        let checks = keys + ["month", "previous", "all"]
        try XCTSkipUnless(checks.allSatisfy { env["KPI_EXPECT_" + $0]?.isEmpty == false })
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let daily = app.tabBars.buttons["Daily"]
        XCTAssertTrue(daily.waitForExistence(timeout: 30))
        daily.tap()
        let trends = app.buttons["daily-trends"]
        XCTAssertTrue(trends.waitForExistence(timeout: 25))
        trends.tap()
        let habits = app.segmentedControls.buttons["Habits"]
        XCTAssertTrue(habits.waitForExistence(timeout: 10))
        habits.tap()
        for key in keys {
            let button = app.buttons["habit-" + key]
            XCTAssertTrue(button.waitForExistence(timeout: 60))
            XCTAssertEqual(button.value as? String, env["KPI_EXPECT_" + key])
            button.tap()
            XCTAssertTrue(app.staticTexts["habit-week-summary"].waitForExistence(timeout: 8))
            print("Verified habit " + key)
        }
        app.buttons["trends-calendar"].tap()
        let month = app.staticTexts["completion-month"]
        XCTAssertTrue(month.waitForExistence(timeout: 10))
        XCTAssertEqual(month.label, env["KPI_EXPECT_month"])
        XCTAssertEqual(app.staticTexts["completion-all"].label, env["KPI_EXPECT_all"])
        XCTAssertTrue(app.staticTexts["completion-missing"].exists)
        app.buttons["Previous month"].tap()
        XCTAssertTrue(month.wait(for: \.label, toEqual: env["KPI_EXPECT_previous"]!, timeout: 5))
        app.buttons["Next month"].tap()
        XCTAssertTrue(month.wait(for: \.label, toEqual: env["KPI_EXPECT_month"]!, timeout: 5))
        print("Verified monthly and cumulative completion figures")
        app.buttons["trends-calendar"].tap()
        XCTAssertTrue(habits.waitForExistence(timeout: 5))
    }
    func testConnectedMoodReadOnly() throws {
        let env = ProcessInfo.processInfo.environment
        let keys = ["late", "skip", "lateTop", "skipTop", "mood", "notes", "monthMood"]
        try XCTSkipUnless(keys.allSatisfy { env["KPI_EXPECT_" + $0]?.isEmpty == false })
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let daily = app.tabBars.buttons["Daily"]
        XCTAssertTrue(daily.waitForExistence(timeout: 30))
        daily.tap()
        let trends = app.buttons["daily-trends"]
        XCTAssertTrue(trends.waitForExistence(timeout: 25))
        trends.tap()
        func verifyReasons(_ key: String) {
            let card = app.buttons[key + "-reasons"]
            XCTAssertTrue(card.waitForExistence(timeout: 60))
            XCTAssertEqual(card.value as? String, env["KPI_EXPECT_" + key])
            card.tap()
            let first = app.buttons[key + "-reason-0"]
            XCTAssertTrue(first.waitForExistence(timeout: 8))
            XCTAssertEqual(first.value as? String, env["KPI_EXPECT_" + key + "Top"])
            first.tap()
            let dates = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", key + "-date-"))
            XCTAssertTrue(dates.firstMatch.waitForExistence(timeout: 8))
            card.tap()
            print("Verified counts, percentages and date controls for " + key)
        }
        verifyReasons("late")
        app.segmentedControls.buttons["Habits"].tap()
        verifyReasons("skip")
        app.segmentedControls.buttons["Mood"].tap()
        let summary = app.staticTexts["mood-summary"]
        XCTAssertTrue(summary.waitForExistence(timeout: 10))
        XCTAssertEqual(summary.label, env["KPI_EXPECT_mood"])
        XCTAssertTrue(app.staticTexts["mood-period"].exists)
        XCTAssertEqual(app.buttons["mood-notes"].value as? String, env["KPI_EXPECT_notes"])
        app.buttons["trends-range"].tap()
        app.buttons["30 days"].firstMatch.tap()
        XCTAssertTrue(summary.wait(for: \.label, toEqual: env["KPI_EXPECT_monthMood"]!, timeout: 8))
        print("Verified website mood summary, note count and 30-day range")
    }

    // Requires explicit test dates. Default to read only. The optional sync test
    // sets an implicit Yes to explicit Yes on preflighted rows with sleep scores.
    // The harness independently reads and restores that one field through Daily.
    func testTrendDateLinks() throws {
        let env = ProcessInfo.processInfo.environment
        guard let paths = env["KPI_LINKS"], !paths.isEmpty else { throw XCTSkip("No date links selected") }
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let daily = app.tabBars.buttons["Daily"]
        XCTAssertTrue(daily.waitForExistence(timeout: 30))
        daily.tap()
        let trends = app.buttons["daily-trends"]
        for path in paths.split(separator: ",") {
            let key = String(path)
            let day = try XCTUnwrap(env["KPI_LINK_" + key])
            XCTAssertTrue(["late","skip","mood"].contains(key))
            XCTAssertTrue(trends.waitForExistence(timeout: 25))
            trends.tap()
            let topic = key == "late" ? "Sleep" : key == "skip" ? "Habits" : "Mood"
            let tab = app.segmentedControls.buttons[topic]
            XCTAssertTrue(tab.waitForExistence(timeout: 10))
            tab.tap()
            let disclosure = app.buttons[key == "mood" ? "mood-notes" : key + "-reasons"]
            XCTAssertTrue(disclosure.waitForExistence(timeout: 60))
            disclosure.tap()
            if key != "mood" {
                let group = app.buttons[key + "-reason-0"]
                XCTAssertTrue(group.waitForExistence(timeout: 8))
                group.tap()
            }
            let link = app.buttons[key + "-date-" + day]
            XCTAssertTrue(link.waitForExistence(timeout: 8))
            link.tap()
            XCTAssertTrue(app.staticTexts["daily-date-" + day].waitForExistence(timeout: 60))
            let save = app.buttons["daily-save"]
            XCTAssertFalse(save.exists)
            let control = key == "mood" ? app.textFields["daily-moodReason"] :
                app.buttons[key == "late" ? "daily-lateSleepReason" : "daily-workoutNotes"]
            XCTAssertTrue(control.wait(for: \.isEnabled, toEqual: true, timeout: 60))
            print("Verified date and editor for " + key)
            guard env["KPI_VERIFY_TRACKING"] == "explicit-yes" else { continue }
            saveExplicitTracking(app, day: day)
            print("Saved explicit tracking through " + key)
        }
    }
    private func saveExplicitTracking(_ app: XCUIApplication, day: String, expectDaily: Bool = true) {
        let save = app.buttons["daily-save"]
        let yes = app.buttons["daily-sleepTracked-Yes"]
        guard yes.exists, !yes.isSelected, !app.buttons["daily-sleepTracked-No"].isSelected,
              app.staticTexts["daily-date-" + day].exists, !save.exists else {
            return XCTFail("The prepared row no longer has default tracking")
        }
        yes.tap()
        XCTAssertTrue(yes.isSelected)
        XCTAssertTrue(save.waitForExistence(timeout: 10))
        save.tap()
        XCTAssertTrue(save.waitForNonExistence(timeout: 75))
        if expectDaily { XCTAssertTrue(app.staticTexts["daily-date-" + day].exists) }
    }

    // Device checks use the production model in the runner's own temporary
    // directory. The second half only reads real records through the app UI.
    func testStandaloneHistory() async throws {
        let env = ProcessInfo.processInfo.environment
        guard let digest = env["DAILY_HISTORY_DIGEST"], let counts = env["DAILY_HISTORY_COUNTS"],
              let stopDigest = env["DAILY_STOP_DIGEST"] else { throw XCTSkip("No prepared audit") }
        continueAfterFailure = false
        let temp = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        defer { try? FileManager.default.removeItem(at: temp) }
        let store = DailyStore(storage: DailyDisk(directory: temp.appending(path: "MyHealth")))
        await store.open(demo: false)
        let day = DailyDate.day()
        let previous = DailyDate.previous(day)
        let water = DailyEvent(date: day, time: "11:30", amountMl: 250)
        let urine = DailyEvent(date: day, time: "10:00", volumeMl: 150)
        await store.log(water)
        await store.log(water)
        await store.log(urine)
        store.edit("stretch", "Yes")
        store.edit("sleepScore", "87")
        let saved = await store.save()
        XCTAssertTrue(saved)
        XCTAssertEqual(store.events.count, 2)
        store.suspend()
        await store.open(demo: false)
        XCTAssertEqual(store.draft?["stretch"], "Yes")
        XCTAssertEqual(store.draft?["sleepScore"], "87")
        let moved = water.edited(date: previous, time: "14:30", amount: 320, color: "", urgency: "")
        let movedVisit = urine.edited(date: previous, time: "15:00", amount: 180, color: "", urgency: "")
        let didMove = await store.update(water, to: moved)
        let didMoveVisit = await store.update(urine, to: movedVisit)
        XCTAssertTrue(didMove && didMoveVisit)
        XCTAssertEqual(store.draft?["stopWaterTime"], "")
        await store.refresh(select: previous)
        XCTAssertEqual(store.draft?["water"], "320")
        let history = try await store.trends()
        XCTAssertEqual(history.events.count, 2)
        XCTAssertEqual(history.volumes.first { $0.id == previous }?.urine, 180)
        await store.delete(moved)
        await store.delete(movedVisit)
        store.suspend()
        await store.open(demo: false)
        await store.refresh(select: previous)
        XCTAssertTrue(store.events.isEmpty)
        XCTAssertEqual(store.draft?["water"], "")
        XCTAssertEqual(store.draft?["stopWaterTime"], "")
        print("Standalone check-in, deduplication, both date moves, totals, stop times, deletes and relaunch passed")
        let app = XCUIApplication()
        app.launch()
        let tabs = app.tabBars.buttons.matching(identifier: "Daily")
        XCTAssertTrue(tabs.firstMatch.waitForExistence(timeout: 30))
        try XCTUnwrap(tabs.allElementsBoundByIndex.first(where: { $0.isHittable })).tap()
        XCTAssertTrue(app.staticTexts["local-status"].firstMatch.waitForExistence(timeout: 20))
        XCTAssertFalse(app.buttons["daily-connect"].exists)
        XCTAssertFalse(app.buttons["daily-save"].exists)
        let controls = app.buttons.matching(identifier: "daily-history").allElementsBoundByIndex
        let historyControl = try XCTUnwrap(controls.first(where: { $0.isHittable }))
        print("Standalone history control", historyControl.frame, controls.count)
        historyControl.tap()
        let label = app.staticTexts["history-counts"].firstMatch
        XCTAssertTrue(label.waitForExistence(timeout: 25))
        XCTAssertEqual(label.label, counts)
        XCTAssertEqual(app.staticTexts["history-checksum"].firstMatch.label, digest)
        XCTAssertEqual(app.staticTexts["history-stop-checksum"].firstMatch.label, stopDigest)
        print("Standalone phone matches website " + counts + " and legacy stop metadata " + digest)
        app.buttons["Done"].firstMatch.tap()
        app.buttons["daily-trends"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["trend-summary-Weekly sleep score"].firstMatch.waitForExistence(timeout: 20))
        for (title, name) in [("Hydration","trend-summary-Daily water"), ("Night","trend-summary-Nighttime bathroom trips"),
                              ("Habits","habit-workout"), ("Mood","mood-summary")] {
            app.segmentedControls.buttons[title].firstMatch.tap()
            let item = title == "Habits" ? app.buttons[name].firstMatch : app.staticTexts[name].firstMatch
            XCTAssertTrue(item.waitForExistence(timeout: 10))
        }
        app.buttons["trends-calendar"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["completion-month"].firstMatch.waitForExistence(timeout: 10))
        print("Standalone sleep, hydration, night, habit, mood charts and calendar opened")
    }


    // Use the real calendar grid. Only an explicitly preflighted date can be saved.
    func testCalendarDateLinks() throws {
        let env = ProcessInfo.processInfo.environment
        guard let dates = env["KPI_CALENDAR_DATES"], !dates.isEmpty else { throw XCTSkip("No calendar dates selected") }
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let daily = app.tabBars.buttons.matching(identifier: "Daily")
        XCTAssertTrue(daily.firstMatch.waitForExistence(timeout: 30))
        try XCTUnwrap(daily.allElementsBoundByIndex.first(where: { $0.isHittable })).tap()
        if let mode = env["DAILY_EXPECT_MODE"] {
            let status = app.staticTexts["local-status"]
            XCTAssertTrue(status.waitForExistence(timeout: 100))
            XCTAssertTrue(status.label.contains(mode))
        }
        let calendar = Calendar(identifier: .gregorian)
        let current = try XCTUnwrap(calendar.dateInterval(of: .month, for: Date())?.start)
        for day in dates.split(separator: ",").map(String.init) {
            let trends = app.buttons["daily-trends"]
            XCTAssertTrue(trends.waitForExistence(timeout: 30))
            trends.tap()
            let grid = app.buttons["trends-calendar"]
            XCTAssertTrue(grid.waitForExistence(timeout: 10))
            grid.tap()
            XCTAssertTrue(app.staticTexts["completion-month"].waitForExistence(timeout: 60))
            let parts = day.split(separator: "-").compactMap { Int($0) }
            XCTAssertEqual(parts.count, 3)
            let month = try XCTUnwrap(calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: 1)))
            let steps = try XCTUnwrap(calendar.dateComponents([.month], from: month, to: current).month)
            XCTAssertGreaterThanOrEqual(steps, 0)
            for _ in 0..<steps { app.buttons["Previous month"].tap() }
            let cell = app.buttons["completion-" + day]
            XCTAssertTrue(cell.waitForExistence(timeout: 10))
            XCTAssertTrue(cell.isEnabled)
            if env["KPI_CALENDAR_SAVE"] == day {
                if let status = env["KPI_BEFORE_STATUS"] {
                    XCTAssertEqual(cell.label, day + ", " + status)
                }
                for key in ["month", "all"] {
                    if let expected = env["KPI_BEFORE_" + key] {
                        XCTAssertEqual(app.staticTexts["completion-" + key].label, expected)
                    }
                }
            }
            cell.tap()
            XCTAssertTrue(app.staticTexts["daily-date-" + day].waitForExistence(timeout: 60))
            XCTAssertFalse(app.navigationBars["Trends"].exists)
            XCTAssertTrue(app.buttons["daily-workout-Yes"].wait(for: \.isEnabled, toEqual: true, timeout: 60))
            XCTAssertFalse(app.buttons["daily-save"].exists)
            print("Calendar opened check-in for " + day)
            guard env["KPI_CALENDAR_SAVE"] == day else { continue }
            let mode = env["KPI_VERIFY_TRACKING"]
            if mode == "explicit-yes" {
                saveExplicitTracking(app, day: day, expectDaily: false)
            } else if mode == "temporary-no" || mode == "restore-default" {
                // Opt-in only for a preflighted date with missing sleep fields.
                let no = app.buttons["daily-sleepTracked-No"]
                let restore = mode == "restore-default"
                guard no.exists, no.isSelected == restore, !app.buttons["daily-sleepTracked-Yes"].isSelected,
                      app.staticTexts["daily-date-" + day].exists else {
                    return XCTFail("The prepared calendar row changed")
                }
                no.tap()
                XCTAssertEqual(no.isSelected, !restore)
                let save = app.buttons["daily-save"]
                XCTAssertTrue(save.waitForExistence(timeout: 10))
                save.tap()
                XCTAssertTrue(save.waitForNonExistence(timeout: 75))
            } else { continue }
            XCTAssertTrue(cell.waitForExistence(timeout: 75))
            XCTAssertTrue(cell.isSelected)
            print("Saved calendar check-in and returned to " + day)
            if let status = env["KPI_EXPECT_STATUS"] {
                XCTAssertEqual(cell.label, day + ", " + status)
            }
            for key in ["month", "all"] {
                if let expected = env["KPI_AFTER_" + key] {
                    let summary = app.staticTexts["completion-" + key]
                    XCTAssertEqual(summary.label, expected)
                    print("Verified " + key + " " + summary.label)
                }
            }
            app.navigationBars["Trends"].buttons.element(boundBy: 0).tap()
        }
    }
    #endif

    func testDailyTrendsInDemo() {
        let app = launch(demo: true)
        let daily = app.tabBars.buttons["Daily"]
        XCTAssertTrue(daily.waitForExistence(timeout: 15))
        daily.tap()
        let drink = app.buttons["daily-Water-250"]
        XCTAssertTrue(drink.waitForExistence(timeout: 10))
        drink.tap()
        XCTAssertTrue(app.staticTexts["daily-total-Water"].wait(for: \.label, toEqual: "250", timeout: 5))
        app.buttons["daily-trends"].tap()
        XCTAssertTrue(app.navigationBars["Trends"].waitForExistence(timeout: 10))
        app.segmentedControls.buttons["Hydration"].tap()
        XCTAssertTrue(app.staticTexts["trend-summary-Daily water"].waitForExistence(timeout: 8))
        XCTAssertTrue(app.staticTexts["trend-summary-Daily water"].label.contains("250"))
        app.switches["trends-paired"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["No paired dates in this period."].waitForExistence(timeout: 5))
        app.segmentedControls.buttons["Night"].tap()
        XCTAssertTrue(app.staticTexts["Nighttime bathroom trips"].waitForExistence(timeout: 5))
        app.buttons["trends-range"].tap()
        app.buttons["7 days"].firstMatch.tap()
        app.segmentedControls.buttons["Sleep"].tap()
        XCTAssertTrue(app.staticTexts["Daily sleep score"].waitForExistence(timeout: 5))
    }

    func testDailyOpensWithoutSetup() {
        let app = launch()
        let tab = app.tabBars.buttons["Daily"]
        XCTAssertTrue(tab.waitForExistence(timeout: 15))
        tab.tap()
        XCTAssertTrue(app.staticTexts["local-status"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["daily-connect"].exists)
        XCTAssertTrue(app.buttons["daily-Water-250"].exists)
    }

    func testDailyCheckInAndQuickLog() {
        let app = launch(demo: true)
        let tab = app.tabBars.buttons["Daily"]
        XCTAssertTrue(tab.waitForExistence(timeout: 15))
        tab.tap()
        let drink = app.buttons["daily-Water-250"]
        XCTAssertTrue(drink.waitForExistence(timeout: 8))
        drink.tap()
        XCTAssertTrue(app.staticTexts["daily-total-Water"].wait(for: \.label, toEqual: "250", timeout: 5))
        app.buttons["daily-custom-Urine"].tap()
        let amount = app.textFields["daily-amount"]
        XCTAssertTrue(amount.waitForExistence(timeout: 5))
        amount.tap()
        amount.typeText("175")
        app.buttons["daily-submit-event"].tap()
        XCTAssertTrue(app.staticTexts["daily-total-Urine"].wait(for: \.label, toEqual: "175", timeout: 5))
        app.buttons["daily-Yesterday"].tap()
        XCTAssertTrue(app.staticTexts["daily-total-Water"].wait(for: \.label, toEqual: "0", timeout: 5))
        let workout = app.buttons["daily-workout-NA"]
        if !workout.isHittable { app.swipeUp() }
        workout.tap()
        let save = app.buttons["daily-save"]
        XCTAssertTrue(save.waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["daily-Today"].isEnabled)
        save.tap()
        XCTAssertTrue(save.waitForNonExistence(timeout: 5))
        XCTAssertTrue(workout.isSelected)
        app.swipeDown()
        app.buttons["daily-Today"].tap()
        XCTAssertTrue(app.staticTexts["daily-total-Water"].wait(for: \.label, toEqual: "250", timeout: 5))
        app.buttons["Exit demo"].tap()
        XCTAssertTrue(app.buttons["setupHealth"].waitForExistence(timeout: 5))
        tab.tap()
        XCTAssertTrue(app.staticTexts["local-status"].waitForExistence(timeout: 5))
    }

    func testDailyMoveBetweenDates() throws {
        // The quick urine button before 6 am belongs to the previous tracking day.
        try XCTSkipIf(Calendar.current.component(.hour, from: Date()) < 6, "Run after the 6 am rollover")
        let app = launch(demo: true)
        let tab = app.tabBars.buttons.matching(identifier: "Daily").firstMatch
        XCTAssertTrue(tab.waitForExistence(timeout: 15))
        let buttons = app.tabBars.buttons.matching(identifier: "Daily").allElementsBoundByIndex
        try XCTUnwrap(buttons.first(where: { $0.isHittable })).tap()
        for kind in ["Water", "Urine"] {
            let quick = app.buttons["daily-\(kind)-250"]
            XCTAssertTrue(quick.waitForExistence(timeout: 8))
            quick.tap()
            let total = app.staticTexts["daily-total-\(kind)"]
            XCTAssertTrue(total.wait(for: \.label, toEqual: "250", timeout: 5))
            let history = app.buttons["daily-history-\(kind)"]
            history.tap()
            let entry = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "daily-edit-\(kind)-")).firstMatch
            XCTAssertTrue(entry.waitForExistence(timeout: 5))
            let identifier = entry.identifier
            for destination in ["Yesterday", "Today"] {
                app.buttons[identifier].tap()
                let shortcut = app.buttons["daily-edit-\(destination)"]
                XCTAssertTrue(shortcut.waitForExistence(timeout: 5))
                shortcut.tap()
                let save = app.buttons["daily-submit-event"]
                XCTAssertTrue(save.isEnabled)
                save.tap()
                XCTAssertTrue(shortcut.waitForNonExistence(timeout: 5))
                XCTAssertTrue(total.wait(for: \.label, toEqual: "0", timeout: 5))
                app.buttons["daily-\(destination)"].tap()
                XCTAssertTrue(total.wait(for: \.label, toEqual: "250", timeout: 5))
                if destination == "Yesterday" {
                    history.tap()
                    XCTAssertTrue(app.buttons[identifier].waitForExistence(timeout: 5))
                }
            }
        }
    }

    func testDailyEditAndDeleteIndividualEntries() {
        let app = launch(demo: true)
        let tab = app.tabBars.buttons["Daily"]
        XCTAssertTrue(tab.waitForExistence(timeout: 15))
        tab.tap()
        for kind in ["Water", "Urine"] {
            let quick = app.buttons["daily-\(kind)-250"]
            XCTAssertTrue(quick.waitForExistence(timeout: 8))
            quick.tap()
            let total = app.staticTexts["daily-total-\(kind)"]
            XCTAssertTrue(total.wait(for: \.label, toEqual: "250", timeout: 5))
            let history = app.buttons["daily-history-\(kind)"].firstMatch
            XCTAssertTrue(history.waitForExistence(timeout: 5))
            history.tap()
            let entry = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "daily-edit-\(kind)-")).firstMatch
            XCTAssertTrue(entry.waitForExistence(timeout: 5))
            let identifier = entry.identifier
            entry.tap()
            let amount = app.textFields["daily-amount"]
            XCTAssertTrue(amount.waitForExistence(timeout: 5))
            XCTAssertEqual(amount.value as? String, "250")
            let save = app.buttons["daily-submit-event"]
            XCTAssertFalse(save.isEnabled)
            amount.coordinate(withNormalizedOffset: CGVector(dx: 0.98, dy: 0.5)).tap()
            amount.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 3))
            amount.typeText("325")
            XCTAssertEqual(amount.value as? String, "325")
            XCTAssertTrue(save.isEnabled)
            save.tap()
            XCTAssertTrue(amount.waitForNonExistence(timeout: 5))
            XCTAssertTrue(total.wait(for: \.label, toEqual: "325", timeout: 5), total.label)
            app.buttons[identifier].tap()
            XCTAssertTrue(amount.waitForExistence(timeout: 5))
            XCTAssertEqual(amount.value as? String, "325")
            let remove = app.buttons["daily-delete-event"]
            remove.tap()
            let confirm = app.alerts.buttons["Delete entry"].firstMatch
            XCTAssertTrue(confirm.waitForExistence(timeout: 5))
            app.alerts.buttons["Cancel"].firstMatch.tap()
            XCTAssertTrue(confirm.waitForNonExistence(timeout: 5))
            XCTAssertTrue(remove.waitForExistence(timeout: 5))
            remove.tap()
            XCTAssertTrue(confirm.waitForExistence(timeout: 5))
            confirm.tap()
            XCTAssertTrue(total.wait(for: \.label, toEqual: "0", timeout: 5))
            XCTAssertFalse(entry.exists)
        }
    }

    func testProfileAndManualReading() {
        let app = launch()
        XCTAssertTrue(app.buttons["setupHealth"].waitForExistence(timeout: 20))
        app.buttons["setupHealth"].tap()
        XCTAssertTrue(app.navigationBars["Apple Health"].waitForExistence(timeout: 5))
        app.buttons["Close"].tap()
        app.buttons["setupProfile"].tap()
        let name = app.textFields["profileName"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.tap()
        name.typeText("Robin")
        app.buttons["Save"].tap()
        XCTAssertTrue(app.staticTexts["Hello, Robin"].waitForExistence(timeout: 5))

        app.buttons["add-bloodPressure"].tap()
        let top = app.textFields["input-Systolic"]
        XCTAssertTrue(top.waitForExistence(timeout: 5))
        top.tap()
        top.typeText("118")
        app.buttons["saveReading"].tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'whole numbers'")).firstMatch.exists)
        let bottom = app.textFields["input-Diastolic"]
        bottom.tap()
        bottom.typeText("76")
        app.buttons["saveReading"].tap()
        let bp = app.buttons["card-bloodPressure"]
        XCTAssertTrue(bp.waitForExistence(timeout: 5))
        XCTAssertTrue(bp.label.contains("118/76"))
        app.terminate()
        app.launch()
        XCTAssertTrue(app.staticTexts["Hello, Robin"].waitForExistence(timeout: 15))
        XCTAssertTrue(bp.label.contains("118/76"))
        app.tabBars.buttons["Journal"].tap()
        app.buttons["edit-bloodPressure"].firstMatch.tap()
        app.buttons["deleteReading"].tap()
        app.buttons["Delete"].tap()
        XCTAssertTrue(app.staticTexts["No entries yet"].waitForExistence(timeout: 5))
    }

    func testManualLabReviewAndRelaunch() {
        let app = launch()
        let labs = app.tabBars.buttons["Labs"]
        XCTAssertTrue(labs.waitForExistence(timeout: 20))
        labs.tap()
        app.buttons["importReport"].tap()
        app.buttons["manualLab"].tap()
        for (identifier, value) in [("labName", "A1c"), ("labResult", "5.4"), ("labUnit", "%")] {
            let field = app.textFields[identifier]
            XCTAssertTrue(field.waitForExistence(timeout: 5))
            field.tap()
            field.typeText(value)
        }
        app.buttons["includeLabRow"].tap()
        let save = app.buttons["saveLabReport"]
        XCTAssertTrue(save.waitForExistence(timeout: 5))
        XCTAssertFalse(save.isEnabled)
        let confirmation = app.switches["confirmLab"].firstMatch
        if !confirmation.isHittable { app.swipeUp() }
        confirmation.switches.firstMatch.exists ? confirmation.switches.firstMatch.tap() : confirmation.tap()
        XCTAssertTrue(save.isEnabled)
        save.tap()
        XCTAssertTrue(app.navigationBars["Blood test"].waitForExistence(timeout: 5))
        app.terminate()
        app.launch()
        XCTAssertTrue(labs.waitForExistence(timeout: 20))
        labs.tap()
        let result = app.buttons["series-HbA1c"]
        XCTAssertTrue(result.waitForExistence(timeout: 5))
        result.tap()
        XCTAssertTrue(app.staticTexts["Result history"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["labTrendReport"].firstMatch.label.contains("5.4"))
    }

    func testDemoFlaggedResults() {
        let app = launch(demo: true)
        let summary = app.buttons["todayLabFlags"]
        XCTAssertTrue(summary.waitForExistence(timeout: 20))
        XCTAssertTrue(summary.label.contains("2 lab results flagged"))
        XCTAssertFalse(summary.label.contains("糖化血红蛋白"))
        summary.tap()
        let flagged = app.buttons["series-HbA1c"]
        XCTAssertTrue(flagged.waitForExistence(timeout: 5))
        XCTAssertTrue(flagged.label.contains("High"))
        XCTAssertTrue(flagged.label.contains("偏高"))
        XCTAssertTrue(flagged.label.contains("糖化血红蛋白"))
        let language = app.buttons["labLanguage"]
        XCTAssertTrue(language.exists)
        XCTAssertTrue(app.segmentedControls.buttons["Results"].exists)
        XCTAssertTrue(app.segmentedControls.buttons["Reports"].exists)
        language.tap()
        XCTAssertFalse(flagged.label.contains("糖化血红蛋白"))
        XCTAssertTrue(flagged.label.contains("High"))
        language.tap()
        XCTAssertTrue(flagged.label.contains("糖化血红蛋白"))
        XCTAssertTrue(app.buttons["series-HDL cholesterol"].label.contains("Low"))
        XCTAssertFalse(app.buttons["series-Total cholesterol"].exists)
        flagged.tap()
        XCTAssertTrue(app.staticTexts["Result history"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["labTrendReport"].firstMatch.label.contains("High"))
    }

    func testDemoAndTrends() {
        let app = launch(demo: true)
        let sleep = app.buttons["card-sleep"]
        XCTAssertTrue(sleep.waitForExistence(timeout: 20))
        sleep.tap()
        XCTAssertTrue(app.segmentedControls.buttons["90D"].waitForExistence(timeout: 5))
        app.segmentedControls.buttons["90D"].tap()
        XCTAssertTrue(app.segmentedControls.buttons["90D"].isSelected)
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.buttons["Exit demo"].tap()
        XCTAssertTrue(app.buttons["setupHealth"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Journal"].tap()
        XCTAssertTrue(app.staticTexts["No entries yet"].waitForExistence(timeout: 5))
    }
}

#if targetEnvironment(simulator)
extension MyHealthUITests {
    func testPeriodTracking() {
        let app = launch()
        func tap(_ label: String) {
            let b = app.buttons[label].firstMatch
            XCTAssertTrue(b.waitForExistence(timeout: 12), label)
            b.tap()
        }
        tap("period-history")
        tap("Period Started")
        tap("Save")
        tap("Period Ended")
        tap("Save")
        XCTAssertTrue(app.buttons["Period Started"].waitForExistence(timeout: 10))
        tap("Previous month")
        tap("Next month")
        let row = app.buttons.matching(NSPredicate(format: "label CONTAINS '1 recorded day'")).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 8))
        if !row.isHittable { app.swipeUp() }
        row.tap()
        tap("Delete period")
        app.buttons.matching(identifier: "Delete period").allElementsBoundByIndex.last!.tap()
        XCTAssertTrue(row.waitForNonExistence(timeout: 8))
    }
}
#endif
