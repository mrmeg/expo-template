internal import Foundation

/// Objective-C runtime bridge so the host `AppDelegate` can query `UpdateStore` from a
/// `NitroUIRuntime.BundleLoader` without importing `NitroUpdates` (which compiles in C++ interop mode).
@objc(NitroUpdatesBootstrap)
final class NitroUpdatesBootstrap: NSObject {
  @objc static func resolveLaunchBundleURL() -> NSURL? {
    return UpdateStore.shared.resolveLaunchBundleURL() as NSURL?
  }

  @objc static func didFailToLoadBundle(_ url: NSURL, error: NSError) {
    UpdateStore.shared.didFailToLoadBundle(at: url as URL, error: error)
  }
}
