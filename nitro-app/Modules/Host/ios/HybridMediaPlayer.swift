internal import AVFoundation
internal import CoreMedia
internal import Foundation
internal import NitroModules

/// Native `AVPlayer`-backed media player powering both `expo-video` and `expo-audio` shims on iOS.
final class HybridMediaPlayer: HybridMediaPlayerSpec {
  let avPlayer = AVPlayer()

  private var status: String = "idle"
  private var playing: Bool = false
  private var isBuffering: Bool = false
  private var muted: Bool = false
  private var loop: Bool = false
  private var volume: Double = 1.0
  private var desiredRate: Double = 1.0
  private var shouldCorrectPitch: Bool = true
  private var currentTime: Double = 0
  private var duration: Double = 0
  private var bufferedPosition: Double = 0
  private var isLive: Bool = false
  private var didJustFinish: Bool = false
  private var videoWidth: Double = 0
  private var videoHeight: Double = 0
  private var hasVideoTrack: Bool = false
  private var errorMessage: String? = nil
  private var subtitleTracksJson: String? = nil
  private var selectedSubtitleTrackId: String? = nil

  private var timeUpdateInterval: Double = 0
  private var timeObserver: Any? = nil
  private var playerObservations: [NSKeyValueObservation] = []
  private var itemObservations: [NSKeyValueObservation] = []
  private var endObserver: NSObjectProtocol? = nil
  private var failedEndObserver: NSObjectProtocol? = nil
  private var subtitleOptions: [AVMediaSelectionOption] = []
  private var onStateChange: (any Callback<MediaPlayerState, Void>)? = nil
  private var isReleased: Bool = false
  private var wantsPlay: Bool = false

  override init() throws {
    try super.init()
    avPlayer.automaticallyWaitsToMinimizeStalling = true
    observePlayer()
  }

  deinit {
    cleanup()
  }

  func load(uri: String, headersJson: String?) throws {
    guard isReleased == false else { return }
    clearItemObservers()
    wantsPlay = false
    didJustFinish = false
    errorMessage = nil
    currentTime = 0
    duration = 0
    bufferedPosition = 0
    isLive = false
    videoWidth = 0
    videoHeight = 0
    hasVideoTrack = false
    subtitleOptions = []
    subtitleTracksJson = nil
    selectedSubtitleTrackId = nil
    playing = false
    isBuffering = false

    let trimmed = uri.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty {
      avPlayer.pause()
      avPlayer.replaceCurrentItem(with: nil)
      status = "idle"
      emitState()
      return
    }

    let url: URL
    do {
      url = try MediaSourceResolver.resolveURL(trimmed)
    } catch {
      avPlayer.pause()
      avPlayer.replaceCurrentItem(with: nil)
      status = "error"
      errorMessage = error.localizedDescription
      emitState()
      return
    }

    let headers = MediaSourceResolver.parseHeaders(headersJson)
    let assetOptions: [String: Any]? = headers.isEmpty ? nil : ["AVURLAssetHTTPHeaderFieldsKey": headers]
    let asset = AVURLAsset(url: url, options: assetOptions)
    let item = AVPlayerItem(asset: asset)
    item.audioTimePitchAlgorithm = shouldCorrectPitch ? .timeDomain : .varispeed

    status = "loading"
    isBuffering = true
    observeItem(item)
    avPlayer.replaceCurrentItem(with: item)
    emitState()
  }

  func play() throws {
    guard isReleased == false else { return }
    configureAudioSession()
    wantsPlay = true
    if didJustFinish {
      didJustFinish = false
      avPlayer.seek(to: .zero)
    }
    avPlayer.play()
    if desiredRate != 1.0 && status == "readyToPlay" {
      avPlayer.rate = Float(desiredRate)
    }
    syncFromPlayer()
    emitState()
  }

  func pause() throws {
    guard isReleased == false else { return }
    wantsPlay = false
    avPlayer.pause()
    syncFromPlayer()
    emitState()
  }

