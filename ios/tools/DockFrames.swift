import AVFoundation

// Decode every sample in presentation order, including variable-rate captures.
let asset = AVURLAsset(url: URL(fileURLWithPath: "dock.mov"))
let reader = try AVAssetReader(asset: asset)
guard let video = asset.tracks(withMediaType: .video).first else { fatalError("No Dock video") }
let output = AVAssetReaderTrackOutput(track: video, outputSettings: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
])
reader.add(output)
guard reader.startReading() else { fatalError("Cannot read Dock video") }
// Interleave a newline-delimited header and the corresponding BGRA bytes.
// Streaming keeps the wider Dock capture from producing gigabytes of raw files.
let data = FileHandle.standardOutput
var index = 0
while let sample = output.copyNextSampleBuffer() {
    guard let buffer = CMSampleBufferGetImageBuffer(sample) else { fatalError("Missing frame") }
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    let height = CVPixelBufferGetHeight(buffer)
    let stride = CVPixelBufferGetBytesPerRow(buffer)
    let timestamp = CMSampleBufferGetPresentationTimeStamp(sample).seconds
    let width = CVPixelBufferGetWidth(buffer)
    let header = "\(index) \(timestamp) \(width) \(height) \(stride)\n"
    try data.write(contentsOf: Data(header.utf8))
    try data.write(contentsOf: Data(bytes: CVPixelBufferGetBaseAddress(buffer)!, count: stride * height))
    index += 1
}
guard reader.status == .completed && index > 0 else { fatalError("Incomplete Dock video") }
print("duration", asset.duration.seconds)
