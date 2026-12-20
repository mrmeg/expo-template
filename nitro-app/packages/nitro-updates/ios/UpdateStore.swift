internal import Foundation

struct StoredAssetManifest: Codable, Sendable {
  let name: String
  let url: String
  let sha256: String
  let size: Int64
  let kind: String?
  let format: String?
  let scale: Int?
}

struct StoredManifest: Codable, Sendable {
  let schemaVersion: Int
  let id: String
  let runtimeVersion: String
  let frameworkId: String?
  let channel: String
  let platform: String
  let createdAt: String
  let baseUrl: String?
  let directive: String?
  let bundleUrl: String?
  let bundleSha256: String?
  let bundleSize: Int64?
  let assets: [StoredAssetManifest]?
}

struct WatchdogState: Codable, Sendable {
  var stagedUpdateId: String?
  var verifiedUpdateId: String?
  var pendingLaunchUpdateId: String?
  var launchAttempts: Int
  var blacklistedUpdateIds: [String]
  var rollbackCount: Int
  var isEmergencyLaunch: Bool
  var lastError: String?
  var embeddedFingerprint: String?

  static let empty = WatchdogState(
    stagedUpdateId: nil,
    verifiedUpdateId: nil,
    pendingLaunchUpdateId: nil,
    launchAttempts: 0,
    blacklistedUpdateIds: [],
    rollbackCount: 0,
    isEmergencyLaunch: false,
    lastError: nil,
    embeddedFingerprint: nil
  )
}

struct LaunchSnapshot: Sendable {
  var updateId: String?
  var isEmbeddedLaunch: Bool
  var runtimeVersion: String
  var frameworkId: String?
  var channel: String
  var createdAt: String?
  var isEmergencyLaunch: Bool
  var rollbackCount: Int
  var manifestJson: String?
  var updateDirectory: URL?
}

enum UpdateStoreError: Error, LocalizedError {
  case invalidURL(String)
  case invalidManifest(String)
  case incompatibleUpdate(String)
  case httpFailure(statusCode: Int, url: String)
  case blacklistedUpdate(String)
  case unsafeIdentifier(String)

  var errorDescription: String? {
    switch self {
    case .invalidURL(let url):
      return "Invalid update URL: \(url)"
    case .invalidManifest(let detail):
      return "Invalid update manifest: \(detail)"
    case .incompatibleUpdate(let detail):
      return "Incompatible update: \(detail)"
    case .httpFailure(let statusCode, let url):
      return "HTTP \(statusCode) while fetching \(url)"
    case .blacklistedUpdate(let id):
      return "Update \(id) is blacklisted after a previous launch failure."
    case .unsafeIdentifier(let value):
      return "Unsafe update or asset identifier: \(value)"
    }
  }
}

/// Persistent OTA bundle store, atomic staging pipeline, and two-phase crash watchdog.
final class UpdateStore: @unchecked Sendable {
  static let shared = UpdateStore()

  private static let maxLaunchAttempts = 1
  private static let bundleFileName = "main.hbc"
  private static let manifestFileName = "manifest.json"
  private static let stateFileName = "state.json"
  private static let platformName = "ios"

  private let lock = NSLock()
  private let fileManager = FileManager.default
  private let rootDirectory: URL
  private let updatesDirectory: URL
  private let stagingDirectory: URL
  private let stateFileURL: URL

  private var state: WatchdogState
  private var launchSnapshot: LaunchSnapshot
  private var publicKeyBase64: String?
  private var configuredRuntimeVersion: String
  private var configuredChannel: String
  private var configuredFrameworkId: String?
  private var lastManifestURL: URL?

