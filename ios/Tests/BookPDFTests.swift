// From repo root: xcrun swiftc ios/LifeEvents/BookPDF.swift ios/Tests/BookPDFTests.swift -o /tmp/check-book && /tmp/check-book "$(mktemp -d)"
import Foundation
import PDFKit
import ImageIO

@main struct BookPDFTests {
    static func main() throws {
        let folder = URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true)
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
        let font = URL(fileURLWithPath:"ios/LifeEvents/Web/fonts/SourceHanSerifCN-Bold.otf")
        let photo = folder.appendingPathComponent("fixture.jpg")
        let g = CGContext(data:nil,width:2400,height:1600,bitsPerComponent:8,bytesPerRow:0,
                          space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
        g.setFillColor(CGColor(red:0.2,green:0.5,blue:0.6,alpha:1));g.fill(CGRect(x:0,y:0,width:2400,height:1600))
        g.setFillColor(CGColor(red:1,green:0.7,blue:0.2,alpha:1));g.fillEllipse(in:CGRect(x:1000,y:600,width:400,height:400))
        let target = CGImageDestinationCreateWithURL(photo as CFURL,"public.jpeg" as CFString,1,nil)!
        CGImageDestinationAddImage(target,g.makeImage()!,[kCGImagePropertyExifDictionary:[kCGImagePropertyExifUserComment:"DO-NOT-EXPORT"]] as CFDictionary)
        precondition(CGImageDestinationFinalize(target))
        for (format,size) in BookPDF.sizes {
            let sections:[BookPDF.Part] = [
                .init(title:"At the garden gate",body:"天黑了，厨房的灯亮了。\n\nThe kitchen light came on at dusk.",photo:nil),
                .init(title:"Photo",body:"Our favorite summer · 夏天",photo:"fixture.jpg"),
                .init(title:"A long chapter",body:String(repeating:"山川湖海 · The last train home. ",count:165)+"The end.",photo:nil)]
            let b=BookPDF(format:format,title:"The Long Way Home",subtitle:"回家的路",parts:sections,confirmed:true)
            let bytes=try b.render(fontURL:font){_ in photo}
            precondition(bytes.range(of:Data("DO-NOT-EXPORT".utf8))==nil)
            let doc=PDFDocument(data:bytes)!
            precondition(doc.pageCount>6)
            for n in 0..<doc.pageCount {
                let bounds=doc.page(at:n)!.bounds(for:.mediaBox)
                precondition(abs(bounds.width-size.width)<0.1 && abs(bounds.height-size.height)<0.1)
            }
            let text = doc.string!.components(separatedBy:.whitespacesAndNewlines).joined()
            precondition(text.contains("回家的路") && text.contains("天黑了，厨房的灯亮了。") && text.contains("Theend."))
            try bytes.write(to:folder.appendingPathComponent(format+".pdf"))
            do { _ = try b.render(fontURL:font){_ in nil}; fatalError("missing photo accepted") }
            catch BookPDF.Failure.unavailablePhoto {}
            print(format,doc.pageCount)
        }
        let archive = BookPDF(format:"Memoir",title:"<script>家</script>",subtitle:"&",parts:[
            .init(title:"Photo",body:"家庭",photo:"fixture.jpeg"),
            .init(title:"Video",body:"",photo:"clip.mp4")],confirmed:true)
        let video = folder.appendingPathComponent("clip.mp4")
        try Data("synthetic video bytes".utf8).write(to:video)
        let output = try archive.archive { $0 == "fixture.jpeg" ? photo : video }
        try output.write(to:folder.appendingPathComponent("archive.zip"))
        do { _ = try archive.archive { _ in nil }; fatalError("missing original accepted") }
        catch BookPDF.Failure.unavailablePhoto {}
        let denied = BookPDF(format:"A4",title:"Test",subtitle:"",parts:[.init(title:"Intro",body:"Text",photo:nil)],confirmed:false)
        do { _ = try denied.archive { _ in nil }; fatalError("unapproved archive") }
        catch BookPDF.Failure.invalid {}
        do { _ = try denied.render(fontURL:font){_ in nil}; fatalError("confirmation missing") }
        catch BookPDF.Failure.invalid {}
    }
}
