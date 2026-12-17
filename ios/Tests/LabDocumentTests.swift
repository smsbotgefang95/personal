import CryptoKit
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

    static func draw(_ text: String, in context: CGContext, at x: Int, _ y: Int, size: CGFloat = 13) {
        let font = CTFontCreateWithName("Helvetica" as CFString, size, nil)
        let string = NSAttributedString(string: text, attributes: [.init(kCTFontAttributeName as String): font])
        context.textPosition = CGPoint(x: x, y: y)
        CTLineDraw(CTLineCreateWithAttributedString(string), context)
    }

    static func urinalysisPDF(_ rows: [[String]]) async throws -> LabExtraction {
        let url = URL.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".pdf")
        defer { try? FileManager.default.removeItem(at: url) }
        var rect = CGRect(x: 0, y: 0, width: 612, height: 792)
        let pdf = CGContext(url as CFURL, mediaBox: &rect, nil)!
        pdf.beginPDFPage(nil)
        // A page with a unit-bearing header should take the selectable text path
        // even on test machines where Vision is unavailable.
        draw("Calibration 1 mg/dL", in: pdf, at: 36, 750)
        draw("Urinalysis, Routine", in: pdf, at: 36, 710)
        let columns = ["Test", "Current", "Flag", "Previous", "Date", "Reference"]
        for (column, x) in [36, 190, 258, 338, 425, 510].enumerated() {
            draw(columns[column], in: pdf, at: x, 675, size: 11)
            for (index, values) in rows.enumerated() where !values[column].isEmpty {
                draw(values[column], in: pdf, at: x, 645 - index * 32, size: 11)
            }
        }
        pdf.endPDFPage()
        pdf.closePDF()
        let document = try await LabDocument.read(url: url)
        precondition(document.isPDF && document.pages.count == 1 && document.warnings.isEmpty)
        return LabExtraction(pages: document.pages)
    }

    static func testUrinalysis() async throws {
        let current = try await urinalysisPDF([
            ["pH 01", "9.1", "High", "6.2", "03/14/2022", "5.0-7.5"],
            ["WBC Esterase 01", "2+", "Abnormal", "Negative", "03/14/2022", "Negative"],
            ["Ketones 01", "4+", "Abnormal", "1+", "03/14/2022", "Negative"]
        ])
        precondition(current.date == nil) // The dated column belongs to the preceding result.
        precondition(current.rows.map(\.name) == ["Urine pH", "WBC esterase (urine)", "Ketones (urine)"])
        precondition(current.rows.map(\.value) == ["9.1", "2+", "4+"])
        precondition(current.rows.map(\.flag) == ["High", "Abnormal", "Abnormal"])
        precondition(current.rows.map(\.reference) == ["5.0-7.5", "Negative", "Negative"])
        precondition(current.rows.allSatisfy { $0.unit == "Unitless" && $0.page == 1 })

        let followUp = try await urinalysisPDF([
            ["Leukocyte Esterase, UA", "Negative", "", "2+ Abnormal", "02/13/2023", "Negative"]
        ])
        precondition(followUp.date == nil && followUp.rows.count == 1)
        let row = followUp.rows[0]
        precondition(row.name == "WBC esterase (urine)" && row.value == "Negative")
        precondition(row.flag.isEmpty && row.reference == "Negative" && row.unit == "Unitless")
    }

    static func testTiltedScan() throws {
        let canvas = CGContext(data: nil, width: 1836, height: 2376, bitsPerComponent: 8, bytesPerRow: 0,
                               space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        canvas.scaleBy(x: 3, y: 3)
        let bounds = CGRect(x: 0, y: 0, width: 612, height: 792)
        canvas.setFillColor(gray: 1, alpha: 1)
        canvas.fill(bounds)
        canvas.rotate(by: 0.031)
        canvas.setFillColor(gray: 0, alpha: 1)
        draw("Collected: 04/11/2022", in: canvas, at: 55, 730)
        let table = [
            ["Test Name","IN Range","OUT Range","Reference Range","Units","Lab"],
            ["Glucose","93","","70-99","mg/dL","ABC"],
            ["Sodium","142","","135-145","mmol/L","ABC"],
            ["Calcium","9.7","","8.6-10.2","mg/dL","ABC"],
            ["Albumin","4.5","","3.5-5.0","g/dL","ABC"],
            ["Creatinine","0.89","","0.5-1.3","mg/dL","ABC"]
        ]
        for (i, row) in table.enumerated() {
            for (x, cell) in zip([55,192,274,362,475,550], row) where !cell.isEmpty {
                draw(cell, in: canvas, at: x, 680-i*22, size: 10)
            }
        }
        var rect = bounds
        let target = URL.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".pdf")
        defer { try? FileManager.default.removeItem(at: target) }
        let pdf = CGContext(target as CFURL, mediaBox: &rect, nil)!
        pdf.beginPDFPage(nil)
        pdf.draw(canvas.makeImage()!, in: bounds)
        pdf.endPDFPage()
        pdf.closePDF()
        let doc = try LabDocument.readPDF(Data(contentsOf: target), forceOCR: true)
        let scan = doc.prepared ?? LabExtraction(pages: doc.pages)
        precondition(scan.date == LabParser.collectionDate(in: ["Collected 04/11/2022"]))
        precondition(scan.rows.map(\.value) == ["93","142","9.7","4.5","0.89"], "\(doc.pages) \(scan.rows)")
    }

    static func testPrivateTranscript() throws {
        let pdf = Data("sample bytes".utf8)
        let url = URL.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: url) }
        let scan = LabScanIndex.Transcript(date: "2022-04-12", rows: [
            .init(page: 2, label: "Glucose (urine)", value: "Negative", unit: "Unitless", reference: "Negative", flag: "")
        ])
        let box = try AES.GCM.seal(JSONEncoder().encode(scan), using: LabScanIndex.key(for: pdf))
        try PropertyListEncoder().encode([box.combined!]).write(to: url)
        let match = LabScanIndex.lookup(pdf: pdf, pages: 2, at: url)
        precondition(match?.rows.first?.name == "Glucose (urine)")
        precondition(LabScanIndex.lookup(pdf: pdf, pages: 1, at: url) == nil)
        precondition(LabScanIndex.lookup(pdf: pdf + Data([0]), pages: 2, at: url) == nil)
    }

    static func main() async throws {
        try testPrivateTranscript()
        try await testUrinalysis()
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
        // Labcorp-style layout with a raised site code and a previous result.
        pdf.beginPDFPage(nil)
        draw("Glucose", in: pdf, at: 56, 679)
        draw("01", in: pdf, at: 105, 686, size: 7)
        draw("109", in: pdf, at: 173, 679)
        draw("High", in: pdf, at: 228, 679)
        draw("97", in: pdf, at: 288, 679)
        draw("07/15/2024", in: pdf, at: 345, 679)
        draw("mg/dL", in: pdf, at: 460, 679)
        draw("70-99", in: pdf, at: 540, 679)
        pdf.endPDFPage()
        // A plausible selectable header hides the fact that every result is in a bitmap.
        pdf.beginPDFPage(nil)
        pdf.draw(scan, in: rect)
        draw("Calibration 1 mg/dL", in: pdf, at: 56, 755)
        pdf.endPDFPage()
        pdf.closePDF()

        let report = try await LabDocument.read(url: url)
        let original = try Data(contentsOf: url)
        precondition(report.isPDF && report.data == original && report.pages.count == 5)
        precondition(report.pages[1].isEmpty && !report.warnings.isEmpty)
        let rows = report.pages[0].split(separator: "\n").map { $0.split(whereSeparator: \.isWhitespace) }
        precondition(rows[1] == ["Glucose", "94", "mg/dL", "70–99"])
        precondition(rows[2] == ["Hemoglobin", "A1c", "5.4", "%", "4.8–5.6"])
        let digital = LabExtraction(pages: [report.pages[0]])
        precondition(digital.rows.map(\.name) == ["Glucose", "HbA1c", "ALT"])
        precondition(digital.rows.map(\.value) == ["94", "5.4", "17"])
        precondition(digital.rows.map(\.unit) == ["mg/dL", "%", "IU/L"])
        precondition(digital.date == nil)
        let site = LabExtraction(pages: [report.pages[3]])
        precondition(site.rows.count == 1 && site.rows[0].name == "Glucose")
        precondition(site.rows[0].value == "109" && site.rows[0].flag == "High")
        precondition(site.rows[0].unit == "mg/dL" && site.rows[0].reference == "70-99")
        precondition(site.date == nil)
        precondition(report.pages[4].contains("Calibration") && LabExtraction(pages: [report.pages[4]]).rows.isEmpty)
        try FileManager.default.removeItem(at: url)
        let retry = try await LabDocument.rescan(data: report.data, isPDF: true)
        precondition(retry.isPDF && retry.data == original && retry.pages.count == 5)
        precondition(retry.pages[1].isEmpty && !retry.warnings.isEmpty)

        let data = NSMutableData()
        let output = CGImageDestinationCreateWithData(data, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(output, scan, nil)
        precondition(CGImageDestinationFinalize(output))
        let photo = try await LabDocument.read(imageData: data as Data)
        precondition(!photo.isPDF && photo.data == data as Data && photo.pages.count == 1)
        if photo.warnings.contains(where: { $0.contains("couldn’t run") }) {
            precondition(!CommandLine.arguments.contains("--require-ocr"), "Vision unavailable")
            precondition(retry.pages[0].isEmpty && retry.warnings.contains { $0.contains("couldn’t run") })
            print("SKIP: Vision unavailable. Run with --require-ocr on a Mac with Vision access.")
        } else {
            let photoRetry = try await LabDocument.rescan(data: photo.data, isPDF: false)
            precondition(!photoRetry.isPDF && photoRetry.data == photo.data && photoRetry.pages.count == 1)
            for page in [report.pages[2], photo.pages[0], retry.pages[0], retry.pages[4], photoRetry.pages[0]] {
                let lines = page.split(separator: "\n")
                precondition(lines.contains { $0.contains("Glucose") && $0.contains("94") })
                precondition(lines.contains { $0.contains("Hemoglobin") && $0.contains("5.4") })
            }
            let recovered = LabExtraction(pages: retry.pages)
            precondition(recovered.rows.contains { $0.page == 5 && $0.name == "Glucose" && $0.value == "94" })
            try testTiltedScan()
            print("Scanned PDF, native PDF retry and PNG text recognition passed")
        }
        for invalid in [Data("invalid".utf8), Data(repeating: 0, count: 20 * 1_024 * 1_024 + 1)] {
            do {
                _ = try await LabDocument.read(imageData: invalid)
                preconditionFailure("Accepted invalid input")
            } catch { precondition(!error.localizedDescription.isEmpty) }
            for isPDF in [true, false] {
                do {
                    _ = try await LabDocument.rescan(data: invalid, isPDF: isPDF)
                    preconditionFailure("Accepted invalid retry input")
                } catch { precondition(!error.localizedDescription.isEmpty) }
            }
        }
        print("Lab document tests passed")
    }
}