  private init() {
    let base = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? fileManager.temporaryDirectory
    self.rootDirectory = base.appendingPathComponent("NitroUpdates", isDirectory: true)
    self.updatesDirectory = rootDirectory.appendingPathComponent("updates", isDirectory: true)
    self.stagingDirectory = rootDirectory.appendingPathComponent("staging", isDirectory: true)
    self.stateFileURL = rootDirectory.appendingPathComponent(Self.stateFileName)

    let info = Bundle.main.infoDictionary ?? [:]
    let shortVersion = (info["CFBundleShortVersionString"] as? String) ?? "0.0.0"
    let buildVersion = (info["CFBundleVersion"] as? String) ?? "0"
    let plistFrameworkId = info["NitroUIFrameworkId"] as? String

    self.configuredRuntimeVersion = shortVersion
    self.configuredChannel = "production"
    self.configuredFrameworkId = plistFrameworkId
    self.state = .empty
    self.launchSnapshot = LaunchSnapshot(
      updateId: nil,
      isEmbeddedLaunch: true,
      runtimeVersion: shortVersion,
      frameworkId: plistFrameworkId,
      channel: "production",
      createdAt: nil,
      isEmergencyLaunch: false,
      rollbackCount: 0,
      manifestJson: nil,
      updateDirectory: nil
    )

    ensureDirectories()
    loadStateLocked(currentEmbeddedFingerprint: "\(shortVersion)+\(buildVersion)")
  }

  // MARK: - Configuration & Launch Info

  func configure(publicKeyBase64: String?, runtimeVersion: String, channel: String) {
    lock.lock()
    defer { lock.unlock() }
    self.publicKeyBase64 = publicKeyBase64?.isEmpty == true ? nil : publicKeyBase64
    if !runtimeVersion.isEmpty {
      self.configuredRuntimeVersion = runtimeVersion
      self.launchSnapshot.runtimeVersion = runtimeVersion
    }
    if !channel.isEmpty {
      self.configuredChannel = channel
      self.launchSnapshot.channel = channel
    }
  }

  func getLaunchInfo() -> LaunchInfo {
    lock.lock()
    let snapshot = launchSnapshot
    lock.unlock()
    return LaunchInfo(
      updateId: snapshot.updateId,
      isEmbeddedLaunch: snapshot.isEmbeddedLaunch,
      runtimeVersion: snapshot.runtimeVersion,
      frameworkId: snapshot.frameworkId,
      channel: snapshot.channel,
      createdAt: snapshot.createdAt,
      isEmergencyLaunch: snapshot.isEmergencyLaunch,
      rollbackCount: Double(snapshot.rollbackCount),
      manifestJson: snapshot.manifestJson
    )
  }

  func getUpdateDirectory() -> String? {
    lock.lock()
    defer { lock.unlock() }
    return launchSnapshot.updateDirectory?.path
  }

  // MARK: - Boot Resolution & Crash Watchdog

  /// Called before Hermes starts on every launch/reload.
  /// Enforces the two-phase crash watchdog and returns the staged or verified `main.hbc` URL,
  /// or `nil` to boot the embedded bundle.
  func resolveLaunchBundleURL() -> URL? {
    lock.lock()
    defer { lock.unlock() }

    ensureDirectories()
    let fingerprint = currentEmbeddedFingerprint()
    if state.embeddedFingerprint != fingerprint {
      resetForNewEmbeddedBinaryLocked(fingerprint: fingerprint)
    }

    // Phase 1: Detect unconfirmed crash from previous launch.
    if let pendingId = state.pendingLaunchUpdateId, state.launchAttempts >= Self.maxLaunchAttempts {
      blacklistLocked(updateId: pendingId, error: "Previous launch crashed before confirmReady().")
    }

    // Phase 2: Pick candidate update (staged -> verified -> embedded).
    let candidateId = selectCandidateUpdateIdLocked()
    guard let updateId = candidateId else {
      state.pendingLaunchUpdateId = nil
      state.launchAttempts = 0
      persistStateLocked()
      launchSnapshot = LaunchSnapshot(
        updateId: nil,
        isEmbeddedLaunch: true,
        runtimeVersion: configuredRuntimeVersion,
        frameworkId: configuredFrameworkId,
        channel: configuredChannel,
        createdAt: nil,
        isEmergencyLaunch: state.isEmergencyLaunch,
        rollbackCount: state.rollbackCount,
        manifestJson: nil,
        updateDirectory: nil
      )
      return nil
    }

    // Record pending launch attempt BEFORE returning bundle URL to Hermes.
    if state.pendingLaunchUpdateId == updateId {
      state.launchAttempts += 1
    } else {
      state.pendingLaunchUpdateId = updateId
      state.launchAttempts = 1
    }
    persistStateLocked()

    let updateDir = updatesDirectory.appendingPathComponent(updateId, isDirectory: true)
    let bundleURL = updateDir.appendingPathComponent(Self.bundleFileName)
    let manifestURL = updateDir.appendingPathComponent(Self.manifestFileName)
    let manifestJson = try? String(contentsOf: manifestURL, encoding: .utf8)
    let parsedManifest: StoredManifest? = manifestJson.flatMap { json in
      guard let data = json.data(using: .utf8) else { return nil }
      return try? JSONDecoder().decode(StoredManifest.self, from: data)
    }

    launchSnapshot = LaunchSnapshot(
      updateId: updateId,
      isEmbeddedLaunch: false,
      runtimeVersion: parsedManifest?.runtimeVersion ?? configuredRuntimeVersion,
      frameworkId: parsedManifest?.frameworkId ?? configuredFrameworkId,
      channel: parsedManifest?.channel ?? configuredChannel,
      createdAt: parsedManifest?.createdAt,
      isEmergencyLaunch: state.isEmergencyLaunch,
      rollbackCount: state.rollbackCount,
      manifestJson: manifestJson,
      updateDirectory: updateDir
    )

    return bundleURL
  }

