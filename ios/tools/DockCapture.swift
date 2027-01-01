import AppKit
import ScreenCaptureKit
import AVFoundation

// Only the cropped bottom-Dock region is recorded. No audio or pointer.
final class Recorder: NSObject, SCRecordingOutputDelegate, SCStreamDelegate {
    func recordingOutputDidStartRecording(_ output: SCRecordingOutput) {
        FileManager.default.createFile(atPath: "recording.started", contents: nil)
    }
    func recordingOutputDidFinishRecording(_ output: SCRecordingOutput) {
        FileManager.default.createFile(atPath: "recording.finished", contents: nil)
    }
    func recordingOutput(_ output: SCRecordingOutput, didFailWithError error: Error) {
        fail(error)
    }
    func stream(_ stream: SCStream, didStopWithError error: Error) {
        fail(error)
    }
    func fail(_ error: Error) -> Never {
        FileHandle.standardError.write(Data("Dock recorder: \(error)\n".utf8))
        exit(1)
    }
}

func waitFor(_ name: String, seconds: Int) async throws {
    for _ in 0..<(seconds * 20) {
        if FileManager.default.fileExists(atPath: name) { return }
        try await Task.sleep(nanoseconds: 50_000_000)
    }
    throw NSError(domain: "DockCapture", code: 1,
                  userInfo: [NSLocalizedDescriptionKey: "Timed out waiting for " + name])
}

let recorder = Recorder()
Task { @MainActor in
    do {
        guard let session = CGSessionCopyCurrentDictionary() as? [String: Any],
              session["CGSSessionScreenIsLocked"] as? Bool != true else {
            FileHandle.standardError.write(Data("Unlock the Mac before Dock verification.\n".utf8))
            exit(2)
        }
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        let rect = CommandLine.arguments[1].split(separator: ",").compactMap { Int($0) }
        guard let display = content.displays.first(where: { $0.displayID == CGMainDisplayID() }),
              rect.count == 4, 32...800 ~= rect[2], 32...240 ~= rect[3],
              rect[0] >= 0, rect[1] >= 0, rect[0] <= display.width - rect[2],
              rect[1] <= display.height - rect[3] else { exit(2) }
        let filter = SCContentFilter(display: display, excludingWindows: [])
        let config = SCStreamConfiguration()
        config.sourceRect = CGRect(x: rect[0], y: rect[1], width: rect[2], height: rect[3])
        config.width = Int(Float(rect[2]) * filter.pointPixelScale)
        config.height = Int(Float(rect[3]) * filter.pointPixelScale)
        config.minimumFrameInterval = CMTime(value: 1, timescale: 60)
        config.queueDepth = 6
        config.showsCursor = false
        config.capturesAudio = false
        let stream = SCStream(filter: filter, configuration: config, delegate: recorder)
        let settings = SCRecordingOutputConfiguration()
        settings.outputURL = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
            .appendingPathComponent("dock.mov")
        settings.outputFileType = .mov
        let output = SCRecordingOutput(configuration: settings, delegate: recorder)
        try stream.addRecordingOutput(output)
        try await stream.startCapture()
        try await waitFor("recording.stop", seconds: 75)
        try await stream.stopCapture()
        try await waitFor("recording.finished", seconds: 10)
        exit(0)
    } catch { recorder.fail(error) }
}
RunLoop.main.run()
