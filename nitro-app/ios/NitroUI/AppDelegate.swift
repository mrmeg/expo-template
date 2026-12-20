import NitroUIApp
import NitroUIDev
import NitroUIRuntime
import UIKit

@MainActor
private final class UpdatesBundleLoader: BundleLoader {
  private let bootstrapClass: AnyClass? = NSClassFromString("NitroUpdatesBootstrap")

  func resolveLaunchBundleURL() -> URL? {
    guard let cls = bootstrapClass as? NSObject.Type else { return nil }
    let selector = Selector(("resolveLaunchBundleURL"))
    guard cls.responds(to: selector) else { return nil }
    return cls.perform(selector)?.takeUnretainedValue() as? URL
  }

  func didFailToLoadBundle(at url: URL, error: Error) {
    guard let cls = bootstrapClass as? NSObject.Type else { return }
    let selector = Selector(("didFailToLoadBundle:error:"))
    guard cls.responds(to: selector) else { return }
    _ = cls.perform(selector, with: url as NSURL, with: error as NSError)
  }
}

@main
final class AppDelegate: NitroUIAppDelegate {
  private var updatesReloadObserver: (any NSObjectProtocol)?

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    nitroUIRegisterAppModules()
    #if !DEBUG
    NitroUIAppDelegate.bundleLoader = UpdatesBundleLoader()
    #endif
    updatesReloadObserver = NotificationCenter.default.addObserver(
      forName: Notification.Name("NitroUpdates.reloadRuntime"),
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.reloadRuntime()
    }
    (NSClassFromString("NitroNotificationsBootstrap") as? NSObject.Type)?
      .perform(Selector(("install")))
    registerDevLoader()
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func application(
    _ application: UIApplication,
    didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
  ) {
    Thread.main.threadDictionary["NitroNotifications.deviceToken"] = deviceToken
    NotificationCenter.default.post(
      name: Notification.Name("NitroNotifications.didRegisterToken"),
      object: nil,
      userInfo: ["deviceToken": deviceToken]
    )
  }

  func application(
    _ application: UIApplication,
    didFailToRegisterForRemoteNotificationsWithError error: Error
  ) {
    NotificationCenter.default.post(
      name: Notification.Name("NitroNotifications.didFailToRegisterToken"),
      object: nil,
      userInfo: ["error": error]
    )
  }

  func application(
    _ application: UIApplication,
    didReceiveRemoteNotification userInfo: [AnyHashable: Any],
    fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
  ) {
    NotificationCenter.default.post(
      name: Notification.Name("NitroNotifications.didReceiveRemoteNotification"),
      object: nil,
      userInfo: ["userInfo": userInfo]
    )
    completionHandler(.noData)
  }
}