  /// Called synchronously by `NitroUIAppDelegate` when evaluating the custom bundle throws.
  func didFailToLoadBundle(at url: URL, error: Error) {
    lock.lock()
    defer { lock.unlock() }

    let failedId = launchSnapshot.updateId
      ?? state.pendingLaunchUpdateId
      ?? url.deletingLastPathComponent().lastPathComponent
    blacklistLocked(updateId: failedId, error: error.localizedDescription)

    launchSnapshot = LaunchSnapshot(
      updateId: nil,
      isEmbeddedLaunch: true,
      runtimeVersion: configuredRuntimeVersion,
      frameworkId: configuredFrameworkId,
      channel: configuredChannel,
      createdAt: nil,
      isEmergencyLaunch: true,
      rollbackCount: state.rollbackCount,
      manifestJson: nil,
      updateDirectory: nil
    )
  }

  /// Clears crash-watchdog pending state and promotes the currently running update to verified.
  func confirmReady() {
    lock.lock()
    defer { lock.unlock() }

    if let activeId = launchSnapshot.updateId, !launchSnapshot.isEmbeddedLaunch {
      state.verifiedUpdateId = activeId
      if state.stagedUpdateId == activeId {
        state.stagedUpdateId = nil
      }
    }
    state.pendingLaunchUpdateId = nil
    state.launchAttempts = 0
    state.isEmergencyLaunch = false
    persistStateLocked()
    pruneUnusedUpdatesLocked()
  }

  /// Clears staged and verified updates so the next boot or reload launches the embedded bundle.
  func rollbackToEmbedded() {
    lock.lock()
    defer { lock.unlock() }

    state.stagedUpdateId = nil
    state.verifiedUpdateId = nil
    state.pendingLaunchUpdateId = nil
    state.launchAttempts = 0
    state.isEmergencyLaunch = false
    persistStateLocked()
    pruneUnusedUpdatesLocked()
  }

  // MARK: - Assets

  func hasAsset(name: String) -> Bool {
    guard Self.isSafeAssetName(name) else { return false }
    lock.lock()
    let dir = launchSnapshot.updateDirectory
    lock.unlock()
    guard let dir else { return false }
    let assetURL = dir.appendingPathComponent("assets", isDirectory: true).appendingPathComponent(name)
    return fileManager.fileExists(atPath: assetURL.path)
  }

  func readAssetBase64(name: String) throws -> String? {
    guard Self.isSafeAssetName(name) else {
      throw UpdateStoreError.unsafeIdentifier(name)
    }
    lock.lock()
    let dir = launchSnapshot.updateDirectory
    lock.unlock()
    guard let dir else { return nil }
    let assetURL = dir.appendingPathComponent("assets", isDirectory: true).appendingPathComponent(name)
    guard fileManager.fileExists(atPath: assetURL.path) else { return nil }
    let data = try Data(contentsOf: assetURL)
    return data.base64EncodedString()
  }

  // MARK: - Check & Download/Stage

