import XCTest

final class LogicPracticeUITests: XCTestCase {
    @MainActor
    func testOfflinePracticeAndResume() throws {
        #if targetEnvironment(simulator)
        let app = XCUIApplication()
        continueAfterFailure = false
        app.launch()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.buttons["跨设备同步"].waitForExistence(timeout: 30))
        web.buttons["跨设备同步"].tap()
        XCTAssertTrue(web.buttons["连接并同步"].waitForExistence(timeout: 6))
        web.buttons["关闭"].tap()
        let daily = web.buttons.matching(NSPredicate(format:"label IN %@",["开始练习","继续练习"])).firstMatch
        XCTAssertTrue(daily.waitForExistence(timeout: 6))
        daily.tap()
        let answer = web.buttons.matching(NSPredicate(format: "label BEGINSWITH 'A'")).firstMatch
        XCTAssertTrue(answer.waitForExistence(timeout: 10))
        if answer.isEnabled { answer.tap() }
        XCTAssertTrue(web.buttons["下一题"].waitForExistence(timeout: 10))
        web.buttons["下一题"].tap()
        XCTAssertTrue(web.staticTexts.matching(NSPredicate(format:"label CONTAINS '/ 5 题'")).firstMatch.waitForExistence(timeout: 5))
        app.terminate()
        app.launch()
        XCTAssertTrue(app.webViews.buttons["继续练习"].waitForExistence(timeout: 20))
        app.webViews.buttons["继续练习"].tap()
        XCTAssertTrue(app.webViews.links["暂停并返回"].waitForExistence(timeout: 5))
        #else
        throw XCTSkip("Practice tests use a disposable simulator only.")
        #endif
    }
}
