import Foundation
import UIKit
import UserNotifications

/// Optional drop-in helper for your iOS app target (`AppDelegate.swift` and `SceneDelegate.swift`).
///
/// `NitroNotifications` compiles in C++ interoperability mode, so the host app target cannot `import NitroNotifications`
/// directly. Copy this file into your Xcode app target (or post the NotificationCenter events inline) and forward
/// APNs callbacks here.
public enum NitroNotificationsAppDelegateBridge {
  public static let didRegisterToken = Notification.Name("NitroNotifications.didRegisterToken")
  public static let didFailToRegisterToken = Notification.Name("NitroNotifications.didFailToRegisterToken")
  public static let didReceiveRemoteNotification = Notification.Name("NitroNotifications.didReceiveRemoteNotification")
  public static let didReceiveNotificationResponse = Notification.Name("NitroNotifications.didReceiveNotificationResponse")

  /// Call inside `application(_:didFinishLaunchingWithOptions:)` so cold-start notification taps are captured
  /// before launch finishes.
  public static func install() {
    (NSClassFromString("NitroNotificationsBootstrap") as? NSObject.Type)?
      .perform(Selector(("install")))
  }

  /// Call inside `application(_:didRegisterForRemoteNotificationsWithDeviceToken:)`.
  public static func didRegisterForRemoteNotifications(deviceToken: Data) {
    Thread.main.threadDictionary["NitroNotifications.deviceToken"] = deviceToken
    NotificationCenter.default.post(
      name: didRegisterToken,
      object: nil,
      userInfo: ["deviceToken": deviceToken]
    )
  }

  /// Call inside `application(_:didFailToRegisterForRemoteNotificationsWithError:)`.
  public static func didFailToRegisterForRemoteNotifications(error: Error) {
    NotificationCenter.default.post(
      name: didFailToRegisterToken,
      object: nil,
      userInfo: ["error": error]
    )
  }

  /// Call inside `application(_:didReceiveRemoteNotification:fetchCompletionHandler:)`.
  public static func didReceiveRemoteNotification(userInfo: [AnyHashable: Any]) {
    NotificationCenter.default.post(
      name: didReceiveRemoteNotification,
      object: nil,
      userInfo: ["userInfo": userInfo]
    )
  }

  /// Optional: call inside `SceneDelegate.scene(_:willConnectTo:options:)` if `connectionOptions.notificationResponse`
  /// is present.
  public static func didReceiveNotificationResponse(_ response: UNNotificationResponse) {
    Thread.main.threadDictionary["NitroNotifications.initialResponse"] = response
    NotificationCenter.default.post(
      name: didReceiveNotificationResponse,
      object: nil,
      userInfo: ["response": response]
    )
  }
}
