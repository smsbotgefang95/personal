import XCTest

final class CitizenshipUITests: XCTestCase {
    @MainActor
    func testOfflineStudy() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["-offlineUITest", "-AppleLanguages", "(en)"]
        app.launch()

        let deck = app.buttons["openDeck"]
        XCTAssertTrue(deck.waitForExistence(timeout: 30))
        deck.tap()
        let reveal = app.buttons["Show answer"]
        XCTAssertTrue(reveal.waitForExistence(timeout: 10))
        reveal.tap()
        XCTAssertTrue(app.staticTexts["The Constitution"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["《宪法》"].exists)
        app.buttons["Next"].tap()
        XCTAssertTrue(app.staticTexts["What does the Constitution do?"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["The Constitution"].exists)

        app.tabBars.buttons["Words"].tap()
        XCTAssertTrue(app.navigationBars["Vocabulary"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Listen"].tap()
        XCTAssertTrue(app.buttons["Play"].waitForExistence(timeout: 5))
        app.buttons["Next question"].tap()
        XCTAssertTrue(app.staticTexts["What does the Constitution do?"].waitForExistence(timeout: 5))

        app.tabBars.buttons["Practice"].tap()
        app.buttons["quickQuiz"].tap()
        XCTAssertTrue(app.staticTexts["Question 1 of 10"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Show Chinese"].exists)
    }
}
