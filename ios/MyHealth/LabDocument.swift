import Foundation
import ImageIO
import PDFKit
import Vision

/// The original bytes stay intact. An empty string keeps an unreadable page in its
/// original position, so a result on the following page still opens the right page.
struct LabDocument: Sendable {
    let data: Data
    let isPDF: Bool
    let pages: [String]
    var warnings: [String]
    let hasNativeText: Bool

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
            try recognize(image(imageData, maxEdge: scanEdge), retry: retry)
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
        return LabDocument(data: data, isPDF: pdf, pages: results.map(\.text), warnings: warnings,
                           hasNativeText: results.contains { !$0.scanned && !$0.text.isEmpty })
    }

    private static func readPDF(_ data: Data, forceOCR: Bool = false) throws -> LabDocument {
        guard data.count <= byteLimit else { throw ReadError.tooLarge }
        guard let document = PDFDocument(data: data) else { throw ReadError.badPDF }
        guard !document.isLocked, document.allowsCopying else { throw ReadError.locked }
        guard document.pageCount > 0 else { throw ReadError.badPDF }
        guard document.pageCount <= pageLimit else { throw ReadError.tooManyPages }
        var results: [PageText] = []
        for index in 0..<document.pageCount {
            try Task.checkCancellation()
            let result = try autoreleasepool { () throws -> PageText in
                guard let page = document.page(at: index) else { return PageText() }
                if forceOCR {
                    guard let image = rasterize(page) else { return PageText() }
                    return try recognize(image, retry: true)
                }
                let native = embeddedText(page)
                // A scanned sheet may have a selectable header or page number only.
                let units = #"\d[ \t]*(?:(?:H|L|High|Low)[ \t]+)?(?:%|[A-Za-zµμ]+/|fL\b|pg\b|sec\b)"#
                let urine = #"(?i)\b(?:ph|ketones?|(?:wbc|leukocyte)\s*esterase)[^\r\n]{0,14}\s+(?:negative|trace|[1-4]\s*\+|[0-9]+\.[0-9]+)"#
                if (LabParser.isScreening(native) || native.range(of: units, options: .regularExpression) != nil ||
                    native.range(of: urine, options: .regularExpression) != nil), !native.contains("\u{FFFD}") {
                    return PageText(text: native)
                }
                if let image = rasterize(page) {
                    let scan = try recognize(image)
                    if scan.unavailable { return PageText(text: native, unavailable: true) }
                    if scan.text.count > native.count || native.contains("\u{FFFD}") { return scan }
                }
                return PageText(text: native, incomplete: true)
            }
            results.append(result)
        }
        try Task.checkCancellation()
        return report(data, pdf: true, results: results)
    }

    private static func embeddedText(_ page: PDFPage) -> String {
        let count = page.numberOfCharacters
        guard count > 0, count <= textLimit,
              let selection = page.selection(for: page.bounds(for: .cropBox)) else { return "" }
        let transform = page.transform(for: .cropBox)
        let cells = selection.selectionsByLine().compactMap { line -> Cell? in
            guard let text = line.string else { return nil }
            return Cell(text, line.bounds(for: page).applying(transform))
        }
        return table(cells)
    }

    private static func rasterize(_ page: PDFPage) -> CGImage? {
        let box = page.bounds(for: .cropBox).applying(page.transform(for: .cropBox))
        let edge = max(box.width, box.height)
        guard edge.isFinite, edge > 0, min(box.width, box.height) > 0 else { return nil }
        let width = Int(box.width / edge * CGFloat(scanEdge))
        let height = Int(box.height / edge * CGFloat(scanEdge))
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

    private static func recognize(_ image: CGImage, retry: Bool = false) throws -> PageText {
        try Task.checkCancellation()
        let request = VNRecognizeTextRequest()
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
        let text = table(cells)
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
    private static func table(_ cells: [Cell]) -> String {
        var rows: [[Cell]] = []
        for cell in alignSiteMarkers(cells).sorted(by: { $0.rect.midY > $1.rect.midY }) {
            if let first = rows.last?.first,
               first.rect.midY - cell.rect.midY < 0.6 * min(first.rect.height, cell.rect.height) {
                rows[rows.count - 1].append(cell)
            } else {
                rows.append([cell])
            }
        }
        return rows.map { row in
            var line = ""
            var previous: CGRect?
            for cell in row.sorted(by: { $0.rect.minX < $1.rect.minX }) {
                if let previous {
                    line += cell.rect.minX - previous.maxX > 0.8 * cell.rect.height ? "\t" : " "
                }
                line += cell.text
                previous = cell.rect
            }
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