  func checkForUpdate(manifestUrl: String, headersJson: String) async throws -> UpdateCheckResult {
    guard let url = URL(string: manifestUrl), let scheme = url.scheme?.lowercased(),
          scheme == "https" || scheme == "http" else {
      throw UpdateStoreError.invalidURL(manifestUrl)
    }
    let headers = Self.parseHeaders(headersJson)
    let frameworkIdHint = headers["X-Nitro-Framework-Id"] ?? headers["x-nitro-framework-id"]

    var request = URLRequest(url: url)
    request.httpMethod = "GET"
    request.cachePolicy = .reloadIgnoringLocalCacheData
    request.setValue("application/json", forHTTPHeaderField: "Accept")
    for (key, value) in headers {
      request.setValue(value, forHTTPHeaderField: key)
    }

    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse else {
      throw UpdateStoreError.httpFailure(statusCode: 0, url: manifestUrl)
    }
    if http.statusCode == 204 || http.statusCode == 304 {
      return UpdateCheckResult(isAvailable: false, manifestJson: nil, signature: nil, reason: "No update available.")
    }
    guard (200...299).contains(http.statusCode) else {
      throw UpdateStoreError.httpFailure(statusCode: http.statusCode, url: manifestUrl)
    }
    guard let manifestJson = String(data: data, encoding: .utf8) else {
      throw UpdateStoreError.invalidManifest("Manifest response is not valid UTF-8.")
    }

    var signature = http.value(forHTTPHeaderField: "X-Nitro-Signature")?
      .trimmingCharacters(in: .whitespacesAndNewlines)
    if signature == nil || signature?.isEmpty == true {
      signature = await fetchSiblingSignature(manifestURL: url, headers: headers)
    }

    let manifest = try Self.decodeAndValidateManifest(data: data)

    let (publicKey, expectedRuntime, expectedChannel, localFrameworkId, activeId, isEmbedded, blacklisted) =
      withLock {
        self.lastManifestURL = url
        if let hint = frameworkIdHint, !hint.isEmpty {
          self.configuredFrameworkId = hint
        }
        return (
          self.publicKeyBase64,
          self.configuredRuntimeVersion,
          self.configuredChannel,
          frameworkIdHint ?? self.configuredFrameworkId,
          self.launchSnapshot.updateId,
          self.launchSnapshot.isEmbeddedLaunch,
          Set(self.state.blacklistedUpdateIds)
        )
      }

    if let publicKey {
      guard let sig = signature, !sig.isEmpty else {
        return UpdateCheckResult(
          isAvailable: false,
          manifestJson: nil,
          signature: nil,
          reason: UpdateVerificationError.missingSignature.localizedDescription
        )
      }
      let valid = try UpdateVerifier.verifyEd25519(message: data, signatureBase64: sig, publicKeyBase64: publicKey)
      if !valid {
        return UpdateCheckResult(
          isAvailable: false,
          manifestJson: nil,
          signature: nil,
          reason: UpdateVerificationError.signatureMismatch.localizedDescription
        )
      }
    }

    if let reason = Self.checkCompatibility(
      manifest: manifest,
      expectedRuntimeVersion: expectedRuntime,
      expectedChannel: expectedChannel,
      localFrameworkId: localFrameworkId,
      activeUpdateId: activeId,
      isEmbeddedLaunch: isEmbedded,
      blacklistedIds: blacklisted
    ) {
      return UpdateCheckResult(isAvailable: false, manifestJson: nil, signature: nil, reason: reason)
    }

    return UpdateCheckResult(
      isAvailable: true,
      manifestJson: manifestJson,
      signature: signature,
      reason: nil
    )
  }

