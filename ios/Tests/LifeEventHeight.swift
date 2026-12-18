// From repo root: swiftc -parse-as-library ios/Tests/LifeEventHeight.swift -o /tmp/event-height && /tmp/event-height
import AppKit
import WebKit

@main
struct EventHeight {
    @MainActor static func main() async throws {
        _ = NSApplication.shared
        var failed = false
        for file in ["ios/LifeEvents/Web/journal.css", "assets/life-timeline.css"] {
            let css = try String(contentsOfFile: file, encoding: .utf8)
            for width in [375, 402, 1024] {
                let view = WKWebView(frame: NSRect(x: 0, y: 0, width: CGFloat(width), height: 874))
                let result: [Double] = try await withCheckedThrowingContinuation { continuation in
                    view.callAsyncJavaScript("""
                    document.head.appendChild(document.createElement('style')).textContent = css
                    document.body.innerHTML = '<main id="le-journal"><form id="le-editor" class="le-form"><label class="le-field">Event<textarea hidden name="notes" rows="10"></textarea><div class="le-note-editor le-event-editor" contenteditable="true"><div><br></div></div></label></form></main>'
                    const box = document.querySelector('.le-event-editor')
                    const height = box.getBoundingClientRect().height
                    const line = parseFloat(getComputedStyle(box).lineHeight)
                    return [innerWidth, height, line]
                    """, arguments: ["css": css], in: nil, in: .page) { response in
                        continuation.resume(with: response.map { $0 as! [Double] })
                    }
                }
                print(file, "viewport, height, line height", result)
                if result[0] != Double(width) || result[1] < 10 * result[2] + 21 { failed = true }
            }
        }
        if failed { exit(1) }
    }
}
