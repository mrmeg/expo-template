internal import Dispatch
internal import Foundation
internal import NitroModules
internal import UIKit
internal import UserNotifications

/// Native iOS implementation of the `Notifications` HybridObject backed by `UNUserNotificationCenter` and APNs.
final class HybridNotifications: HybridNotificationsSpec {
  override init() throws {
    try super.init()
    NotificationDelegate.shared.install()
  }

  func getPermissions() throws -> any Promise<NotificationPermissionState> {
    let promise: any Promise<NotificationPermissionState> = .pending()
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      promise.resolve(result: Self.permissionState(from: settings))
    }
    return promise
  }

  func requestPermissions(
    alert: Bool,
    badge: Bool,
    sound: Bool,
    provisional: Bool
  ) throws -> any Promise<NotificationPermissionState> {
    var options: UNAuthorizationOptions = []
    if alert { options.insert(.alert) }
    if badge { options.insert(.badge) }
    if sound { options.insert(.sound) }
    if provisional { options.insert(.provisional) }

    let promise: any Promise<NotificationPermissionState> = .pending()
    let center = UNUserNotificationCenter.current()
    center.requestAuthorization(options: options) { _, error in
      if let error {
        promise.reject(error: RuntimeError(error.localizedDescription))
        return
      }
      center.getNotificationSettings { settings in
        promise.resolve(result: Self.permissionState(from: settings))
      }
    }
    return promise
  }

  func getDevicePushToken() throws -> any Promise<DevicePushToken> {
    let promise: any Promise<DevicePushToken> = .pending()
    NotificationDelegate.shared.requestDevicePushToken { result in
      switch result {
      case .success(let token):
        promise.resolve(result: DevicePushToken(type: .ios, data: token))
      case .failure(let error):
        promise.reject(error: error)
      }
    }
    return promise
  }

  func setForegroundBehavior(
    shouldShowBanner: Bool,
    shouldShowList: Bool,
    shouldPlaySound: Bool,
    shouldSetBadge: Bool
  ) throws {
    NotificationDelegate.shared.setForegroundBehavior(
      shouldShowBanner: shouldShowBanner,
      shouldShowList: shouldShowList,
      shouldPlaySound: shouldPlaySound,
      shouldSetBadge: shouldSetBadge
    )
  }

  func setOnNotificationReceived(callback: (any Callback<String, Void>)?) throws {
    NotificationDelegate.shared.setOnNotificationReceived(callback)
  }

  func setOnNotificationResponse(callback: (any Callback<String, Void>)?) throws {
    NotificationDelegate.shared.setOnNotificationResponse(callback)
  }

  func setOnDevicePushToken(callback: (any Callback<String, Void>)?) throws {
    NotificationDelegate.shared.setOnDevicePushToken(callback)
  }

  func getLastNotificationResponse() throws -> String? {
    return NotificationDelegate.shared.getLastNotificationResponse()
  }

  func clearLastNotificationResponse() throws {
    NotificationDelegate.shared.clearLastNotificationResponse()
  }

  func scheduleLocalNotification(
    id: String,
    title: String,
    body: String,
    dataJson: String,
    channelId: String?,
    delaySeconds: Double,
    sound: Bool,
    badge: Double?
  ) throws -> any Promise<String> {
    let identifier = id.isEmpty ? UUID().uuidString : id
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = body
    content.userInfo = NotificationSerialization.parseDataObject(from: dataJson)
    if sound {
      content.sound = .default
    }
    if let badge {
      content.badge = NSNumber(value: max(0, Int(badge.rounded(.towardZero))))
    }

    let trigger: UNNotificationTrigger?
    if delaySeconds > 0 {
      trigger = UNTimeIntervalNotificationTrigger(
        timeInterval: max(delaySeconds, 0.001),
        repeats: false
      )
    } else {
      trigger = nil
    }

    let request = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)
    let promise: any Promise<String> = .pending()
    UNUserNotificationCenter.current().add(request) { error in
      if let error {
        promise.reject(error: RuntimeError(error.localizedDescription))
      } else {
        promise.resolve(result: identifier)
      }
    }
    return promise
  }

  func cancelScheduledNotification(id: String) throws -> any Promise<Void> {
    UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
    return .resolved()
  }

  func cancelAllScheduledNotifications() throws -> any Promise<Void> {
    UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    return .resolved()
  }

  func dismissAllNotifications() throws -> any Promise<Void> {
    UNUserNotificationCenter.current().removeAllDeliveredNotifications()
    return .resolved()
  }

  func getBadgeCount() throws -> any Promise<Double> {
    let promise: any Promise<Double> = .pending()
    DispatchQueue.main.async {
      promise.resolve(result: Double(UIApplication.shared.applicationIconBadgeNumber))
    }
    return promise
  }

  func setBadgeCount(count: Double) throws -> any Promise<Bool> {
    let normalized = max(0, Int(count.rounded(.towardZero)))
    let promise: any Promise<Bool> = .pending()
    if #available(iOS 16.0, *) {
      UNUserNotificationCenter.current().setBadgeCount(normalized) { error in
        if let error {
          promise.reject(error: RuntimeError(error.localizedDescription))
        } else {
          promise.resolve(result: true)
        }
      }
    } else {
      DispatchQueue.main.async {
        UIApplication.shared.applicationIconBadgeNumber = normalized
        promise.resolve(result: true)
      }
    }
    return promise
  }

  // Notification channels are an Android-only concept.
  func setNotificationChannel(
    id: String,
    name: String,
    importance: Double,
    description: String?,
    showBadge: Bool,
    enableVibrate: Bool,
    enableLights: Bool,
    lightColor: String?,
    sound: String?
  ) throws -> any Promise<Void> {
    return .resolved()
  }

  func deleteNotificationChannel(id: String) throws -> any Promise<Void> {
    return .resolved()
  }

  func getNotificationChannels() throws -> any Promise<String> {
    return .resolved(with: "[]")
  }

  // MARK: - Helpers

  private static func permissionState(from settings: UNNotificationSettings) -> NotificationPermissionState {
    let authStatus = settings.authorizationStatus
    let status: NotificationPermissionStatus
    let granted: Bool
    let canAskAgain: Bool

    switch authStatus {
    case .authorized:
      status = .granted
      granted = true
      canAskAgain = true
    case .ephemeral:
      status = .granted
      granted = true
      canAskAgain = true
    case .denied:
      status = .denied
      granted = false
      canAskAgain = false
    case .notDetermined:
      status = .undetermined
      granted = false
      canAskAgain = true
    case .provisional:
      status = .undetermined
      granted = false
      canAskAgain = true
    @unknown default:
      status = .undetermined
      granted = false
      canAskAgain = true
    }

    return NotificationPermissionState(
      status: status,
      granted: granted,
      canAskAgain: canAskAgain,
      iosStatus: Double(authStatus.rawValue)
    )
  }
}