  func downloadAndStageUpdate(manifestJson: String, signature: String?, headersJson: String) async throws -> StageResult {
    guard let manifestData = manifestJson.data(using: .utf8) else {
      return StageResult(
        staged: false,
        updateId: nil,
        isRollBackToEmbedded: false,
        manifestJson: nil,
        error: "Manifest JSON is not valid UTF-8."
      )
    }

    let headers = Self.parseHeaders(headersJson)
    let frameworkIdHint = headers["X-Nitro-Framework-Id"] ?? headers["x-nitro-framework-id"]
    let manifestURLHint = (headers["X-Nitro-Manifest-Url"] ?? headers["x-nitro-manifest-url"])
      .flatMap { URL(string: $0) }

    do {
      let (publicKey, expectedRuntime, expectedChannel, localFrameworkId, baseFallbackURL, blacklisted) =
        withLock {
          if let hint = frameworkIdHint, !hint.isEmpty {
            self.configuredFrameworkId = hint
          }
          return (
            self.publicKeyBase64,
            self.configuredRuntimeVersion,
            self.configuredChannel,
            frameworkIdHint ?? self.configuredFrameworkId,
            manifestURLHint ?? self.lastManifestURL,
            Set(self.state.blacklistedUpdateIds)
          )
        }

      // 1. Verify Ed25519 signature over exact manifest UTF-8 bytes when configured.
      if let publicKey {
        guard let sig = signature?.trimmingCharacters(in: .whitespacesAndNewlines), !sig.isEmpty else {
          throw UpdateVerificationError.missingSignature
        }
        let valid = try UpdateVerifier.verifyEd25519(
          message: manifestData,
          signatureBase64: sig,
          publicKeyBase64: publicKey
        )
        if !valid {
          throw UpdateVerificationError.signatureMismatch
        }
      }

      // 2. Parse & validate manifest schema and compatibility.
      let manifest = try Self.decodeAndValidateManifest(data: manifestData)
      if blacklisted.contains(manifest.id) {
        throw UpdateStoreError.blacklistedUpdate(manifest.id)
      }
      if manifest.platform != Self.platformName {
        throw UpdateStoreError.incompatibleUpdate(
          "Platform mismatch: manifest targets \(manifest.platform), device is \(Self.platformName)."
        )
      }
      if !expectedRuntime.isEmpty && manifest.runtimeVersion != expectedRuntime {
        throw UpdateStoreError.incompatibleUpdate(
          "runtimeVersion mismatch: expected \(expectedRuntime), got \(manifest.runtimeVersion)."
        )
      }
      if !expectedChannel.isEmpty && manifest.channel != expectedChannel {
        throw UpdateStoreError.incompatibleUpdate(
          "Channel mismatch: expected \(expectedChannel), got \(manifest.channel)."
        )
      }
      if let localFrameworkId, !localFrameworkId.isEmpty,
         let manifestFrameworkId = manifest.frameworkId, !manifestFrameworkId.isEmpty,
         manifestFrameworkId != localFrameworkId {
        throw UpdateStoreError.incompatibleUpdate(
          "frameworkId mismatch: binary has \(localFrameworkId), manifest requires \(manifestFrameworkId)."
        )
      }

      // 3. Handle remote rollBackToEmbedded directive.
      if manifest.directive == "rollBackToEmbedded" {
        rollbackToEmbedded()
        return StageResult(
          staged: true,
          updateId: manifest.id,
          isRollBackToEmbedded: true,
          manifestJson: manifestJson,
          error: nil
        )
      }

      guard let bundleUrlString = manifest.bundleUrl,
            let bundleSha256 = manifest.bundleSha256,
            let bundleSize = manifest.bundleSize else {
        throw UpdateStoreError.invalidManifest("Missing bundleUrl, bundleSha256, or bundleSize.")
      }

      let baseURL = manifest.baseUrl.flatMap { URL(string: $0) } ?? baseFallbackURL
      let resolvedBundleURL = try Self.resolveURL(bundleUrlString, relativeTo: baseURL)

      // 4. Download into isolated staging directory and verify every SHA-256 hash.
      ensureDirectories()
      let stageDir = stagingDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
      try fileManager.createDirectory(at: stageDir, withIntermediateDirectories: true)
      defer { try? fileManager.removeItem(at: stageDir) }

      let stagedBundleURL = stageDir.appendingPathComponent(Self.bundleFileName)
      try await downloadFile(from: resolvedBundleURL, to: stagedBundleURL, headers: headers)
      try UpdateVerifier.verifySHA256(
        fileAt: stagedBundleURL,
        expectedHex: bundleSha256,
        expectedSize: bundleSize,
        label: Self.bundleFileName
      )

      let assets = manifest.assets ?? []
      if !assets.isEmpty {
        let assetsDir = stageDir.appendingPathComponent("assets", isDirectory: true)
        try fileManager.createDirectory(at: assetsDir, withIntermediateDirectories: true)
        for asset in assets {
          guard Self.isSafeAssetName(asset.name) else {
            throw UpdateStoreError.unsafeIdentifier(asset.name)
          }
          let assetURL = try Self.resolveURL(asset.url, relativeTo: baseURL)
          let destination = assetsDir.appendingPathComponent(asset.name)
          try await downloadFile(from: assetURL, to: destination, headers: headers)
          try UpdateVerifier.verifySHA256(
            fileAt: destination,
            expectedHex: asset.sha256,
            expectedSize: asset.size,
            label: asset.name
          )
        }
      }

      let stagedManifestURL = stageDir.appendingPathComponent(Self.manifestFileName)
      try manifestData.write(to: stagedManifestURL, options: .atomic)

      // 5. Atomically promote staging directory into updates/<id>/ and persist state.
      let targetDir = updatesDirectory.appendingPathComponent(manifest.id, isDirectory: true)
      try withLock {
        if fileManager.fileExists(atPath: targetDir.path) {
          try fileManager.removeItem(at: targetDir)
        }
        try fileManager.moveItem(at: stageDir, to: targetDir)
        state.stagedUpdateId = manifest.id
        persistStateLocked()
      }

      return StageResult(
        staged: true,
        updateId: manifest.id,
        isRollBackToEmbedded: false,
        manifestJson: manifestJson,
        error: nil
      )
    } catch {
      return StageResult(
        staged: false,
        updateId: nil,
        isRollBackToEmbedded: false,
        manifestJson: nil,
        error: error.localizedDescription
      )
    }
  }