  func seekTo(seconds: Double) throws -> any Promise<Void> {
    guard isReleased == false else { return Promise_void.resolved() }
    let promise = Promise_void.pending()
    let clamped = max(0, seconds.isFinite ? seconds : 0)
    didJustFinish = false
    currentTime = clamped
    emitState()

    let target = CMTime(seconds: clamped, preferredTimescale: 600)
    avPlayer.seek(to: target, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
      DispatchQueue.main.async {
        if let self, self.isReleased == false {
          self.syncFromPlayer()
          self.emitState()
        }
        promise.resolve()
      }
    }
    return promise
  }

  func setMuted(muted: Bool) throws {
    guard isReleased == false else { return }
    self.muted = muted
    avPlayer.isMuted = muted
    emitState()
  }

  func setLoop(loop: Bool) throws {
    guard isReleased == false else { return }
    self.loop = loop
    emitState()
  }

  func setVolume(volume: Double) throws {
    guard isReleased == false else { return }
    let clamped = min(1.0, max(0.0, volume))
    self.volume = clamped
    avPlayer.volume = Float(clamped)
    emitState()
  }

  func setPlaybackRate(rate: Double, shouldCorrectPitch: Bool) throws {
    guard isReleased == false else { return }
    let clamped = rate.isFinite && rate > 0 ? rate : 1.0
    self.desiredRate = clamped
    self.shouldCorrectPitch = shouldCorrectPitch
    avPlayer.currentItem?.audioTimePitchAlgorithm = shouldCorrectPitch ? .timeDomain : .varispeed
    if playing {
      avPlayer.rate = Float(clamped)
    }
    emitState()
  }

  func setTimeUpdateInterval(intervalSeconds: Double) throws {
    guard isReleased == false else { return }
    timeUpdateInterval = max(0, intervalSeconds.isFinite ? intervalSeconds : 0)
    installTimeObserver()
  }

  func selectSubtitleTrack(trackId: String?) throws {
    guard isReleased == false, let item = avPlayer.currentItem else { return }
    guard let group = item.asset.mediaSelectionGroup(forMediaCharacteristic: .legible) else { return }
    if let trackId, let index = Int(trackId), index >= 0 && index < subtitleOptions.count {
      item.select(subtitleOptions[index], in: group)
      selectedSubtitleTrackId = trackId
    } else {
      item.select(nil, in: group)
      selectedSubtitleTrackId = nil
    }
    emitState()
  }

  func getState() throws -> MediaPlayerState {
    if isReleased == false {
      syncFromPlayer()
    }
    return makeState()
  }

  func setOnStateChange(callback: (any Callback<MediaPlayerState, Void>)?) throws {
    onStateChange = callback
  }

  func release() throws {
    cleanup()
  }

  // MARK: - Observation

