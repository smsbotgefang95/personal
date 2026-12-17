import SwiftUI
import WebKit

struct QuestionPlayButton: View {
    @Environment(StudyPlayer.self) private var player
    @Environment(StudyProgress.self) private var progress
    let question: StudyQuestion
    var showTitle = false
    var playLearned: ((Int?) -> Void)? = nil

    var body: some View {
        let queue = progress.override(for: question.id) == .learned ? playLearned : nil
        let source = (queue == nil ? player.source : QuestionAudio.youtube)
            .available(for: question, offline: player.offline)
        if player.preview != question.q && (queue != nil || source == .youtube) {
            Button {
                if let queue { queue(question.id) }
                else { player.playRecording(preview: question) }
            } label: {
                HStack(spacing: 6) {
                    if showTitle {
                        Text(queue == nil ? "YouTube" : "\(source.rawValue) queue")
                            .font(.subheadline.weight(.medium))
                    }
                    Image(systemName: queue == nil ? "play.rectangle.fill" : "play.circle.fill")
                        .font(.title3)
                        .frame(width: 36, height: 36)
                        .background(Color.ocean.opacity(0.09), in: Circle())
                }
                .foregroundStyle(Color.ocean)
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(queue == nil
                ? "Preview question \(question.id + 1) and answer on YouTube"
                : "Play learned questions from question \(question.id + 1) with \(source.rawValue)")
            .contextMenu {
                Button("Read question with iPhone voice") { player.say(question.q) }
            }
        } else {
            SpeakButton(text: question.q)
        }
    }
}

struct RecordingSheet: View {
    @Environment(StudyPlayer.self) private var player
    @Environment(\.scenePhase) private var phase
    @Environment(\.dismiss) private var dismiss
    @State private var playback = RecordingPlayback()
    let request: RecordingRequest

    private var isQueue: Bool { request.preview == nil }
    private var current: StudyQuestion? { request.preview ?? player.list.current }