  // MARK: - Internal Helpers

  private func withLock<T>(_ body: () throws -> T) rethrows -> T {
    lock.lock()
    defer { lock.unlock() }
    return try body()
  }

  private func ensureDirectories() {
    try? fileManager.createDirectory(at: rootDirectory, withIntermediateDirectories: true)
    try? fileManager.createDirectory(at: updatesDirectory, withIntermediateDirectories: true)
    try? fileManager.createDirectory(at: stagingDirectory, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var mutableRoot = rootDirectory
    try? mutableRoot.setResourceValues(values)
  }

  private func currentEmbeddedFingerprint() -> String {
    let info = Bundle.main.infoDictionary ?? [:]
    let shortVersion = (info["CFBundleShortVersionString"] as? String) ?? "0.0.0"
    let buildVersion = (info["CFBundleVersion"] as? String) ?? "0"
    return "\(shortVersion)+\(buildVersion)"
  }

  private func loadStateLocked(currentEmbeddedFingerprint: String) {
    guard let data = try? Data(contentsOf: stateFileURL),
          let decoded = try? JSONDecoder().decode(WatchdogState.self, from: data) else {
      state = .empty
      state.embeddedFingerprint = currentEmbeddedFingerprint
      persistStateLocked()
      return
    }
    state = decoded
    if state.embeddedFingerprint != currentEmbeddedFingerprint {
      resetForNewEmbeddedBinaryLocked(fingerprint: currentEmbeddedFingerprint)
    }
  }

  private func resetForNewEmbeddedBinaryLocked(fingerprint: String) {
    state = .empty
    state.embeddedFingerprint = fingerprint
    persistStateLocked()
    try? fileManager.removeItem(at: updatesDirectory)
    try? fileManager.createDirectory(at: updatesDirectory, withIntermediateDirectories: true)
  }

  private func persistStateLocked() {
    guard let data = try? JSONEncoder().encode(state) else { return }
    try? data.write(to: stateFileURL, options: .atomic)
  }

  private func blacklistLocked(updateId: String, error: String) {
    if !updateId.isEmpty && !state.blacklistedUpdateIds.contains(updateId) {
      state.blacklistedUpdateIds.append(updateId)
    }
    if state.stagedUpdateId == updateId {
      state.stagedUpdateId = nil
    }
    if state.verifiedUpdateId == updateId {
      state.verifiedUpdateId = nil
    }
    state.pendingLaunchUpdateId = nil
    state.launchAttempts = 0
    state.rollbackCount += 1
    state.isEmergencyLaunch = true
    state.lastError = error
    persistStateLocked()
  }

  private func selectCandidateUpdateIdLocked() -> String? {
    let blacklisted = Set(state.blacklistedUpdateIds)
    if let staged = state.stagedUpdateId {
      if !blacklisted.contains(staged) && bundleExistsLocked(updateId: staged) {
        return staged
      }
      state.stagedUpdateId = nil
    }
    if let verified = state.verifiedUpdateId {
      if !blacklisted.contains(verified) && bundleExistsLocked(updateId: verified) {
        return verified
      }
      state.verifiedUpdateId = nil
    }
    return nil
  }

  private func bundleExistsLocked(updateId: String) -> Bool {
    guard Self.isSafeUpdateId(updateId) else { return false }
    let bundleURL = updatesDirectory
      .appendingPathComponent(updateId, isDirectory: true)
      .appendingPathComponent(Self.bundleFileName)
    return fileManager.fileExists(atPath: bundleURL.path)
  }

  private func pruneUnusedUpdatesLocked() {
    var keep = Set<String>()
    if let staged = state.stagedUpdateId { keep.insert(staged) }
    if let verified = state.verifiedUpdateId { keep.insert(verified) }
    if let active = launchSnapshot.updateId { keep.insert(active) }
    guard let entries = try? fileManager.contentsOfDirectory(atPath: updatesDirectory.path) else {
      return
    }
    for entry in entries where !keep.contains(entry) {
      try? fileManager.removeItem(at: updatesDirectory.appendingPathComponent(entry, isDirectory: true))
    }
  }

  private func fetchSiblingSignature(manifestURL: URL, headers: [String: String]) async -> String? {
    guard let sigURL = URL(string: "manifest.sig", relativeTo: manifestURL)?.absoluteURL else {
      return nil
    }
    var request = URLRequest(url: sigURL)
    request.httpMethod = "GET"
    request.cachePolicy = .reloadIgnoringLocalCacheData
    for (key, value) in headers {
      request.setValue(value, forHTTPHeaderField: key)
    }
    guard let (data, response) = try? await URLSession.shared.data(for: request),
          let http = response as? HTTPURLResponse,
          (200...299).contains(http.statusCode),
          let text = String(data: data, encoding: .utf8) else {
      return nil
    }
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty ? nil : trimmed
  }

  private func downloadFile(from url: URL, to destination: URL, headers: [String: String]) async throws {
    var request = URLRequest(url: url)
    request.httpMethod = "GET"
    request.cachePolicy = .reloadIgnoringLocalCacheData
    for (key, value) in headers {
      if key.lowercased() == "x-nitro-manifest-url" { continue }
      request.setValue(value, forHTTPHeaderField: key)
    }
    let (tempURL, response) = try await URLSession.shared.download(for: request)
    guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
      let code = (response as? HTTPURLResponse)?.statusCode ?? 0
      throw UpdateStoreError.httpFailure(statusCode: code, url: url.absoluteString)
    }
    if fileManager.fileExists(atPath: destination.path) {
      try fileManager.removeItem(at: destination)
    }
    try fileManager.moveItem(at: tempURL, to: destination)
  }

