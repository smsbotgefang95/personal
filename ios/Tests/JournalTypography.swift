// From repo root: swiftc -parse-as-library ios/Tests/JournalTypography.swift -o /tmp/journal-typography && /tmp/journal-typography
import AppKit
import WebKit

@main
struct JournalTypography {
    @MainActor static func main() async throws {
        _ = NSApplication.shared
        var failed = false
        for file in ["ios/LifeEvents/Web/journal.css", "assets/life-timeline.css"] {
            let css = try String(contentsOfFile: file, encoding: .utf8)
            let script = try String(contentsOfFile: "ios/LifeEvents/Web/editor.js", encoding: .utf8)
            for width in [320, 375, 402, 759, 760, 1024] {
                let view = WKWebView(frame: NSRect(x: 0, y: 0, width: CGFloat(width), height: 874))
                if width < 760 { view.customUserAgent = "Mozilla/5.0 (iPhone)" }
                let result: [Double] = try await withCheckedThrowingContinuation { continuation in
                    view.callAsyncJavaScript("""
                    document.head.appendChild(document.createElement('style')).textContent = css
                    document.body.style.margin = '0'
                    document.body.innerHTML = `
                      <main id="le-journal"><div id="le-content">
                        <section class="le-length le-detail le-prose">
                          <div class="le-entry-text">
                            <h2>春日散步 · A walk in the park</h2>
                            <p class="le-note"><span>A</span><span class="le-paragraph-gap"></span><span>B</span></p>
                          </div>
                        </section>
                        <div class="le-length"><form id="le-editor" class="le-form"><div class="le-field"><span id="le-body-label">Journal</span>
                          <div class="le-rich le-note-editor" contenteditable="true"><div><span>A</span></div><div class="le-blank-row"><br></div><div><span>B</span></div></div>
                        </div></form></div>
                      </div></main>`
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
                    const reader = document.querySelector('.le-note')
                    const title = document.querySelector('.le-detail .le-entry-text > h2')
                    const heading = document.createElement('span')
                    heading.className = 'le-section-title'
                    heading.textContent = 'Morning'
                    reader.append(heading)
                    const titleStyle = getComputedStyle(title)
                    const editHeading = document.createElement('h2')
                    document.querySelector('.le-rich').append(editHeading)
                    const readStyle = getComputedStyle(heading), editStyle = getComputedStyle(editHeading)
                    result.push(Number(titleStyle.fontSize === '17px' && titleStyle.fontWeight === '400' &&
                      title.scrollWidth <= title.clientWidth && readStyle.fontSize === '17px' &&
                      readStyle.fontWeight === '500' && editStyle.fontSize === readStyle.fontSize &&
                      editStyle.fontWeight === readStyle.fontWeight))
                    heading.remove()
                    editHeading.remove()
                    const source = document.createElement('script')
                    source.textContent = script
                    document.head.append(source)
                    const notes = document.createElement('textarea')
                    document.querySelector('.le-rich').replaceWith(notes)
                    let format
                    mountJournalTools(notes, s => s, '', value => { format = value })
                    const editor = document.querySelector('.le-rich')
                    editor.innerHTML = '<div>First</div>'
                    editor.focus()
                    getSelection().collapse(editor.firstChild.firstChild, 5)
                    function enter(shiftKey, text) {
                      const event = new KeyboardEvent('keydown', {key:'Enter',shiftKey,cancelable:true})
                      editor.dispatchEvent(event)
                      document.execCommand('insertText', false, text)
                      return event.defaultPrevented
                    }
                    function top(text) {
                      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
                      while (walker.nextNode()) {
                        const node = walker.currentNode
                        const start = node.data.indexOf(text)
                        if (start < 0) continue
                        const range = document.createRange()
                        range.setStart(node,start)
                        range.setEnd(node,start+text.length)
                        return range.getBoundingClientRect().top
                      }
                      throw new Error('Missing editor text: '+text)
                    }
                    const saved = () => renderJournalText(notes.value, format, s => s, false)
                    const line = parseFloat(getComputedStyle(editor).lineHeight)
                    const ordinary = enter(false,'Second')
                    result.push(Number(ordinary && saved() === 'First<br>Second' &&
                      Math.abs(top('Second') - top('First') - line) < 1))
                    const shifted = enter(true,'Third')
                    result.push(Number(shifted && saved() === 'First<br>Second<br>Third' &&
                      Math.abs(top('Third') - top('Second') - line) < 1))
                    const button = document.querySelector('.le-format [title="Paragraph break"]')
                    button.click()
                    document.execCommand('insertText', false, 'Fourth')
                    const step = top('Fourth') - top('Third')
                    result.push(Number(saved() === 'First<br>Second<br>Third\\nFourth' &&
                      Math.abs(step - result[1]) < 1 && step >= line + 8 &&
                      !button.hasAttribute('aria-pressed') && button.getBoundingClientRect().right <= innerWidth))
                    const sample = '周末的计划是去公园散步，然后回家读书。 A walk in the park, then a good book. '.repeat(34)
                    reader.textContent = sample
                    editor.innerHTML = '<div></div>'
                    editor.firstChild.textContent = sample
                    editor.focus()
                    function breaks(text) {
                      const range = document.createRange()
                      const starts = []
                      let bottom = -Infinity
                      for (let i = 0; i < text.length; i++) {
                        range.setStart(text,i)
                        range.setEnd(text,i+1)
                        const rect = range.getBoundingClientRect()
                        if (rect.top >= bottom) { starts.push(i); bottom = rect.bottom }
                      }
                      return starts
                    }
                    const style = getComputedStyle(editor)
                    const inset = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth)
                    result.push(Number(reader.clientWidth === editor.clientWidth - 2 * parseFloat(style.paddingLeft) &&
                      reader.getBoundingClientRect().left === editor.getBoundingClientRect().left + inset &&
                      document.documentElement.scrollWidth === innerWidth))
                    const lines = breaks(reader.firstChild)
                    result.push(Number(lines.length > 1 && lines.join() === breaks(editor.firstChild.firstChild).join()))
                    editor.scrollTop = 80
                    result.push(Number(editor.scrollTop > 0))
                    return result
                    """, arguments: ["css": css, "script": script], in: nil, in: .page) { response in
                        continuation.resume(with: response.map { $0 as! [Double] })
                    }
                }
                print(file, "viewport, reader, editor, light match, dark match, title, Return, Shift+Return, button, width, wrapping, scrolling", result)
                if result[0] != Double(width) || result[1] != result[2] || result.suffix(9).contains(0) { failed = true }
            }
        }
        if failed { exit(1) }
    }
}
