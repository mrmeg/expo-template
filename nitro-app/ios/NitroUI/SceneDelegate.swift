import NitroUIRuntime
import UIKit

/// Passes the URLs that open the app to the `app-host` module (`Modules/Host/ios/AppEvents.swift`).
///
/// That module compiles in C++ interoperability mode, which this target cannot import, so the launch URL goes in
/// the main thread's dictionary and each later one is posted as a notification. Both names repeat there.
final class SceneDelegate: NitroUISceneDelegate {
  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    if let url = connectionOptions.urlContexts.first?.url {
      Thread.main.threadDictionary["AppHost.initialURL"] = url.absoluteString
    }
    if let response = connectionOptions.notificationResponse {
      Thread.main.threadDictionary["NitroNotifications.initialResponse"] = response
      NotificationCenter.default.post(
        name: Notification.Name("NitroNotifications.didReceiveNotificationResponse"),
        object: nil,
        userInfo: ["response": response]
      )
    }
    super.scene(scene, willConnectTo: session, options: connectionOptions)
  }

  @objc(scene:openURLContexts:)
  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      NotificationCenter.default.post(
        name: Notification.Name("AppHost.openURL"),
        object: nil,
        userInfo: ["url": context.url.absoluteString]
      )
    }
  }
}
