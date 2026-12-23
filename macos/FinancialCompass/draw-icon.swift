// xcrun swift draw-icon.swift /path/to/AppIcon.iconset
import AppKit

let srgb = CGColorSpace(name: CGColorSpace.sRGB)!

func color(_ hex: Int, _ alpha: CGFloat = 1) -> CGColor {
    let rgb = [16, 8, 0].map { CGFloat((hex >> $0) & 255) / 255 }
    return CGColor(colorSpace: srgb, components: rgb + [alpha])!
}

func tile() -> CGPath {
    // Use a short, continuous transition between the straights and the corner arcs.
    let p = CGMutablePath()
    p.move(to: CGPoint(x: 0, y: 412))
    for i in 0..<4 {
        let rotation = CGAffineTransform(rotationAngle: -.pi / 2 * CGFloat(i))
        func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: x, y: y).applying(rotation)
        }
        p.addLine(to: point(130, 412))
        p.addCurve(to: point(357, 357), control1: point(252, 412), control2: point(310, 404))
        p.addCurve(to: point(412, 130), control1: point(404, 310), control2: point(412, 252))
        p.addLine(to: point(412, 0))
    }
    p.closeSubpath()
    return p
}

func icon(pixels: Int) -> Data {
    let c = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8,
                      bytesPerRow: 0, space: srgb,
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let scale = CGFloat(pixels) / 1024
    let compact = pixels <= 32
    c.scaleBy(x: scale, y: scale)
    c.clear(CGRect(x: 0, y: 0, width: 1024, height: 1024))
    c.translateBy(x: 512, y: 512)

    func disc(_ radius: CGFloat) -> CGPath {
        CGPath(ellipseIn: CGRect(x: -radius, y: -radius, width: radius * 2, height: radius * 2),
               transform: nil)
    }
    func fill(_ path: CGPath, _ ink: CGColor) {
        c.addPath(path)
        c.setFillColor(ink)
        c.fillPath()
    }
    func wash(_ path: CGPath, _ inks: [CGColor], extent: CGFloat) {
        c.saveGState()
        c.addPath(path)
        c.clip()
        let gradient = CGGradient(colorsSpace: srgb, colors: inks as CFArray, locations: nil)!
        c.drawLinearGradient(gradient, start: CGPoint(x: -extent / 2, y: extent),
                             end: CGPoint(x: extent / 2, y: -extent),
                             options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
        c.restoreGState()
    }
    func shadow(_ path: CGPath, depth: CGFloat, blur: CGFloat, opacity: CGFloat) {
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -depth * scale), blur: blur * scale,
                    color: color(0x001b18, opacity))
        fill(path, color(0x082b28))
        c.restoreGState()
    }
    func facet(_ x: CGFloat, _ y: CGFloat, _ ink: Int) {
        c.beginPath()
        c.move(to: CGPoint(x: x, y: 0))
        c.addLine(to: CGPoint(x: 0, y: y))
        c.addLine(to: CGPoint(x: x < 0 ? 1 : -1, y: 0))
        c.closePath()
        c.setFillColor(color(ink))
        c.fillPath()
    }

    let field = tile()
    shadow(field, depth: 14, blur: 22, opacity: 0.28)
    wash(field, [color(0x1d554a), color(0x103c36), color(0x082b28)], extent: 400)
    if pixels >= 64 {
        c.addPath(field)
        c.setStrokeColor(color(0xe7fff0, 0.14))
        c.setLineWidth(4)
        c.strokePath()
    }

    // Brass bezel, dark gasket, warm porcelain dial.
    shadow(disc(327), depth: 9, blur: 18, opacity: 0.44)
    wash(disc(327), [color(0xffe6a7), color(0xc59753), color(0xf5d793)], extent: 316)
    if !compact { fill(disc(316), color(0x103c36)) }
    wash(disc(compact ? 307 : 300), [color(0xfffdf4), color(0xf3edda)], extent: 290)
    let divisions = compact ? 4 : (pixels < 128 ? 12 : 60)
    for i in 0..<divisions {
        let cardinal = i % (divisions / 4) == 0
        let major = cardinal || divisions == 12 || i % 5 == 0
        let width: CGFloat = compact ? 32 : (cardinal ? 13 : (major ? 8 : 4))
        let length: CGFloat = compact ? 49 : (cardinal ? 46 : (major ? 29 : 15))
        c.saveGState()
        c.rotate(by: -2 * .pi * CGFloat(i) / CGFloat(divisions))
        c.setFillColor(color(0x103c36, major ? 0.95 : 0.52))
        c.fill(CGRect(x: -width / 2, y: 282 - length, width: width, height: length))
        c.restoreGState()
    }

    c.rotate(by: -28 * .pi / 180)
    let width: CGFloat = compact ? 100 : 81
    let tip: CGFloat = compact ? 276 : 257
    let needle = CGMutablePath()
    needle.addLines(between: [CGPoint(x: 0, y: tip), CGPoint(x: width, y: 0),
                              CGPoint(x: 0, y: -tip), CGPoint(x: -width, y: 0)])
    needle.closeSubpath()
    shadow(needle, depth: 6, blur: 9, opacity: 0.21)
    facet(-width, tip, 0xf1bc55)
    facet(width, tip, 0xc47c1e)
    facet(-width, -tip, 0x478579)
    facet(width, -tip, 0x103c36)
    fill(disc(compact ? 47 : 40), color(0x082b28))
    fill(disc(compact ? 33 : 28), color(0xfffaf0))
    if !compact { fill(disc(13), color(0xc89446)) }

    let image = NSBitmapImageRep(cgImage: c.makeImage()!)
    return image.representation(using: .png, properties: [:])!
}

guard CommandLine.arguments.count == 2 else { exit(64) }
let directory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
for size in [16, 32, 128, 256, 512] {
    for factor in [1, 2] {
        let suffix = factor == 2 ? "@2x" : ""
        let file = "icon_\(size)x\(size)\(suffix).png"
        try icon(pixels: size * factor).write(to: directory.appendingPathComponent(file))
    }
}