  private static func parseHeaders(_ headersJson: String) -> [String: String] {
    let trimmed = headersJson.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty, let data = trimmed.data(using: .utf8),
          let dict = try? JSONDecoder().decode([String: String].self, from: data) else {
      return [:]
    }
    return dict
  }

  private static func decodeAndValidateManifest(data: Data) throws -> StoredManifest {
    let manifest: StoredManifest
    do {
      manifest = try JSONDecoder().decode(StoredManifest.self, from: data)
    } catch {
      throw UpdateStoreError.invalidManifest(error.localizedDescription)
    }
    guard manifest.schemaVersion == 1 else {
      throw UpdateStoreError.invalidManifest("Unsupported schemaVersion \(manifest.schemaVersion).")
    }
    guard isSafeUpdateId(manifest.id) else {
      throw UpdateStoreError.unsafeIdentifier(manifest.id)
    }
    guard !manifest.runtimeVersion.isEmpty else {
      throw UpdateStoreError.invalidManifest("runtimeVersion must be non-empty.")
    }
    guard !manifest.channel.isEmpty else {
      throw UpdateStoreError.invalidManifest("channel must be non-empty.")
    }
    guard manifest.platform == "ios" || manifest.platform == "android" else {
      throw UpdateStoreError.invalidManifest("Unsupported platform \(manifest.platform).")
    }
    guard !manifest.createdAt.isEmpty else {
      throw UpdateStoreError.invalidManifest("createdAt must be non-empty.")
    }
    if manifest.directive != "rollBackToEmbedded" {
      guard let url = manifest.bundleUrl, !url.isEmpty,
            let sha = manifest.bundleSha256, isSha256Hex(sha),
            let size = manifest.bundleSize, size > 0 else {
        throw UpdateStoreError.invalidManifest("Update manifest requires valid bundleUrl, bundleSha256, and bundleSize.")
      }
    }
    for asset in manifest.assets ?? [] {
      guard isSafeAssetName(asset.name) else {
        throw UpdateStoreError.unsafeIdentifier(asset.name)
      }
      guard !asset.url.isEmpty, isSha256Hex(asset.sha256), asset.size >= 0 else {
        throw UpdateStoreError.invalidManifest("Invalid asset entry \(asset.name).")
      }
    }
    return manifest
  }

