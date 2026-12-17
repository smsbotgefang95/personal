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
        XCTAssertTrue(app.staticTexts["Result history · 历史结果"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["labTrendReport"].firstMatch.label.contains("5.4"))
    }

    func testDemoFlaggedResults() {
        let app = launch(demo: true)
        let summary = app.buttons["todayLabFlags"]
        XCTAssertTrue(summary.waitForExistence(timeout: 20))
        XCTAssertTrue(summary.label.contains("2 lab results flagged"))
        summary.tap()
        let flagged = app.buttons["series-HbA1c"]
        XCTAssertTrue(flagged.waitForExistence(timeout: 5))
        XCTAssertTrue(flagged.label.contains("High"))
        XCTAssertTrue(flagged.label.contains("偏高"))
        XCTAssertTrue(flagged.label.contains("糖化血红蛋白"))
        let language = app.buttons["labLanguage"]
        XCTAssertTrue(language.exists)
        language.tap()
        XCTAssertFalse(flagged.label.contains("糖化血红蛋白"))
        XCTAssertTrue(flagged.label.contains("High"))
        language.tap()
        XCTAssertTrue(flagged.label.contains("糖化血红蛋白"))
        XCTAssertTrue(app.buttons["series-HDL cholesterol"].label.contains("Low"))
        XCTAssertFalse(app.buttons["series-Total cholesterol"].exists)
        flagged.tap()
        XCTAssertTrue(app.staticTexts["Result history · 历史结果"].waitForExistence(timeout: 5))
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
