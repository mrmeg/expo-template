internal import Dispatch
internal import Foundation
internal import NitroModules

/// Native iOS implementation of the `Updates` HybridObject.
final class HybridUpdates: HybridUpdatesSpec {
  static func configure(publicKeyBase64: String?, runtimeVersion: String, channel: String) throws {
    UpdateStore.shared.configure(
      publicKeyBase64: publicKeyBase64,
      runtimeVersion: runtimeVersion,
      channel: channel
    )
  }

  static func getLaunchInfo() throws -> LaunchInfo {
    return UpdateStore.shared.getLaunchInfo()
  }

  static func checkForUpdate(manifestUrl: String, headersJson: String) throws -> any Promise<UpdateCheckResult> {
    return Promise___NitroUpdates__UpdateCheckResult.async {
      try await UpdateStore.shared.checkForUpdate(manifestUrl: manifestUrl, headersJson: headersJson)
    }
  }

  static func downloadAndStageUpdate(
    manifestJson: String,
    signature: String?,
    headersJson: String
  ) throws -> any Promise<StageResult> {
    return Promise___NitroUpdates__StageResult.async {
      try await UpdateStore.shared.downloadAndStageUpdate(
        manifestJson: manifestJson,
        signature: signature,
        headersJson: headersJson
      )
    }
  }

  static func confirmReady() throws {
    UpdateStore.shared.confirmReady()
  }

  static func reload() throws {
    DispatchQueue.main.async {
      NotificationCenter.default.post(
        name: Notification.Name("NitroUpdates.reloadRuntime"),
        object: nil
      )
    }
  }

  static func rollbackToEmbedded() throws {
    UpdateStore.shared.rollbackToEmbedded()
  }

  static func hasAsset(name: String) throws -> Bool {
    return UpdateStore.shared.hasAsset(name: name)
  }

  static func readAssetBase64(name: String) throws -> any Promise<String?> {
    return Promise_swift__Optional_swift__String_.parallel {
      try UpdateStore.shared.readAssetBase64(name: name)
    }
  }

  static func getUpdateDirectory() throws -> String? {
    return UpdateStore.shared.getUpdateDirectory()
  }
}
