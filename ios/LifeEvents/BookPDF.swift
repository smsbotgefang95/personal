import Foundation
import CoreText
import ImageIO
import CoreGraphics

// The renderer has no journal or network access. Its input contains only
// explicitly selected pages and photo names resolved by the native host.
struct BookPDF: Decodable {
    struct Part: Decodable {
        let title: String
        let body: String
        let photo: String?
    }
    let format: String
    let title: String
    let subtitle: String
    let parts: [Part]
    let confirmed: Bool

    enum Failure: Error { case invalid, unavailablePhoto, oversizedTitle }
    static let sizes: [String: CGSize] = [
        "A4": CGSize(width:595.28,height:841.89),
        "US Letter": CGSize(width:612,height:792),
        "Memoir": CGSize(width:432,height:648),
        "Square": CGSize(width:576,height:576)
    ]
    private struct Line {
        let text: CTLine
        let x: CGFloat
        let y: CGFloat
    }
    private struct Page {
        var lines: [Line] = []
        var photo: String?
    }
    func render(fontURL: URL, resolve: (String) -> URL?) throws -> Data {
        guard confirmed, let size = Self.sizes[format], !title.isEmpty, !parts.isEmpty,
              let provider = CGDataProvider(url: fontURL as CFURL), let face = CGFont(provider)
        else { throw Failure.invalid }
        let w = size.width, h = size.height, inset: CGFloat = w < 500 ? 42 : 52
        let width = w - 2 * inset
        let ink = CGColor(red:0.09,green:0.21,blue:0.20,alpha:1)
        let gold = CGColor(red:0.61,green:0.30,blue:0.10,alpha:1)
        let paper = CGColor(red:1,green:0.987,blue:0.95,alpha:1)
        let pine = CGColor(red:0.09,green:0.32,blue:0.29,alpha:1)
        func lines(_ string: String, _ pt: CGFloat, _ color: CGColor, _ available: CGFloat) -> [CTLine] {
            let song = CTFontCreateWithName("STSongti-SC-Bold" as CFString,pt,nil)
            let fallback = CTFontCreateWithName("PingFangSC-Semibold" as CFString,pt,nil)
            let font = [song,fallback].first { (CTFontCopyPostScriptName($0) as String).hasPrefix("STSongti") ||
                (CTFontCopyPostScriptName($0) as String).hasPrefix("PingFang") } ?? CTFontCreateWithGraphicsFont(face,pt,nil,nil)
            let attr: [NSAttributedString.Key:Any] = [
                NSAttributedString.Key(kCTFontAttributeName as String):font,
                NSAttributedString.Key(kCTForegroundColorAttributeName as String):color
            ]
            let text = NSAttributedString(string:string,attributes:attr)
            let setter = CTTypesetterCreateWithAttributedString(text)
            var start = 0, result: [CTLine] = []
            while start < text.length {
                let count = CTTypesetterSuggestLineBreak(setter,start,Double(available))
                let length = count > 0 ? count : (string as NSString).rangeOfComposedCharacterSequence(at:start).length
                result.append(CTTypesetterCreateLine(setter,CFRange(location:start,length:length)))
                start += length
            }
            return result
        }
        func single(_ t: String, _ pt: CGFloat, _ color: CGColor, _ x: CGFloat, _ y: CGFloat) -> Line {
            Line(text:lines(t,pt,color,w)[0],x:x,y:y)
        }
        func centered(_ text: CTLine, _ y: CGFloat) -> Line {
            Line(text:text,x:inset+CGFloat(CTLineGetPenOffsetForFlush(text,0.5,Double(width))),y:y)
        }
        let front = lines(title,27,paper,width)
        let sub = lines(subtitle,15,paper,width)
        guard CGFloat(front.count)*39+CGFloat(sub.count)*24 < h*0.49 else { throw Failure.oversizedTitle }
        var content: [Page] = [], toc: [Page] = []
        var starts: [(String,Int)] = []
        for part in parts {
            starts.append((part.title,content.count))
            var page = Page(), y = inset+20
            func write(_ run: [CTLine], step: CGFloat) {
                for (i,line) in run.enumerated() {
                    if y > h-inset-18 || (run.count-i==2 && y+step > h-inset-18 && page.lines.count>2) {
                        content.append(page)
                        page = Page()
                        y = inset+20
                    }
                    page.lines.append(Line(text:line,x:inset,y:y))
                    y += step
                }
            }
            write(lines(part.title,21,pine,width),step:32)
            y += 14
            if let photo = part.photo {
                guard resolve(photo) != nil else { throw Failure.unavailablePhoto }
                if y > inset+80 { content.append(page); page = Page() }
                page.photo = photo
                y = h*0.70+26
            }
            write(lines(part.body,13,ink,width),step:22)
            if !page.lines.isEmpty || page.photo != nil { content.append(page) }
        }
        // Paginate the index first. Its length determines every page number.
        var entries: [(Int,CGFloat,Int)] = []
        var y = h
        for (name,offset) in starts {
            let run = lines(name,13,ink,width-48)
            if y+CGFloat(run.count)*21 > h-inset-16 { y = h }
            for (n,line) in run.enumerated() {
                if y > h-inset-16 {
                    toc.append(Page(lines:[single("Contents",24,pine,inset,inset+22)]))
                    y = inset+72
                }
                if n==0 { entries.append((toc.count-1,y,offset)) }
                toc[toc.count-1].lines.append(Line(text:line,x:inset,y:y))
                y += 21
            }
            y += 11
        }
        let base = toc.count+2
        for (idx,top,offset) in entries {
            toc[idx].lines.append(single(String(base+offset),12,gold,w-inset-34,top))
        }
        var bounds = CGRect(origin:.zero,size:size)
        let bytes = NSMutableData()
        guard let sink = CGDataConsumer(data:bytes), let ctx = CGContext(consumer:sink,mediaBox:&bounds,nil)
        else { throw Failure.invalid }
        func draw(_ l: Line) {
            ctx.textMatrix = .identity
            ctx.textPosition = CGPoint(x:l.x,y:h-l.y)
            CTLineDraw(l.text,ctx)
        }
        func cover(_ first: Bool) {
            ctx.beginPDFPage(nil)
            ctx.setFillColor(pine); ctx.fill(bounds)
            ctx.setFillColor(CGColor(red:1,green:0.77,blue:0.40,alpha:1))
            ctx.fillEllipse(in:CGRect(x:w*0.69,y:h*0.25,width:w*0.13,height:w*0.13))
            for i in 0...2 {
                let altitude = h*(0.22-CGFloat(i)*0.06)
                ctx.setFillColor(CGColor(red:0.12,green:0.42-CGFloat(i)*0.08,blue:0.38-CGFloat(i)*0.06,alpha:1))
                ctx.move(to:.zero); ctx.addLine(to:CGPoint(x:0,y:altitude))
                ctx.addCurve(to:CGPoint(x:w,y:altitude),control1:CGPoint(x:w*0.34,y:altitude+h*0.19),control2:CGPoint(x:w*0.63,y:altitude-h*0.19))
                ctx.addLine(to:CGPoint(x:w,y:0)); ctx.closePath(); ctx.fillPath()
            }
            var top = h*0.14
            if first {
                for line in front { draw(centered(line,top)); top += 39 }
                top += 12
                for line in sub { draw(centered(line,top)); top += 24 }
            } else { draw(centered(lines("Life Compass",18,paper,width)[0],h*0.45)) }
            ctx.endPDFPage()
        }
        cover(true)
        for (n,p) in (toc+content).enumerated() {
            ctx.beginPDFPage(nil)
            for line in p.lines { draw(line) }
            if let name = p.photo {
                try autoreleasepool {
                    guard let url = resolve(name),
                          let source = CGImageSourceCreateWithURL(url as CFURL,nil),
                          let image = CGImageSourceCreateThumbnailAtIndex(source,0,[
                            kCGImageSourceCreateThumbnailFromImageAlways:true,
                            kCGImageSourceCreateThumbnailWithTransform:true,
                            kCGImageSourceThumbnailMaxPixelSize:Int(max(width,h*0.7)*300/72)
                          ] as CFDictionary) else { throw Failure.unavailablePhoto }
                    let scale = min(width/CGFloat(image.width),(h*0.7-inset-62)/CGFloat(image.height))
                    let iw = CGFloat(image.width)*scale, ih = CGFloat(image.height)*scale
                    ctx.interpolationQuality = .high
                    ctx.draw(image,in:CGRect(x:(w-iw)/2,y:h*0.30,width:iw,height:ih))
                }
            }
            ctx.setFillColor(gold); ctx.fill(CGRect(x:inset,y:inset-6,width:width,height:0.6))
            draw(single("Life Compass",10,pine,inset,h-inset+25))
            draw(single(String(n+2),10,ink,w-inset-27,h-inset+25))
            ctx.endPDFPage()
        }
        cover(false)
        ctx.closePDF()
        return bytes as Data
    }
}
