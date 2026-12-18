import XCTest

final class CitizenshipUITests: XCTestCase {
    @MainActor
    func testOfflineStudy() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["-offlineUITest", "-AppleLanguages", "(en)"]
        app.launch()

        let firstQuestion = app.buttons["studyQuestion1"]
        XCTAssertTrue(firstQuestion.waitForExistence(timeout: 30))
        XCTAssertFalse(app.buttons["openDeck"].exists)
        XCTAssertEqual(app.buttons["Auto"].value as? String, "100")
        XCTAssertEqual(app.buttons["Review"].value as? String, "0")
        XCTAssertEqual(app.buttons["Learning"].value as? String, "0")
        let rowPlay = app.buttons["repeatQuestion1"]
        XCTAssertTrue(rowPlay.waitForExistence(timeout: 5))
        rowPlay.tap()
        let reveal = app.buttons["Show answer"]
        XCTAssertTrue(reveal.waitForExistence(timeout: 10))
        let pause = app.buttons["Pause"]
        XCTAssertTrue(pause.waitForExistence(timeout: 5))
        let secondPass = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", "Pass 2"), object: pause)
        XCTAssertEqual(XCTWaiter.wait(for: [secondPass], timeout: 35), .completed)
        pause.tap()
        let again = app.buttons["Repeat"]
        XCTAssertTrue(again.waitForExistence(timeout: 5))
        again.tap()
        XCTAssertTrue(pause.waitForExistence(timeout: 5))
        pause.tap()
        reveal.tap()
        XCTAssertTrue(app.staticTexts["The Constitution"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["《宪法》"].exists)
        app.buttons["Next"].tap()
        XCTAssertTrue(app.staticTexts["What does the Constitution do?"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["The Constitution"].exists)
        XCTAssertTrue(pause.waitForExistence(timeout: 5))

        app.tabBars.buttons["Words"].tap()
        XCTAssertTrue(app.navigationBars["Vocabulary"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Listen"].tap()
        XCTAssertTrue(app.buttons["Play"].waitForExistence(timeout: 5))
        let sources = app.segmentedControls
        XCTAssertTrue(sources.buttons["YouTube"].isSelected)
        sources.buttons["iPhone voice"].tap()
        XCTAssertTrue(sources.buttons["iPhone voice"].isSelected)
        sources.buttons["YouTube"].tap()
        XCTAssertTrue(sources.buttons["YouTube"].isSelected)
        app.buttons["Next question"].tap()
        XCTAssertTrue(app.staticTexts["What does the Constitution do?"].waitForExistence(timeout: 5))

        app.tabBars.buttons["Practice"].tap()
        app.buttons["quickQuiz"].tap()
        XCTAssertTrue(app.staticTexts["Question 1 of 10"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Show Chinese"].exists)
    }
}
