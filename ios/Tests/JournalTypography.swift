// From repo root: swiftc -parse-as-library ios/Tests/LifeEventHeight.swift -o /tmp/event-height && /tmp/event-height
import AppKit
import WebKit

@main
struct JournalTypography {
    @MainActor static func main() async throws {
        _ = NSApplication.shared
        var failed = false
        for file in ["ios/LifeEvents/Web/journal.css"] {
            let css = try String(contentsOfFile: file, encoding: .utf8)
            for width in [375, 759, 760, 1024] {
                let view = WKWebView(frame: NSRect(x: 0, y: 0, width: CGFloat(width), height: 874))
                let result: [Double] = try await withCheckedThrowingContinuation { continuation in
                    view.callAsyncJavaScript("""
                    document.head.appendChild(document.createElement('style')).textContent = css
                    document.body.innerHTML = '<main id="le-journal"><section class="le-detail"><div class="le-note"><span>A</span><span class="le-paragraph-gap"></span><span>B</span></div></section><div class="le-field"><div class="le-rich le-note-editor" contenteditable="true"><div><span>A</span></div><div class="le-blank-row"><br></div><div><span>B</span></div></div></div></main>'
                    function distance(selector) {
                      const rows = document.querySelectorAll(selector+' span:not(.le-paragraph-gap)')
                      return rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top
                    }
                    const result = [innerWidth, distance('.le-note'), distance('.le-rich')]
                    for (const scheme of ['light','dark']) {
                      document.documentElement.style.colorScheme = scheme
                      const read = getComputedStyle(document.querySelector('.le-note span'))
                      const edit = getComputedStyle(document.querySelector('.le-rich span'))
                      result.push(Number(read.color === edit.color && read.fontSize === edit.fontSize &&
                        parseFloat(edit.fontSize) === (innerWidth <= 759 ? 16 : 15)))
                    }
                    return result
                    """, arguments: ["css": css], in: nil, in: .page) { response in
                        continuation.resume(with: response.map { $0 as! [Double] })
                    }
                }
                print(file, "viewport, reader, editor, light match, dark match", result)
                if result[0] != Double(width) || result[1] != result[2] || result.suffix(2).contains(0) { failed = true }
            }
        }
        if failed { exit(1) }
    }
}