    var body: some View {
        NavigationStack {
            GeometryReader { space in
                if let question = current {
                    // Keep the player visible even when the text below it scrolls.
                    let wide = space.size.width > space.size.height && space.size.width >= 540
                    let layout = wide ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
                    let width = wide ? space.size.width * 0.56 : space.size.width
                    layout {
                        video(question)
                            .frame(width: width, height: wide ? space.size.height : max(200, width * 9 / 16))
                            .background(Color.black)
                        ScrollView { details(question).padding() }
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
            }
            .studyCanvas()
            .navigationTitle("YouTube")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
        }
        .onChange(of: phase) {
            if phase != .active { playback.interrupt() }
        }
        .onChange(of: player.offline) {
            if player.offline { playback.interrupt() }
        }
        .onDisappear { playback.dismissed(queue: &player.list, isQueue: isQueue) }
    }

    @ViewBuilder
    private func video(_ question: StudyQuestion) -> some View {
        if player.offline {
            placeholder("You’re offline", icon: "wifi.slash")
        } else if playback.state == .error || question.clipStart == nil || question.clipEnd == nil {
            placeholder("YouTube couldn’t load this clip", icon: "exclamationmark.triangle")
        } else if playback.state == .ended {
            placeholder(isQueue ? "Queue complete" : "Recording complete", icon: "checkmark.circle")
        } else if phase != .active || playback.state == .interrupted {
            placeholder("Playback stopped", icon: "pause.circle")
        } else if let start = question.clipStart, let end = question.clipEnd {
            EmbeddedRecording(start: start, end: end, token: playback.token) { event, token in
                guard phase == .active, !player.offline, player.recording?.id == request.id else { return }
                playback.receive(event, token: token, queue: &player.list, isQueue: isQueue)
            }
        }
    }

    private func placeholder(_ title: String, icon: String) -> some View {
        VStack(spacing: 12) {
            Image(systemName: icon).font(.largeTitle)
            Text(title).font(.headline)
            if !player.offline {
                Button(playback.state == .error ? "Try again" : "Play again") {
                    if isQueue && playback.state == .ended { player.list.load(player.list.items) }
                    playback.restart()
                }.buttonStyle(.borderedProminent)
            }
        }.foregroundStyle(.white).multilineTextAlignment(.center)
    }

    private func details(_ question: StudyQuestion) -> some View {
        VStack(alignment: .leading, spacing: 15) {
            if playback.state == .loading && !player.offline {
                HStack { ProgressView(); Text("Loading recording…").font(.subheadline) }
            } else if playback.state == .blocked {
                Text("Tap Play in the YouTube player to begin.").font(.subheadline)
            }
            HStack {
                Text("QUESTION \(question.id + 1)").font(.caption.bold()).tracking(1.2)
                Spacer()
                if isQueue {
                    Text("\(player.listenFilter.name) · \(player.list.index + 1) of \(player.list.items.count)")
                        .font(.subheadline.monospacedDigit())
                }
            }.foregroundStyle(Color.ocean)
            Text(question.q).font(.title3.bold()).foregroundStyle(Color.ink)
            if isQueue {
                HStack {
                    Button { move(-1) } label: { Label("Back", systemImage: "backward.end.fill") }
                        .disabled(!player.list.repeatAll && player.list.index == 0)
                    Spacer()
                    Button { playback.restart() } label: { Image(systemName: "arrow.counterclockwise") }
                        .accessibilityLabel("Replay question")
                    Spacer()
                    Button { move(1) } label: { Label("Next", systemImage: "forward.end.fill") }
                        .disabled(!player.list.repeatAll && player.list.index == player.list.items.count - 1)
                }.buttonStyle(.bordered).disabled(player.offline)
            }
            Button { player.switchToVoice(request) } label: {
                Label(isQueue ? "Continue with iPhone voice" : "Read question with iPhone voice",
                      systemImage: "speaker.wave.2")
            }.buttonStyle(.bordered)
            if let url = question.clipURL {
                Link(destination: url) { Label("Open in YouTube", systemImage: "arrow.up.right.square") }
                    .font(.subheadline)
            }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    private func move(_ step: Int) {
        if player.list.move(step) { playback.restart() }
    }
}

private struct EmbeddedRecording: UIViewRepresentable {
    let start: TimeInterval
    let end: TimeInterval
    let token: Int
    let report: (RecordingPlayback.State, Int) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = false
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(context.coordinator, name: "recording")
        let web = WKWebView(frame: .zero, configuration: config)
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = .black
        // The YouTube iframe requires a client identity. WKWebView uses this
        // HTTPS base URL as the referrer of the bundled player page.
        guard let identifier = Bundle.main.bundleIdentifier?.lowercased(),
              let origin = URL(string: "https://\(identifier)/"),
              let file = Bundle.main.url(forResource: "YouTubePlayer", withExtension: "html"),
              let html = try? String(contentsOf: file, encoding: .utf8) else {
            DispatchQueue.main.async { report(.error, token) }
            return web
        }
        web.loadHTMLString(html, baseURL: origin)
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        context.coordinator.clip = self
        context.coordinator.playIfNeeded(in: web)
    }

    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
        coordinator.closed = true
        web.configuration.userContentController.removeScriptMessageHandler(forName: "recording")
        web.pauseAllMediaPlayback(completionHandler: nil)
        web.evaluateJavaScript("window.haltClip?.()")
        web.stopLoading()
    }

    @MainActor final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        var clip: EmbeddedRecording
        var closed = false
        private var loaded = false
        private var sentToken = 0

        init(_ clip: EmbeddedRecording) { self.clip = clip }

        func playIfNeeded(in web: WKWebView) {
            guard loaded, !closed, sentToken != clip.token else { return }
            let token = clip.token
            sentToken = token
            web.callAsyncJavaScript("window.playClip(start, end, token)",
                                    arguments: ["start": clip.start, "end": clip.end, "token": token],
                                    in: nil, in: .page) { [weak self] result in
                if case .failure = result, let self, !self.closed { self.clip.report(.error, token) }
            }
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard !closed, message.frameInfo.isMainFrame, message.name == "recording",
                  let body = message.body as? [String: Any], let token = body["token"] as? Int,
                  token == sentToken, let raw = body["event"] as? String,
                  let event = RecordingPlayback.State(rawValue: raw),
                  event != .loading, event != .interrupted else { return }
            clip.report(event, token)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            loaded = true
            playIfNeeded(in: webView)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if !closed { clip.report(.error, clip.token) }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if !closed { clip.report(.error, clip.token) }
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            if !closed { clip.report(.error, clip.token) }
        }

        // Keep the bridge on the local document. User-initiated links can
        // open externally, including links from the YouTube iframe.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.targetFrame?.isMainFrame == true && loaded {
                openLink(action)
                decisionHandler(.cancel)
            } else { decisionHandler(.allow) }
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            openLink(action)
            return nil
        }

        private func openLink(_ action: WKNavigationAction) {
            if action.navigationType == .linkActivated, let url = action.request.url, url.scheme == "https" {
                UIApplication.shared.open(url)
            }
        }
    }
}
