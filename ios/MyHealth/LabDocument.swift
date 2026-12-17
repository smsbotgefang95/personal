import Foundation
import CryptoKit
import ImageIO
import PDFKit
import Vision

/// A private, optional set of manually transcribed scans. The device stores
/// only sealed payloads. A renamed original works, a changed PDF cannot unlock
/// another file's values. Never merge these rows with OCR or model guesses.
enum LabScanIndex {
    static var url: URL {
        URL.applicationSupportDirectory.appending(path: "MyHealth/scan-index-v1.plist")
    }

    static func key(for pdf: Data) -> SymmetricKey {
        HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: SHA256.hash(data: pdf)),
                               info: Data("MyHealth.scan.v1".utf8), outputByteCount: 32)
    }

    struct Transcript: Codable {
        let date: String
        let rows: [Entry]
        struct Entry: Codable {
            let page: Int
            let label, value, unit, reference, flag: String
        }
    }

    static func lookup(pdf: Data, pages: Int, at url: URL) -> LabExtraction? {
        guard let bytes = try? Data(contentsOf: url), bytes.count <= 2_000_000,
              let records = try? PropertyListDecoder().decode([Data].self, from: bytes),
              records.count <= 100 else { return nil }
        #if os(iOS)
        var protectedURL = url
        var options = URLResourceValues()
        options.isExcludedFromBackup = true
        try? protectedURL.setResourceValues(options)
        try? FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: url.path)
        #endif
        let key = key(for: pdf)
        for record in records {
            guard let box = try? AES.GCM.SealedBox(combined: record),
                  let plain = try? AES.GCM.open(box, using: key),
                  let scan = try? JSONDecoder().decode(Transcript.self, from: plain),
                  let day = LabParser.collectionDate(in: ["Collected " + scan.date]),
                  !scan.rows.isEmpty, scan.rows.count <= 500 else { continue }
            var output = LabExtraction(pages: [])
            output.date = day
            var seen = Set<String>()
            for cell in scan.rows {
                let urine = cell.label.hasSuffix(" (urine)")
                let base = urine ? String(cell.label.dropLast(" (urine)".count)) : cell.label
                guard (1...pages).contains(cell.page),
                      let name = LabParser.annualName(base, urine: urine) else { return nil }
                let row = LabRow(name: name, value: cell.value, unit: cell.unit, reference: cell.reference,
                                 flag: cell.flag, page: cell.page,
                                 evidence: [cell.label, cell.value, cell.flag, cell.unit == "Unitless" ? "" : cell.unit,
                                            cell.reference].filter { !$0.isEmpty }.joined(separator: " "))
                guard row.validationMessage == nil, seen.insert(row.seriesID).inserted else { return nil }
                output.rows.append(row)
            }
            output.notes.append("This PDF matches a local transcription. Check the date and results against the original scan.")
            return output
        }
        return nil
    }
}

/// The original bytes stay intact. An empty string keeps an unreadable page in its
/// original position, so a result on the following page still opens the right page.
struct LabDocument: Sendable {
    let data: Data
    let isPDF: Bool
    let pages: [String]
    var warnings: [String]
    let hasNativeText: Bool
    var prepared: LabExtraction? = nil

    private static let byteLimit = 20 * 1_024 * 1_024
    private static let pageLimit = 25
    private static let scanEdge = 2_600
    private static let textLimit = 40_000

    private enum ReadError: String, LocalizedError {
        case inaccessible = "Can’t read this file. Download a copy to Files and select it again."
        case tooLarge = "Choose a file up to 20 MB. Split a larger report into smaller files."
        case tooManyPages = "Choose a PDF with 25 pages or fewer. Split longer reports into parts."
        case badPDF = "Can’t open this PDF. Download a fresh copy or try a photo of the report."
        case locked = "This PDF is protected. Choose an unlocked copy that allows text extraction."
        case badImage = "Choose a readable PDF, JPEG, PNG or HEIC file."
        case tooManyPixels = "This photo is too large to open safely. Crop it to the report and try again."
        var errorDescription: String? { rawValue }
    }

    // Nonisolated async entry points keep file I/O, PDFKit and Vision off the main actor.
    static func read(url: URL) async throws -> LabDocument {
        try Task.checkCancellation()
        guard url.isFileURL else { throw ReadError.inaccessible }
        let data = try fileData(url)
        try Task.checkCancellation()
        if data.prefix(1_024).range(of: Data("%PDF-".utf8)) != nil {
            return try readPDF(data)
        }
        return try await read(imageData: data)
    }

