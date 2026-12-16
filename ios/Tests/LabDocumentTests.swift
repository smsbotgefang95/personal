import CoreGraphics
import CoreText
import Foundation
import ImageIO

@main
struct LabDocumentTests {
    // Draw columns in sequence to catch extraction that detaches values from their test names.
    static func drawTable(_ context: CGContext) {
        context.setFillColor(gray: 1, alpha: 1)
        context.fill(CGRect(x: 0, y: 0, width: 612, height: 792))
        context.setFillColor(gray: 0, alpha: 1)
        let font = CTFontCreateWithName("Helvetica" as CFString, 13, nil)
        let columns = [["Test name", "Glucose", "Hemoglobin A1c", "ALT"],
                       ["Current", "94", "5.4", "17"], ["Units", "mg/dL", "%", "IU/L"],
                       ["Reference", "70–99", "4.8–5.6", "0–42"]]
        for (index, values) in columns.enumerated() {
            for (row, value) in values.enumerated() {
                context.textPosition = CGPoint(x: [56, 255, 362, 464][index], y: 715 - row * 36)
                let string = NSAttributedString(string: value, attributes: [.init(kCTFontAttributeName as String): font])
                CTLineDraw(CTLineCreateWithAttributedString(string), context)
            }
        }
    }

    static func main() async throws {
        let url = URL.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".pdf")
        defer { try? FileManager.default.removeItem(at: url) }
        var rect = CGRect(x: 0, y: 0, width: 612, height: 792)
        let canvas = CGContext(data: nil, width: 1836, height: 2376, bitsPerComponent: 8, bytesPerRow: 0,
                               space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        canvas.scaleBy(x: 3, y: 3)
        drawTable(canvas)
        let scan = canvas.makeImage()!
        let pdf = CGContext(url as CFURL, mediaBox: &rect, nil)!
        pdf.beginPDFPage(nil)
        drawTable(pdf)
        pdf.endPDFPage()
        pdf.beginPDFPage(nil)
        pdf.endPDFPage()
        pdf.beginPDFPage(nil)
        pdf.draw(scan, in: rect)
        pdf.endPDFPage()
        pdf.closePDF()

        let report = try await LabDocument.read(url: url)
        let original = try Data(contentsOf: url)
        precondition(report.isPDF && report.data == original && report.pages.count == 3)
        precondition(report.pages[1].isEmpty && !report.warnings.isEmpty)
        let rows = report.pages[0].split(separator: "\n").map { $0.split(whereSeparator: \.isWhitespace) }
        precondition(rows[1] == ["Glucose", "94", "mg/dL", "70–99"])
        precondition(rows[2] == ["Hemoglobin", "A1c", "5.4", "%", "4.8–5.6"])
        let digital = LabExtraction(pages: [report.pages[0]])
        precondition(digital.rows.map(\.name) == ["Glucose", "HbA1c", "ALT"])
        precondition(digital.rows.map(\.value) == ["94", "5.4", "17"])
        precondition(digital.rows.map(\.unit) == ["mg/dL", "%", "IU/L"])
        precondition(digital.date == nil)

        let data = NSMutableData()
        let output = CGImageDestinationCreateWithData(data, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(output, scan, nil)
        precondition(CGImageDestinationFinalize(output))
        let photo = try await LabDocument.read(imageData: data as Data)
        precondition(!photo.isPDF && photo.data == data as Data && photo.pages.count == 1)
        if photo.warnings.contains(where: { $0.contains("couldn’t run") }) {
            precondition(!CommandLine.arguments.contains("--require-ocr"), "Vision unavailable")
            print("SKIP: Vision unavailable. Run with --require-ocr on a Mac with Vision access.")
        } else {
            for page in [report.pages[2], photo.pages[0]] {
                let lines = page.split(separator: "\n")
                precondition(lines.contains { $0.contains("Glucose") && $0.contains("94") })
                precondition(lines.contains { $0.contains("Hemoglobin") && $0.contains("5.4") })
            }
            print("Scanned PDF and PNG text recognition passed")
        }
        for invalid in [Data("invalid".utf8), Data(repeating: 0, count: 20 * 1_024 * 1_024 + 1)] {
            do {
                _ = try await LabDocument.read(imageData: invalid)
                preconditionFailure("Accepted invalid input")
            } catch { precondition(!error.localizedDescription.isEmpty) }
        }
        print("Lab document tests passed")
    }
}
