import XCTest

final class TimeTrackerTaskUITests: XCTestCase {
    @MainActor
    func testSaveForLaterAndStart() throws {
        #if DEBUG && targetEnvironment(simulator)
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["--demo", "--running", "-tracker.showLiveTimer", "NO"]
        app.launch()

        let current = app.staticTexts["tracker.currentTask"]
        guard app.buttons["Demo mode, open settings"].waitForExistence(timeout: 12),
              current.waitForExistence(timeout: 5), current.label == "💻 AI Agent",
              app.buttons["tracker.stop"].exists else {
            return XCTFail("Task creation tests require the running sample timer in demo mode.")
        }

        func capture(_ title: String) {
            let attachment = XCTAttachment(screenshot: app.screenshot())
            attachment.name = title
            attachment.lifetime = .keepAlways
            add(attachment)
        }

        let newTask = app.buttons["tracker.newTask"]
        let name = app.textFields["task.name"]
        let save = app.buttons["task.add"]
        let start = app.buttons["task.addAndStart"]
        newTask.tap()
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        XCTAssertFalse(save.isEnabled)
        XCTAssertFalse(start.isEnabled)
        name.tap()
        name.typeText("Water the plants")
        capture("New task with both actions")
        save.tap()
        XCTAssertTrue(app.staticTexts["Just added"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'tracker.start.' AND label CONTAINS 'Water the plants'")).firstMatch.exists)
        XCTAssertEqual(current.label, "💻 AI Agent")
        capture("Saved for later with the original timer")

        let search = app.textFields["tracker.search"]
        search.tap()
        search.typeText("Prepare agenda")
        newTask.tap()
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        XCTAssertEqual(name.value as? String, "Prepare agenda")
        start.tap()
        XCTAssertTrue(current.waitForExistence(timeout: 5))
        XCTAssertEqual(current.label, "Prepare agenda")
        XCTAssertTrue(app.buttons["tracker.stop"].exists)
        capture("Tracking the new task")
        #else
        throw XCTSkip("Task creation tests run only in a Debug simulator.")
        #endif
    }
}