    private static func fileData(_ url: URL) throws -> Data {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            let info = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
            guard info.isRegularFile != false else { throw ReadError.inaccessible }
            guard (info.fileSize ?? 0) <= byteLimit else { throw ReadError.tooLarge }
            let file = try FileHandle(forReadingFrom: url)
            defer { try? file.close() }
            var data = Data()
            while let chunk = try file.read(upToCount: 256 * 1_024), !chunk.isEmpty {
                try Task.checkCancellation()
                guard data.count + chunk.count <= byteLimit else { throw ReadError.tooLarge }
                data.append(chunk)
            }
            return data
        } catch let error as ReadError {
            throw error
        } catch {
            try Task.checkCancellation()
            throw ReadError.inaccessible
        }
    }

    static func read(imageData: Data) async throws -> LabDocument {
        try readPhoto(imageData, retry: false)
    }

    static func scanSaved(_ data: Data, report: LabReport) async throws -> LabExtraction {
        try Task.checkCancellation()
        guard let format = report.attachment,
              report.fingerprint == SHA256.hash(data: data).map({ String(format: "%02x", $0) }).joined()
        else { throw LabIssue("The original doesn't match this report.") }
        let document = try format == .pdf ? readPDF(data, scanIndex: nil) : readPhoto(data, retry: false)
        let output = document.prepared ?? LabExtraction(pages: document.pages)
        if output.rows.isEmpty && document.hasNativeText {
            let retry = try await rescan(data: data, isPDF: true)
            return retry.prepared ?? LabExtraction(pages: retry.pages)
        }
        return output
    }

    static func readOriginal(_ data: Data, format: LabAttachment) async throws -> LabDocument {
        try Task.checkCancellation()
        return try format == .pdf ? readPDF(data) : readPhoto(data, retry: false)
    }

    /// A selectable layer can contain a plausible unit but omit the visible table.
    /// Retry from the exact same bytes, without reopening Files or mixing old and
    /// new text (which could combine results from different columns or pages).
    static func rescan(data: Data, isPDF: Bool) async throws -> LabDocument {
        try Task.checkCancellation()
        if isPDF { return try readPDF(data, forceOCR: true) }
        return try readPhoto(data, retry: true)
    }

    private static func readPhoto(_ imageData: Data, retry: Bool) throws -> LabDocument {
        try Task.checkCancellation()
        let result = try autoreleasepool {
            let source = try image(imageData, maxEdge: scanEdge)
            var first = try recognize(source, retry: retry)
            if LabParser.splitResultTable(first.text) {
                let limit = min(2000, max(source.width, source.height)*3/4)
                let second = try recognize(image(imageData, maxEdge: limit), retry: true)
                if LabParser.splitResultTable(second.text) { first.alternate = second.text }
            }
            return first
        }
        try Task.checkCancellation()
        return report(imageData, pdf: false, results: [result])
    }

    // Decode the primary photo at a bounded resolution and normalize EXIF orientation
    // once, identically for recognition and for the zoomable preview.
    fileprivate static func image(_ data: Data, maxEdge: Int) throws -> CGImage {
        guard data.count <= byteLimit else { throw ReadError.tooLarge }
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let type = CGImageSourceGetType(source) as String?,
              ["public.jpeg", "public.png", "public.heic", "public.heif"].contains(type),
              CGImageSourceGetCount(source) > 0 else { throw ReadError.badImage }
        let index = CGImageSourceGetPrimaryImageIndex(source)
        guard let info = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any],
              let width = info[kCGImagePropertyPixelWidth] as? Int,
              let height = info[kCGImagePropertyPixelHeight] as? Int,
              width > 0, height > 0 else { throw ReadError.badImage }
        guard max(width, height) <= 32_768, width * height <= 64_000_000 else { throw ReadError.tooManyPixels }
        let options: [CFString: Any] = [
            kCGImageSourceThumbnailMaxPixelSize: maxEdge,
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, index, options as CFDictionary)
        else { throw ReadError.badImage }
        return image
    }

    private struct PageText {
        var text = ""
        var scanned = false
        var incomplete = false
        var unavailable = false
        var alternate: String?
    }

    private static func report(_ data: Data, pdf: Bool, results: [PageText]) -> LabDocument {
        var warnings: [String] = []
        func source(_ matches: (PageText) -> Bool) -> String? {
            let numbers = results.indices.filter { matches(results[$0]) }.map { String($0 + 1) }
            guard !numbers.isEmpty else { return nil }
            if !pdf { return "this photo" }
            return (numbers.count == 1 ? "page " : "pages ") + numbers.joined(separator: ", ")
        }
        if let unavailable = source({ $0.unavailable }) {
            warnings.append("Text recognition couldn’t run for \(unavailable). Try again or add the results manually.")
        }
        if let missing = source({ $0.text.isEmpty && !$0.unavailable }) {
            warnings.append("No readable text on \(missing). Check the original or add results manually.")
        }
        if let partial = source({ !$0.text.isEmpty && $0.incomplete }) {
            warnings.append("Some text on \(partial) may be missing or unclear.")
        }
        if let scans = source({ !$0.text.isEmpty && $0.scanned }) {
            warnings.append("Text recognition was used for \(scans). Verify each number, decimal point and unit against the original.")
        }
        let pages = results.map(\.text)
        let scannedTables = Set(results.indices.filter {
            results[$0].scanned && LabParser.splitResultTable(pages[$0])
        }.map { $0 + 1 })
        var document = LabDocument(data: data, isPDF: pdf, pages: pages, warnings: warnings,
                                   hasNativeText: results.contains { !$0.scanned && !$0.text.isEmpty })
        if !scannedTables.isEmpty {
            var extraction = LabExtraction(pages: pages)
            let second = results.map { $0.alternate ?? $0.text }
            extraction.reconcileScan(LabExtraction(pages: second), pages: scannedTables)
            extraction.notes += LabParser.skippedTests(in: pages, found: extraction.rows)
            extraction.notes.append("OCR may have reconstructed damaged digits, labels or units from nearby text. Check them against the scan.")
            extraction.notes.append("Some rows, units or flags may be missing. Compare each page with the original before saving.")
            document.prepared = extraction
        }
        return document
    }

    static func readPDF(_ data: Data, forceOCR: Bool = false, scanIndex: URL? = LabScanIndex.url) throws -> LabDocument {
        guard data.count <= byteLimit else { throw ReadError.tooLarge }
        guard let document = PDFDocument(data: data) else { throw ReadError.badPDF }
        guard !document.isLocked, document.allowsCopying else { throw ReadError.locked }
        guard document.pageCount > 0 else { throw ReadError.badPDF }
        guard document.pageCount <= pageLimit else { throw ReadError.tooManyPages }
        if !forceOCR, let scanIndex, let prepared = LabScanIndex.lookup(pdf: data, pages: document.pageCount, at: scanIndex) {
            return LabDocument(data: data, isPDF: true, pages: Array(repeating: "", count: document.pageCount),
                               warnings: [], hasNativeText: false, prepared: prepared)
        }
        // Preserve tab boundaries and dates across all pages of portal summaries.
        if !forceOCR && document.page(at: 0)?.string?.localizedCaseInsensitiveContains("Medical Record") == true {
            var pages = [String]()
            for i in 0..<document.pageCount {
                try Task.checkCancellation()
                guard let page = document.page(at: i) else { break }
                pages.append(autoreleasepool { embeddedText(page) })
            }
            if pages.count == document.pageCount, LabParser.patientSummary(pages) != nil {
                return LabDocument(data: data, isPDF: true, pages: pages, warnings: [],
                                   hasNativeText: true, prepared: LabExtraction(pages: pages))
            }
        }
        var results: [PageText] = []
        for index in 0..<document.pageCount {
            try Task.checkCancellation()
            let result = try autoreleasepool { () throws -> PageText in
                guard let page = document.page(at: index) else { return PageText() }
                if forceOCR {
                    return try scanPage(page, retry: true)
                }
                let native = embeddedText(page)
                // A scanned sheet may have a selectable header or page number only.
                let units = #"\d[ \t]*(?:(?:H|L|High|Low)[ \t]+)?(?:%|[A-Za-zµμ]+/|fL\b|pg\b|sec\b)"#
                let urine = #"(?i)\b(?:ph|ketones?|(?:wbc|leukocyte)\s*esterase)[^\r\n]{0,14}\s+(?:negative|trace|[1-4]\s*\+|[0-9]+\.[0-9]+)"#
                if (LabParser.isScreening(native) || native.range(of: units, options: .regularExpression) != nil ||
                    native.range(of: urine, options: .regularExpression) != nil), !native.contains("\u{FFFD}") {
                    return PageText(text: native)
                }
                let scan = try scanPage(page, retry: false)
                if !scan.text.isEmpty || scan.unavailable {
                    if scan.unavailable { return PageText(text: native, unavailable: true) }
                    if LabParser.splitResultTable(scan.text) || scan.text.count > native.count || native.contains("\u{FFFD}") { return scan }
                }
                return PageText(text: native, incomplete: true)
            }
            results.append(result)
        }
        try Task.checkCancellation()
        return report(data, pdf: true, results: results)
    }

    private static func scanPage(_ page: PDFPage, retry: Bool) throws -> PageText {
        guard let image = rasterize(page) else { return PageText() }
        var first = try recognize(image, retry: retry)
        if LabParser.splitResultTable(first.text), let small = rasterize(page, edgeLimit: 2000) {
            let second = try recognize(small, retry: true)
            if LabParser.splitResultTable(second.text) { first.alternate = second.text }
        }
        return first
    }

    private static func embeddedText(_ page: PDFPage) -> String {
        let count = page.numberOfCharacters
        guard count > 0, count <= textLimit,
              let selection = page.selection(for: page.bounds(for: .cropBox)) else { return "" }
        let transform = page.transform(for: .cropBox)
        var referenceColumn: CGRect?
        let cells = selection.selectionsByLine().compactMap { line -> Cell? in
            guard var text = line.string else { return nil }
            // PDFKit can join a whole row into one line. Check the final word's
            // actual position before treating an undated Negative as a reference.
            func suffixBounds(_ suffix: String) -> CGRect? {
                guard text.hasSuffix(suffix), line.numberOfTextRanges(on: page) == 1 else { return nil }
                let span = line.range(at: 0, on: page)
                guard span.location != NSNotFound, span.length >= text.utf16.count else { return nil }
                let range = NSRange(location: span.location + text.utf16.count - suffix.utf16.count, length: suffix.utf16.count)
                guard let part = page.selection(for: range), part.string == suffix else { return nil }
                return part.bounds(for: page)
            }
            if text.contains("Previous Result") {
                referenceColumn = suffixBounds("Reference Interval")
            } else if let column = referenceColumn,
                      text.range(of: #"(?i)^(?:wbc\s*esterase|ketones?)\b.*\b(?:trace|[1-4]\s*\+)\s+abnormal\s+negative$"#,
                                 options: .regularExpression) != nil,
                      let cell = suffixBounds("Negative"), cell.midY < column.minY,
                      cell.minX >= column.minX, cell.maxX <= column.maxX {
                text = String(text.dropLast("Negative".count)) + "Reference Negative"
            }
            return Cell(text, line.bounds(for: page).applying(transform))
        }
        return table(cells)
    }

    private static func rasterize(_ page: PDFPage, edgeLimit: Int = scanEdge) -> CGImage? {
        let box = page.bounds(for: .cropBox).applying(page.transform(for: .cropBox))
        let edge = max(box.width, box.height)
        guard edge.isFinite, edge > 0, min(box.width, box.height) > 0 else { return nil }
        let width = Int(box.width / edge * CGFloat(edgeLimit))
        let height = Int(box.height / edge * CGFloat(edgeLimit))
        guard width > 0, height > 0,
              let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                      bytesPerRow: 0, space: CGColorSpaceCreateDeviceGray(),
                                      bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return nil }
        let rect = CGRect(x: 0, y: 0, width: width, height: height)
        context.setFillColor(gray: 1, alpha: 1)
        context.fill(rect)
        // Apply the scan resolution explicitly. A PDF drawing transform can leave
        // small pages centered at their original 72 dpi in a much larger bitmap.
        context.scaleBy(x: CGFloat(width) / box.width, y: CGFloat(height) / box.height)
        page.draw(with: .cropBox, to: context)
        return context.makeImage()
    }

    // A one-degree tilt can move the rightmost column by a full row.
    // Find the rotation that concentrates the ink into horizontal baselines.
    // Score a small thumbnail; rotate only the working bitmap, never the file.
    private static func deskew(_ image: CGImage) -> CGImage {
        let scale = min(1, 1050 / CGFloat(max(image.width, image.height)))
        let w = Int(CGFloat(image.width) * scale), h = Int(CGFloat(image.height) * scale)
        let gray = CGColorSpaceCreateDeviceGray()
        guard w > 160, h > 160,
              let small = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
                                    space: gray, bitmapInfo: CGImageAlphaInfo.none.rawValue),
              let pixels = small.data?.assumingMemoryBound(to: UInt8.self) else { return image }
        small.interpolationQuality = .medium
        small.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        var ink = [(Int,Int)]()
        for y in (h/16)..<(h-h/16) {
            for x in stride(from: w/40, to: w-w/40, by: 2) where pixels[y*w+x] < 155 {
                ink.append((x-w/2,y+64))
            }
        }
        guard ink.count > 600, ink.count < w*h/6 else { return image }
        func score(_ slope: Int) -> Int {
            var bins = [Int](repeating: 0, count: h+128)
            var sum = 0
            for (x,y) in ink {
                let i = y + ((x*slope + 512) >> 10)
                sum += bins[i]
                bins[i] += 1
            }
            return sum
        }
        let original = score(0)
        var best = original, slope = 0
        for step in stride(from: -80, through: 80, by: 4) {
            let s = score(step)
            if s > best { best = s; slope = step }
        }
        for step in (slope-3)...(slope+3) {
            let s = score(step)
            if s > best { best = s; slope = step }
        }
        guard slope != 0, best > original + original/30 else { return image }
        let width = image.width, height = image.height
        guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                      bytesPerRow: 0, space: gray, bitmapInfo: CGImageAlphaInfo.none.rawValue)
        else { return image }
        let rect = CGRect(x: 0, y: 0, width: width, height: height)
        context.setFillColor(gray: 1, alpha: 1)
        context.fill(rect)
        context.translateBy(x: rect.midX, y: rect.midY)
        context.rotate(by: -atan(CGFloat(slope)/1024))
        context.translateBy(x: -rect.midX, y: -rect.midY)
        context.draw(image, in: rect)
        return context.makeImage() ?? image
    }

    private static func recognize(_ source: CGImage, retry: Bool = false) throws -> PageText {
        try Task.checkCancellation()
        let image = deskew(source)
        let request = VNRecognizeTextRequest()
        request.minimumTextHeight = 0.004
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false // Keep abbreviations and numeric values as read.
        // Short codes and columns of digits can confuse automatic language
        // detection. Retry English lab forms without automatic script selection.
        request.automaticallyDetectsLanguage = !retry
        if retry { request.recognitionLanguages = ["en-US"] }
        do {
            try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
        } catch {
            try Task.checkCancellation()
            return PageText(unavailable: true)
        }
        try Task.checkCancellation()
        let results = request.results ?? []
        var partial = results.count > 3_000
        let cells = results.prefix(3_000).compactMap { item -> Cell? in
            guard let token = item.topCandidates(1).first else { partial = true; return nil }
            if token.confidence < 0.5 { partial = true }
            return Cell(token.string, VNImageRectForNormalizedRect(item.boundingBox, image.width, image.height))
        }
        let text = table(cells, image: image)
        return PageText(text: String(text.prefix(textLimit)), scanned: true, incomplete: partial || text.count > textLimit)
    }

    private struct Cell {
        let text: String
        let rect: CGRect

        init?(_ string: String, _ rect: CGRect) {
            let text = string.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty, !rect.isEmpty, rect.midX.isFinite, rect.midY.isFinite else { return nil }
            self.text = text
            self.rect = rect
        }
    }

    // A raised Labcorp site marker can become its own line or the first, unusually
    // small cell anchoring the line. Attach it only when geometry identifies one
    // adjacent label. A full-size "01" or a number in a result column stays put.
    private static func alignSiteMarkers(_ cells: [Cell]) -> [Cell] {
        let markers = cells.indices.filter { ["01", "02", "⁰¹", "⁰²"].contains(cells[$0].text) }
        guard !markers.isEmpty, markers.count <= 200 else { return cells }
        var aligned = cells
        for index in markers {
            let marker = cells[index].rect
            let labels = cells.filter { cell in
                let gap = marker.minX - cell.rect.maxX
                return marker.height < cell.rect.height * 0.85
                    && marker.midY > cell.rect.midY && marker.minY < cell.rect.maxY
                    && gap >= -0.2 * cell.rect.height && gap <= 0.8 * cell.rect.height
                    && cell.text.contains(where: \.isLetter)
            }
            guard labels.count == 1, let label = labels.first else { continue }
            let bounds = marker.offsetBy(dx: 0, dy: label.rect.midY - marker.midY)
            if let moved = Cell(cells[index].text, bounds) { aligned[index] = moved }
        }
        return aligned
    }

    // Both PDFKit and Vision can return a whole name column before a result column.
    // Rejoin by the visual line first, then sort its cells from left to right.
    // Vision often omits a single symbol in a wide, otherwise blank column.
    // Read the ink only on recognized split-column forms, at the row baseline.
    private struct ScanInk {
        let bytes: CFData
        let stride, w, h: Int
        let flagX: Int?
        init?(_ image: CGImage?, cells: [Cell]) {
            guard let image, image.height >= 1000, image.bitsPerPixel == 8, image.bitsPerComponent == 8,
                  let data = image.dataProvider?.data,
                  CFDataGetLength(data) >= image.bytesPerRow * image.height else { return nil }
            bytes = data
            stride = image.bytesPerRow
            w = image.width
            h = image.height
            flagX = cells.first { $0.text.lowercased() == "flag" }.map { Int($0.rect.minX) }
        }

        struct Mark {
            var x, y, right, bottom: Int
            var width: Int { right-x+1 }
            var height: Int { bottom-y+1 }
        }

        // Group occupied columns, dropping isolated specks and horizontal rules.
        func marks(_ start: Int, _ end: Int, _ center: Int, gap: Int) -> [Mark] {
            let radius = h/185
            guard start >= 0, end <= w, start < end, center >= radius, center+radius < h else { return [] }
            let p = CFDataGetBytePtr(bytes)!
            let lines = (center-radius...center+radius).filter { y in
                var count = 0
                for x in start..<end where p[y*stride+x] < 155 { count += 1 }
                return count*4 < (end-start)*3
            }
            var groups = [Mark]()
            for x in start..<end {
                let ys = lines.filter { p[$0*stride+x] < 155 }
                guard ys.count >= 2 else { continue }
                if var last = groups.last, x-last.right <= gap {
                    last.right = x
                    last.y = min(last.y,ys.first!)
                    last.bottom = max(last.bottom,ys.last!)
                    groups[groups.count-1] = last
                } else {
                    groups.append(Mark(x:x,y:ys.first!,right:x,bottom:ys.last!))
                }
            }
            return groups
        }

        func symbol(_ m: Mark, percent: Bool) -> String? {
            guard (h/245...h/105).contains(m.width), (h/190...h/96).contains(m.height) else { return nil }
            let p = CFDataGetBytePtr(bytes)!
            var widths = [Int](), rightStem = 0, nw = 0, se = 0, sw = 0, ne = 0
            for y in m.y...m.bottom {
                let row = (m.x...m.right).filter { p[y*stride+$0] < 155 }
                let v = (y-m.y)*100/m.height
                widths.append(row.count)
                if (23...65).contains(v), row.contains(where: { ($0-m.x)*3 >= 2*m.width }) { rightStem += 1 }
                for x in row {
                    let u = (x-m.x)*100/m.width
                    if v < 34 { if u < 40 { nw += 1 }; if u > 85 { ne += 1 } }
                    if v > 60 { if u > 55 { se += 1 }; if u < 13 { sw += 1 } }
                }
            }
            let mid = widths[m.height/3...m.height*2/3].max()!
            let foot = widths.suffix(m.height/4).max()!
            if percent {
                return nw >= 4 && se >= 4 && ne <= 5 && sw <= 5 && mid*10 < m.width*8 ? "%" : nil
            }
            if foot*4 >= m.width*3 && widths[m.height/4...m.height/2].max()!*2 < m.width && rightStem <= m.height/4 { return "L" }
            guard mid*10 >= m.width*6 else { return nil }
            let top = (m.y+m.height/6...m.y+m.height/3).map { y -> Int in
                let row = (m.x...m.right).filter { p[y*stride+$0] < 155 }
                return row.isEmpty ? 0 : row.last!-row.first!+1
            }.max()!
            if top*10 <= m.width*7 && foot > 0 { return "A" }
            if top*4 >= m.width*3 && rightStem >= m.height/4 && mid*5 >= m.width*4 { return "H" }
            return nil
        }

        // Compare resampled ink masks within one page and font. An unknown
        // digit needs both a strong match and separation from other digits.
        func overlap(_ a: Mark, _ b: Mark) -> Double {
            let p = CFDataGetBytePtr(bytes)!
            var common = 0, total = 0
            for i in 0..<a.height {
                let y = b.y + (2*i+1)*b.height/(2*a.height)
                for j in 0..<a.width {
                    let x = b.x + (2*j+1)*b.width/(2*a.width)
                    let l = p[(a.y+i)*stride+a.x+j] < 155
                    let r = p[y*stride+x] < 155
                    if l { total += 1 }
                    if r { total += 1 }
                    if l && r { common += 2 }
                }
            }
            return Double(common)/Double(max(1,total))
        }

        func digits(_ cell: Cell) -> [Mark] {
            marks(Int(cell.rect.minX)-2, Int(cell.rect.maxX)+2, h-Int(cell.rect.midY),gap:2)
                .filter { $0.height >= h/180 && $0.width >= h/350 }
        }

        func repairDigit(_ cell: Cell, page: [Cell]) -> String? {
            let parts = digits(cell)
            guard parts.count == cell.text.count, let target = parts.last else { return nil }
            var scores = [Character:Double]()
            for other in page where abs(other.rect.minX-cell.rect.minX) < CGFloat(w)/70 &&
                    (2...6).contains(other.text.count) && other.text.allSatisfy({ $0.isNumber || $0 == "." }) {
                let numbers = other.text.filter(\.isNumber)
                let samples = digits(other)
                guard samples.count == numbers.count else { continue }
                for (n,mark) in zip(numbers,samples) {
                    scores[n] = max(scores[n] ?? 0,overlap(target,mark))
                }
            }
            let ranked = scores.sorted { $0.value > $1.value }
            guard ranked.count >= 5, ranked[0].value > 0.60, ranked[0].value-ranked[1].value > 0.09 else { return nil }
            return String(cell.text.dropLast()) + String(ranked[0].key)
        }

        func matchesMilli(_ cell: Cell, page: [Cell]) -> Bool {
            func initial(_ c: Cell) -> Mark? {
                let x = Int(c.rect.minX)
                return marks(x,x+w/63,h-Int(c.rect.midY),gap:2).first
            }
            guard let target = initial(cell), target.width >= w/125 else { return false }
            var matches = 0
            for other in page where other.text.lowercased() == "mg/dl" &&
                    abs(other.rect.minX-cell.rect.minX) < CGFloat(w)/90 {
                if let m = initial(other), abs(m.width-target.width) <= 2, overlap(target,m) >= 0.58 {
                    matches += 1
                }
            }
            return matches >= 2
        }

        func read(_ cells: [Cell], page: [Cell]) -> String? {
            // A clipped pH label may leave only the final H. Preserve it
            // for contextual validation against the adjacent urinalysis rows.
            if let first = cells.first, (0.26...0.37).contains(first.rect.minX/CGFloat(w)),
               first.text.range(of: #"^\d\.\d$"#,options:.regularExpression) != nil,
               cells.count >= 2, cells[1].text.contains("-") {
                let marks = marks(0,w/10,h-Int(first.rect.midY),gap:2)
                if let last = marks.last, last.right < w/10, symbol(last,percent:false) == "H" {
                    return (["H"]+cells.map(\.text)).joined(separator:"\t")
                }
            }
            guard let label = cells.first, label.rect.minX < CGFloat(w)*0.24,
                  let value = cells.first(where: { (0.26...0.55).contains($0.rect.minX/CGFloat(w)) }),
                  cells.count >= 3, cells[1].rect == value.rect,
                  cells.contains(where: { $0.rect.minX > CGFloat(w)*0.56 }) else { return nil }
            let y = h-Int(value.rect.midY)
            let out = value.rect.minX > CGFloat(w)*(flagX == nil ? 0.39 : 0.45)
            var changed = false
            var result = value.text
            if !label.text.lowercased().contains("cells"), result.range(of: #"^\d[-,]\d$"#, options: .regularExpression) != nil {
                let parts = marks(Int(value.rect.minX)-2,Int(value.rect.maxX)+2,y,gap:2)
                if parts.count == 3, parts[0].height > h/200, parts[2].height > h/200,
                   parts[1].height < h/270, parts[1].width < h/240,
                   parts[1].y > min(parts[0].y,parts[2].y) + min(parts[0].height,parts[2].height)*2/3 {
                    result = String(result.prefix(1)) + "." + result.suffix(1)
                    changed = true
                }
            }
            // Reject a leading digit that overlaps a vertical rule. Let the
            // independent scan recover this row if it can separate the ink.
            if flagX != nil, result.first == "1", result.contains("."), result.count >= 4, value.rect.width < CGFloat(result.count*h)/230,
               y > h/95, y+h/95 < h {
                let p = CFDataGetBytePtr(bytes)!
                let left = Int(value.rect.minX)
                if (left..<min(w,left+h/350)).contains(where: { x in
                    (y-h/95...y+h/95).allSatisfy { p[$0*stride+x] < 155 }
                }) { return "" }
            }
            if result.last == "€", result.dropLast().allSatisfy(\.isNumber),
               let read = repairDigit(value,page:page) {
                result = read
                changed = true
            }
            var fields = [label.text,result]
            var rest = cells.filter { $0.rect.minX > value.rect.minX }
            if label.text == "BUN", let i = rest.firstIndex(where: { $0.text.lowercased() == "ng/dl" }),
               matchesMilli(rest[i],page:page), let unit = Cell("mg/dL",rest[i].rect) {
                rest[i] = unit
                changed = true
            }
            if !out, let note = rest.firstIndex(where: {
                $0.rect.height > value.rect.height*3 && $0.text.range(of: #"\d+/\d+/\d+"#,options:.regularExpression) != nil
            }) {
                rest.remove(at: note)
                changed = true
            }
            if out, let mark = marks(flagX ?? w*39/100, flagX.map { $0+w/26 } ?? w*55/100,y,gap:h/500).last,
               mark.x > Int(value.rect.minX)+h/60,
               (mark.x >= Int(value.rect.maxX)-h/300 || result.hasSuffix(" I")), let flag = symbol(mark,percent:false),
               !rest.contains(where: { ["H","A","L"].contains($0.text) }) {
                if fields[1].hasSuffix(" I") { fields[1].removeLast(2) }
                if !fields[1].contains(" ") {
                    fields.append(flag)
                    rest.removeAll { ["<","ㅐ","I","*"].contains($0.text) && $0.rect.minX < CGFloat(w)*0.64 }
                    changed = true
                }
            }
            let key = label.text.lowercased().trimmingCharacters(in: CharacterSet(charactersIn:" %:"))
            if ["hematocrit","hct","rdw","monocytes","basophils","eosinophils","lymphocytes","neutrophils","immature granulocytes"].contains(key),
               (!label.text.hasSuffix("%") || rest.contains(where: { $0.text == "응" })), !rest.contains(where: { $0.text.contains("%") }),
               let mark = marks(flagX.map { $0+w/21 } ?? w*57/100,flagX.map { $0+w/11 } ?? w*78/100,y,gap:h/500).last,
               symbol(mark,percent:true) != nil {
                fields[0] = label.text.trimmingCharacters(in: CharacterSet(charactersIn:" :"))
                rest.removeAll { $0.text == "응" }
                fields.append("%")
                changed = true
            }
            guard changed else { return nil }
            fields += rest.map(\.text)
            return fields.joined(separator:"\t")
        }
    }

    private static func table(_ cells: [Cell], image: CGImage? = nil) -> String {
        var rows: [[Cell]] = []
        for cell in alignSiteMarkers(cells).sorted(by: { $0.rect.midY > $1.rect.midY }) {
            if let first = rows.last?.first,
               first.rect.midY - cell.rect.midY < 0.6 * min(first.rect.height, cell.rect.height) {
                rows[rows.count - 1].append(cell)
            } else {
                rows.append([cell])
            }
        }
        let ink = ScanInk(image,cells:cells)
        var active = false
        return rows.map { row in
            var line = ""
            var previous: CGRect?
            let ordered = row.sorted { $0.rect.minX < $1.rect.minX }
            for cell in ordered {
                if let previous {
                    line += cell.rect.minX - previous.maxX > 0.8 * cell.rect.height ? "\t" : " "
                }
                line += cell.text
                previous = cell.rect
            }
            if active, let adjusted = ink?.read(ordered, page: cells) { return adjusted }
            if !active, ink != nil { active = LabParser.splitResultTable(line) }
            return line
        }.joined(separator: "\n")
    }
}

#if canImport(UIKit)
import SwiftUI
import UIKit

struct LabDocumentPreview: View {
    let data: Data
    let isPDF: Bool
    let page: Int

    var body: some View {
        Group {
            if isPDF {
                PDFPreview(data: data, page: page)
            } else {
                PhotoPreview(data: data)
            }
        }.id(data)
    }
}

private struct PDFPreview: UIViewRepresentable {
    let data: Data
    let page: Int

    func makeUIView(context: Context) -> Viewer {
        let view = Viewer()
        view.delegate = view
        view.displayMode = .singlePageContinuous
        view.displayDirection = .vertical
        view.backgroundColor = .secondarySystemBackground
        guard let document = PDFDocument(data: data), !document.isLocked, document.pageCount > 0 else {
            let message = UILabel(frame: view.bounds)
            message.text = "Couldn’t open the original PDF."
            message.textAlignment = .center
            message.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            view.addSubview(message)
            return view
        }
        view.document = document
        view.autoScales = true
        return view
    }

    func updateUIView(_ view: Viewer, context: Context) {
        guard view.requestedPage != page else { return }
        view.requestedPage = page
        view.needsJump = true
        view.setNeedsLayout()
    }

    final class Viewer: PDFView, PDFViewDelegate {
        var requestedPage: Int?
        var needsJump = false

        override func layoutSubviews() {
            super.layoutSubviews()
            // Wait for the sheet to have a size. Don't reset manual scrolling on redraw.
            guard needsJump, !bounds.isEmpty, let document, document.pageCount > 0 else { return }
            needsJump = false
            let number = min(max(1, requestedPage ?? 1), document.pageCount)
            if let page = document.page(at: number - 1) { go(to: page) }
        }

        // Report links must not launch the browser or open external documents.
        func pdfViewWillClick(onLink sender: PDFView, with url: URL) {}
        func pdfViewOpenPDF(_ sender: PDFView, forRemoteGoToAction action: PDFActionRemoteGoTo) {}

        override func perform(_ action: PDFAction) {
            if action is PDFActionGoTo { super.perform(action) }
        }
    }
}

private struct PhotoPreview: UIViewRepresentable {
    let data: Data

    func makeUIView(context: Context) -> Viewer {
        let view = Viewer()
        view.backgroundColor = .secondarySystemBackground
        view.contentInsetAdjustmentBehavior = .never
        view.delegate = view
        view.addSubview(view.photo)
        view.load(data)
        return view
    }

    func updateUIView(_ view: Viewer, context: Context) {}

    final class Viewer: UIScrollView, UIScrollViewDelegate {
        let photo = UIImageView()
        private var fittedSize = CGSize.zero

        func load(_ data: Data) {
            let spinner = UIActivityIndicatorView(style: .medium)
            spinner.frame = bounds
            spinner.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            addSubview(spinner)
            spinner.startAnimating()
            Task { [weak self] in
                let cg = await Task.detached(priority: .userInitiated) {
                    try? LabDocument.image(data, maxEdge: 3_840)
                }.value
                guard let self else { return }
                spinner.removeFromSuperview()
                guard let cg else {
                    let error = UILabel(frame: bounds)
                    error.text = "Couldn’t open the original photo."
                    error.textAlignment = .center
                    error.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                    addSubview(error)
                    return
                }
                let image = UIImage(cgImage: cg)
                photo.image = image
                photo.frame = CGRect(origin: .zero, size: image.size)
                contentSize = image.size
                setNeedsLayout()
            }
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            guard let size = photo.image?.size, !bounds.isEmpty, fittedSize != bounds.size else { return }
            fittedSize = bounds.size
            let fit = min(bounds.width / size.width, bounds.height / size.height)
            maximumZoomScale = max(2, fit * 8)
            minimumZoomScale = fit
            zoomScale = fit
            centerPhoto()
        }

        func viewForZooming(in scrollView: UIScrollView) -> UIView? { photo }
        func scrollViewDidZoom(_ scrollView: UIScrollView) { centerPhoto() }

        private func centerPhoto() {
            let x = max(0, (bounds.width - contentSize.width) / 2)
            let y = max(0, (bounds.height - contentSize.height) / 2)
            contentInset = UIEdgeInsets(top: y, left: x, bottom: y, right: x)
        }
    }
}
#endif