  private static func checkCompatibility(
    manifest: StoredManifest,
    expectedRuntimeVersion: String,
    expectedChannel: String,
    localFrameworkId: String?,
    activeUpdateId: String?,
    isEmbeddedLaunch: Bool,
    blacklistedIds: Set<String>
  ) -> String? {
    if manifest.platform != platformName {
      return "Platform mismatch: manifest targets \(manifest.platform), device is \(platformName)."
    }
    if !expectedRuntimeVersion.isEmpty && manifest.runtimeVersion != expectedRuntimeVersion {
      return "runtimeVersion mismatch: expected \(expectedRuntimeVersion), got \(manifest.runtimeVersion)."
    }
    if !expectedChannel.isEmpty && manifest.channel != expectedChannel {
      return "Channel mismatch: expected \(expectedChannel), got \(manifest.channel)."
    }
    if let localFrameworkId, !localFrameworkId.isEmpty,
       let manifestFrameworkId = manifest.frameworkId, !manifestFrameworkId.isEmpty,
       manifestFrameworkId != localFrameworkId {
      return "frameworkId mismatch: binary has \(localFrameworkId), manifest requires \(manifestFrameworkId)."
    }
    if blacklistedIds.contains(manifest.id) {
      return "Update \(manifest.id) is blacklisted after a previous launch failure."
    }
    if manifest.directive == "rollBackToEmbedded" {
      return isEmbeddedLaunch ? "Already running the embedded bundle." : nil
    }
    if activeUpdateId == manifest.id {
      return "Already running update \(manifest.id)."
    }
    return nil
  }

  private static func resolveURL(_ urlString: String, relativeTo base: URL?) throws -> URL {
    let resolved: URL?
    if let direct = URL(string: urlString), direct.scheme != nil {
      resolved = direct
    } else if let base {
      resolved = URL(string: urlString, relativeTo: base)?.absoluteURL
    } else {
      resolved = nil
    }
    guard let url = resolved, let scheme = url.scheme?.lowercased(),
          scheme == "https" || scheme == "http" else {
      throw UpdateStoreError.invalidURL(urlString)
    }
    return url
  }

  private static let asciiAlphanumeric = CharacterSet(
    charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  )
  private static let asciiIdentifierChars = CharacterSet(
    charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-"
  )

  private static func isSafeUpdateId(_ id: String) -> Bool {
    guard !id.isEmpty, id.count <= 128, !id.contains("..") else { return false }
    guard let first = id.unicodeScalars.first, asciiAlphanumeric.contains(first) else { return false }
    return id.unicodeScalars.allSatisfy { asciiIdentifierChars.contains($0) }
  }

  private static func isSafeAssetName(_ name: String) -> Bool {
    guard !name.isEmpty, name.count <= 255, !name.contains(".."),
          !name.contains("/"), !name.contains("\\") else { return false }
    return name.unicodeScalars.allSatisfy { asciiIdentifierChars.contains($0) }
  }

  private static func isSha256Hex(_ hex: String) -> Bool {
    guard hex.count == 64 else { return false }
    let hexChars = CharacterSet(charactersIn: "0123456789abcdefABCDEF")
    return hex.unicodeScalars.allSatisfy { hexChars.contains($0) }
  }
}