  private func observePlayer() {
    playerObservations = [
      avPlayer.observe(\.timeControlStatus, options: [.new]) { [weak self] _, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false else { return }
          self.syncFromPlayer()
          self.emitState()
        }
      },
      avPlayer.observe(\.rate, options: [.new]) { [weak self] _, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false else { return }
          self.syncFromPlayer()
          self.emitState()
        }
      },
      avPlayer.observe(\.isMuted, options: [.new]) { [weak self] _, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false else { return }
          self.muted = self.avPlayer.isMuted
          self.emitState()
        }
      },
    ]
  }

  private func observeItem(_ item: AVPlayerItem) {
    itemObservations = [
      item.observe(\.status, options: [.initial, .new]) { [weak self] observed, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false, self.avPlayer.currentItem === observed else { return }
          self.handleItemStatus(observed)
        }
      },
      item.observe(\.presentationSize, options: [.new]) { [weak self] observed, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false, self.avPlayer.currentItem === observed else { return }
          self.updateVideoDimensions(from: observed)
          self.emitState()
        }
      },
      item.observe(\.loadedTimeRanges, options: [.new]) { [weak self] observed, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false, self.avPlayer.currentItem === observed else { return }
          self.updateBufferedPosition(from: observed)
        }
      },
      item.observe(\.isPlaybackBufferEmpty, options: [.new]) { [weak self] observed, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false, self.avPlayer.currentItem === observed else { return }
          self.syncFromPlayer()
          self.emitState()
        }
      },
      item.observe(\.isPlaybackLikelyToKeepUp, options: [.new]) { [weak self] observed, _ in
        DispatchQueue.main.async {
          guard let self, self.isReleased == false, self.avPlayer.currentItem === observed else { return }
          self.syncFromPlayer()
          self.emitState()
        }
      },
    ]

    endObserver = NotificationCenter.default.addObserver(
      forName: .AVPlayerItemDidPlayToEndTime,
      object: item,
      queue: .main
    ) { [weak self] _ in
      guard let self, self.isReleased == false else { return }
      if self.loop {
        self.avPlayer.seek(to: .zero) { [weak self] _ in
          DispatchQueue.main.async {
            guard let self, self.isReleased == false else { return }
            self.avPlayer.play()
            if self.desiredRate != 1.0 {
              self.avPlayer.rate = Float(self.desiredRate)
            }
          }
        }
      } else {
        self.wantsPlay = false
        self.playing = false
        self.didJustFinish = true
        if self.duration > 0 {
          self.currentTime = self.duration
        }
        self.emitState()
      }
    }

    failedEndObserver = NotificationCenter.default.addObserver(
      forName: .AVPlayerItemFailedToPlayToEndTime,
      object: item,
      queue: .main
    ) { [weak self] note in
      guard let self, self.isReleased == false else { return }
      let err = note.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error
      self.status = "error"
      self.playing = false
      self.isBuffering = false
      self.errorMessage = err?.localizedDescription ?? "Playback failed."
      self.emitState()
    }
  }

  private func handleItemStatus(_ item: AVPlayerItem) {
    switch item.status {
    case .readyToPlay:
      status = "readyToPlay"
      errorMessage = nil
      updateDuration(from: item)
      updateVideoDimensions(from: item)
      updateSubtitleTracks(from: item)
      updateBufferedPosition(from: item)
      if wantsPlay {
        avPlayer.play()
        if desiredRate != 1.0 {
          avPlayer.rate = Float(desiredRate)
        }
      }
      syncFromPlayer()
      emitState()
    case .failed:
      status = "error"
      playing = false
      isBuffering = false
      wantsPlay = false
      errorMessage = item.error?.localizedDescription ?? "Media failed to load."
      emitState()
    case .unknown:
      status = "loading"
      isBuffering = true
      emitState()
    @unknown default:
      break
    }
  }

  private func updateDuration(from item: AVPlayerItem) {
    let raw = item.duration
    if raw.isIndefinite {
      isLive = true
      duration = 0
    } else if raw.isNumeric {
      let sec = CMTimeGetSeconds(raw)
      if sec.isFinite && sec > 0 {
        isLive = false
        duration = sec
      }
    }
  }

  private func updateVideoDimensions(from item: AVPlayerItem) {
    let size = item.presentationSize
    if size.width > 0 && size.height > 0 {
      videoWidth = Double(size.width)
      videoHeight = Double(size.height)
      hasVideoTrack = true
      return
    }
    if let track = item.asset.tracks(withMediaType: .video).first {
      let transformed = track.naturalSize.applying(track.preferredTransform)
      let w = abs(Double(transformed.width))
      let h = abs(Double(transformed.height))
      if w > 0 && h > 0 {
        videoWidth = w
        videoHeight = h
        hasVideoTrack = true
      }
    }
  }

  private func updateSubtitleTracks(from item: AVPlayerItem) {
    guard let group = item.asset.mediaSelectionGroup(forMediaCharacteristic: .legible) else {
      subtitleOptions = []
      subtitleTracksJson = nil
      selectedSubtitleTrackId = nil
      return
    }
    subtitleOptions = group.options
    let selected = item.currentMediaSelection.selectedMediaOption(in: group)
    var list: [[String: String]] = []
    var selectedId: String? = nil
    for (idx, option) in group.options.enumerated() {
      let id = "\(idx)"
      let lang = option.extendedLanguageTag ?? option.locale?.identifier ?? ""
      let label = option.displayName
      list.append(["id": id, "language": lang, "label": label])
      if option == selected {
        selectedId = id
      }
    }
    selectedSubtitleTrackId = selectedId
    if let data = try? JSONSerialization.data(withJSONObject: list),
       let text = String(data: data, encoding: .utf8) {
      subtitleTracksJson = text
    }
  }

  private func updateBufferedPosition(from item: AVPlayerItem) {
    guard let first = item.loadedTimeRanges.first?.timeRangeValue else { return }
    let end = CMTimeGetSeconds(CMTimeAdd(first.start, first.duration))
    if end.isFinite && end >= 0 {
      bufferedPosition = end
    }
  }

  private func syncFromPlayer() {
    let now = CMTimeGetSeconds(avPlayer.currentTime())
    if now.isFinite && now >= 0 {
      currentTime = now
    }
    if let item = avPlayer.currentItem {
      updateDuration(from: item)
      updateBufferedPosition(from: item)
    }
    switch avPlayer.timeControlStatus {
    case .playing:
      playing = true
      isBuffering = false
    case .waitingToPlayAtSpecifiedRate:
      playing = false
      isBuffering = true
    case .paused:
      playing = false
      isBuffering = (status == "loading")
    @unknown default:
      break
    }
  }

  private func installTimeObserver() {
    if let existing = timeObserver {
      avPlayer.removeTimeObserver(existing)
      timeObserver = nil
    }
    guard isReleased == false, timeUpdateInterval > 0 else { return }
    let interval = CMTime(seconds: max(0.05, timeUpdateInterval), preferredTimescale: 600)
    timeObserver = avPlayer.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] _ in
      guard let self, self.isReleased == false else { return }
      self.syncFromPlayer()
      self.emitState()
    }
  }

  private func makeState() -> MediaPlayerState {
    return MediaPlayerState(
      status: status,
      playing: playing,
      isBuffering: isBuffering,
      muted: muted,
      loop: loop,
      volume: volume,
      playbackRate: desiredRate,
      currentTime: currentTime,
      duration: duration,
      bufferedPosition: bufferedPosition,
      isLive: isLive,
      didJustFinish: didJustFinish,
      videoWidth: videoWidth,
      videoHeight: videoHeight,
      hasVideoTrack: hasVideoTrack,
      errorMessage: errorMessage,
      subtitleTracksJson: subtitleTracksJson,
      selectedSubtitleTrackId: selectedSubtitleTrackId
    )
  }

  private func emitState() {
    guard isReleased == false else { return }
    onStateChange?.callAndForget(makeState())
  }

  private func clearItemObservers() {
    for obs in itemObservations { obs.invalidate() }
    itemObservations = []
    if let endObserver {
      NotificationCenter.default.removeObserver(endObserver)
      self.endObserver = nil
    }
    if let failedEndObserver {
      NotificationCenter.default.removeObserver(failedEndObserver)
      self.failedEndObserver = nil
    }
  }

  private func cleanup() {
    guard isReleased == false else { return }
    isReleased = true
    onStateChange = nil
    if let existing = timeObserver {
      avPlayer.removeTimeObserver(existing)
      timeObserver = nil
    }
    clearItemObservers()
    for obs in playerObservations { obs.invalidate() }
    playerObservations = []
    avPlayer.pause()
    avPlayer.replaceCurrentItem(with: nil)
  }

  private func configureAudioSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .default)
    try? session.setActive(true)
  }
}
