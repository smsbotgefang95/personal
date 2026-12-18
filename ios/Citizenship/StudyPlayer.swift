import AVFoundation
import MediaPlayer
import Network
import Observation

@MainActor @Observable
final class StudyPlayer: NSObject, AVSpeechSynthesizerDelegate {
    private let voice = AVSpeechSynthesizer()
    private let session = AVAudioSession.sharedInstance()
    private var activeLines: [(utterance: AVSpeechUtterance, answer: Bool)] = []
    private(set) var preview: String?
    private(set) var playing = false
    private(set) var paused = false
    private(set) var answering = false
    var error: String?
    var list = StudyPlaylist()
    private(set) var listenFilter = StudyFilter.all
    private(set) var shuffle = false
    var speed: Float = 1
    private let network = NWPathMonitor()
    private(set) var offline = false
    var source = QuestionAudio.youtube {
        didSet { if source != oldValue { stop() } }
    }
    var recording: RecordingRequest?
    private var voiceFallback: RecordingRequest?

    var queueUsesVoice: Bool {
        playing || paused || source.available(for: list.current, offline: offline) == .voice
    }

    override init() {
        super.init()
        network.pathUpdateHandler = { [weak self] path in
            let disconnected = path.status != .satisfied
            Task { @MainActor in self?.offline = disconnected }
        }
        network.start(queue: DispatchQueue(label: "Citizenship.connectivity"))
        voice.usesApplicationAudioSession = true
        voice.delegate = self
        NotificationCenter.default.addObserver(self, selector: #selector(audioInterrupted),
                                               name: AVAudioSession.interruptionNotification, object: session)
        NotificationCenter.default.addObserver(self, selector: #selector(routeChanged),
                                               name: AVAudioSession.routeChangeNotification, object: session)
        let commands = MPRemoteCommandCenter.shared()
        commands.nextTrackCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.skip(1) }
            return .success
        }
        commands.previousTrackCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.skip(-1) }
            return .success
        }
        commands.playCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.play() }
            return .success
        }
        commands.pauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.pause() }
            return .success
        }
        commands.togglePlayPauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.toggle() }
            return .success
        }
        commands.stopCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.stop() }
            return .success
        }
    }

    @objc nonisolated private func audioInterrupted(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
        Task { @MainActor in self.pause() }
    }

    @objc nonisolated private func routeChanged(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
              AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable else { return }
        Task { @MainActor in self.pause() }
    }

    func select(_ questions: [StudyQuestion], startID: Int? = nil) {
        stop()
        list.load(questions, startID: startID)
    }

    func setGroup(_ filter: StudyFilter, questions: [StudyQuestion], shuffled: Bool) {
        listenFilter = filter
        shuffle = shuffled
        select(shuffled ? questions.shuffled() : questions)
    }

    func playLearned(_ questions: [StudyQuestion], startingAt id: Int? = nil) {
        guard !questions.isEmpty else { return }
        stop()
        source = .youtube
        listenFilter = .marked(.learned)
        shuffle = false
        list.loadCycle(questions, startingAt: id)
        toggleQueue()
    }

    func playRecording(preview: StudyQuestion? = nil) {
        stop()
        recording = RecordingRequest(preview: preview)
    }

    func toggleQueue() {
        guard list.current != nil else { return }
        if queueUsesVoice { toggle() }
        else { playRecording() }
    }

    func switchToVoice(_ request: RecordingRequest) {
        voiceFallback = request
        recording = nil
    }

    // Start speech only after the web player has left the screen.
    func recordingDismissed() {
        guard let request = voiceFallback else { return }
        voiceFallback = nil
        if let question = request.preview { say(question.q) }
        else { play() }
    }

    private(set) var cardPass = 0
    private(set) var loopingID: Int?
    private var loopLines: [StudyPlaylist.Line] = []

    func repeatCard(_ question: StudyQuestion) {
        stop()
        preview = question.q
        loopingID = question.id
        loopLines = list.cardLines(question)
        speak(loopLines)
    }

    func say(_ text: String, language: String = "en-US") {
        stop()
        preview = text
        speak([.init(text: text, language: language, delay: 0, isAnswer: false)])
    }

    func stopPreview() {
        if preview != nil { stop() }
    }

    func toggle() {
        if playing { pause() } else { play() }
    }

    func play() {
        guard list.current != nil, !playing, recording == nil else { return }
        if paused, voice.isPaused, activate(), voice.continueSpeaking() {
            paused = false
            playing = true
            updateNowPlaying()
            return
        }
        stopPreview()
        cancelSpeech()
        playing = true
        paused = false
        speak(list.lines())
        updateNowPlaying()
    }

    func pause() {
        if preview != nil { stop(); return }
        guard playing else { return }
        playing = false
        paused = true
        if !voice.pauseSpeaking(at: .immediate) { cancelSpeech() }
        updateNowPlaying()
    }

    func skip(_ step: Int) {
        guard recording == nil else { return }
        let resume = playing
        stopPreview()
        cancelSpeech()
        if !list.move(step) && step > 0 { stop(); return }
        if resume { speak(list.lines()) }
        updateNowPlaying()
    }

    func stop() {
        let wasActive = playing || paused || preview != nil
        cancelSpeech()
        cardPass = 0
        loopingID = nil
        loopLines = []
        preview = nil
        playing = false
        paused = false
        if wasActive {
            updateNowPlaying()
            try? session.setActive(false, options: .notifyOthersOnDeactivation)
        }
    }

    private func activate() -> Bool {
        do {
            try session.setCategory(.playback, mode: .spokenAudio)
            try session.setActive(true)
            return true
        } catch {
            self.error = "Audio is unavailable. Check the audio output and try again."
            return false
        }
    }

    private func cancelSpeech() {
        activeLines = []
        answering = false
        voice.stopSpeaking(at: .immediate)
    }

    private var trailingDelay: TimeInterval = 0

    private func speak(_ lines: [StudyPlaylist.Line], after initialDelay: TimeInterval = 0) {
        guard activate() else { stop(); return }
        // iOS only honors postUtteranceDelay between queued utterances. Carry
        // the final pause into the next question, including questions-only mode.
        trailingDelay = initialDelay
        for line in lines {
            guard let reader = AVSpeechSynthesisVoice(language: line.language) else {
                error = "Install an iPhone speech voice for \(line.language) in Accessibility settings to listen."
                stop()
                return
            }
            let part = AVSpeechUtterance(string: StudyPlaylist.spoken(line.text))
            part.voice = reader
            part.rate = AVSpeechUtteranceDefaultSpeechRate * speed
            part.preUtteranceDelay = trailingDelay
            trailingDelay = line.delay
            activeLines.append((part, line.isAnswer))
        }
        for line in activeLines { voice.speak(line.utterance) }
    }

    private func updateNowPlaying() {
        let info = MPNowPlayingInfoCenter.default()
        guard let question = list.current, playing || paused else {
            info.nowPlayingInfo = nil
            return
        }
        info.nowPlayingInfo = [
            MPMediaItemPropertyTitle: question.q,
            MPMediaItemPropertyArtist: "Citizenship Prep · Q\(question.id + 1)",
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1 : 0,
            MPNowPlayingInfoPropertyPlaybackQueueIndex: list.index,
            MPNowPlayingInfoPropertyPlaybackQueueCount: list.items.count
        ]
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        Task { @MainActor in
            if let part = activeLines.first(where: { $0.utterance === utterance }) {
                answering = part.answer
                if loopingID != nil && activeLines.first?.utterance === utterance { cardPass += 1 }
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in
            guard activeLines.contains(where: { $0.utterance === utterance }) else { return }
            stop()
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            // Ignore late callbacks from a prior clip or a rapid skip.
            guard activeLines.last?.utterance === utterance else { return }
            activeLines = []
            answering = false
            if loopingID != nil {
                speak(loopLines, after: trailingDelay)
                return
            }
            if preview != nil { stop(); return }
            guard playing else { return }
            if list.move(1) {
                speak(list.lines(), after: trailingDelay)
                updateNowPlaying()
            } else {
                stop()
                list.load(list.items)
            }
        }
    }
}
