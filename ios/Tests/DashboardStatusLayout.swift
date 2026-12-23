// From the repository root, compile with swiftc -parse-as-library and run the executable.
import AppKit
import WebKit

@main
struct DashboardStatusLayout {
    @MainActor static func main() async throws {
        _ = NSApplication.shared
        let css = try String(contentsOfFile: "ios/LifeEvents/Web/journal.css", encoding: .utf8)
        var failed = false
        for width in [320, 375, 402, 760, 1024] {
            let view = WKWebView(frame: NSRect(x: 0, y: 0, width: CGFloat(width), height: 874))
            let errors: [String] = try await withCheckedThrowingContinuation { continuation in
                view.callAsyncJavaScript("""
                document.head.appendChild(document.createElement('style')).textContent = css
                document.body.style.margin = '0'
                document.body.innerHTML = `
                  <main id="le-journal" data-view="dashboard"><div id="le-content">
                    <section class="fw-banner"><div class="fw-columns"><div>
                      <div class="fw-line"><span></span><small></small></div>
                    </div><div></div></div></section>
                  </div></main>`
                const row = document.querySelector('.fw-line')
                const [title, label] = row.children
                const errors = []
                for (const text of ['Review my notes and plan the coming week', 'A'.repeat(90)]) {
                  title.textContent = text
                  for (const status of ['Unfinished','Partially completed','Completed','Rescheduled','Released']) {
                    label.textContent = status
                    if ([row,title,label].some(el => el.scrollWidth > el.clientWidth + 1))
                      errors.push('Overflow: ' + status)
                    for (const word of status.matchAll(/[^ ]+/g)) {
                      const range = document.createRange()
                      range.setStart(label.firstChild,word.index)
                      range.setEnd(label.firstChild,word.index + word[0].length)
                      if (range.getClientRects().length !== 1) errors.push('Split word: ' + word[0])
                    }
                  }
                }
                return errors
                """, arguments: ["css": css], in: nil, in: .page) { result in
                    continuation.resume(with: result.map { $0 as! [String] })
                }
            }
            print(width, errors.isEmpty ? "OK" : errors.joined(separator: ", "))
            if !errors.isEmpty { failed = true }
        }
        if failed { exit(1) }
    }
}
