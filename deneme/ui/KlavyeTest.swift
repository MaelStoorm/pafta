import XCTest

final class KlavyeTest: XCTestCase {
    func testKlavye() {
        let app = XCUIApplication(); app.launch(); sleep(22)
        func cek(_ ad: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "/tmp/ekran/\(ad).png")) }
        cek("1-once"); let w = app.webViews.firstMatch, k = w.textFields.element(boundBy: 1)
        XCTAssertTrue(k.waitForExistence(timeout: 20)); k.tap(); sleep(4); cek("2-klavye")
        NSLog("[kabuk] UI klavye var %d", app.keyboards.count); k.typeText("12,5"); sleep(2); cek("3-yazildi")
        w.buttons["Ekle"].tap(); sleep(3); cek("4-eklendi")
        for ad in ["Done", "Bitti"] where app.toolbars.buttons[ad].exists { app.toolbars.buttons[ad].tap(); break }
        sleep(3); cek("5-kapandi")
        XCUIDevice.shared.orientation = .landscapeLeft; sleep(4); cek("6-yatay"); if k.exists { k.tap(); sleep(3); cek("7-yatay-klavye") }
        XCUIDevice.shared.orientation = .portrait; sleep(3); cek("8-son")
    }
}
