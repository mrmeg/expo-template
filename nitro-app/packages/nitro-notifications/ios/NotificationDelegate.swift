internal import Dispatch
internal import Foundation
internal import NitroModules
internal import UIKit
internal import UserNotifications

/// NotificationCenter event names and thread-dictionary keys bridged from the host AppDelegate/SceneDelegate.
///
/// The host app target cannot `import NitroNotifications` directly because this package compiles in
/// C++ interoperability mode. Forward APNs callbacks via NotificationCenter using these exact names.
enum NitroNotificationsEvents {
  static let didRegisterToken = Notification.Name("NitroNotifications.didRegisterToken")
  static let didFailToRegisterToken = Notification.Name("NitroNotifications.didFailToRegisterToken")
  static let didReceiveRemoteNotification = Notification.Name("NitroNotifications.didReceiveRemoteNotification")
  static let didReceiveNotificationResponse = Notification.Name("NitroNotifications.didReceiveNotificationResponse")

  static let deviceTokenThreadKey = "NitroNotifications.deviceToken"
  static let initialResponseThreadKey = "NitroNotifications.initialResponse"
}

/// Objective-C runtime entry point so the host AppDelegate can install `NotificationDelegate` during
/// `application(_:didFinishLaunchingWithOptions:)` before launch finishes without importing this module:
///
/// ```swift
/// (NSClassFromString("NitroNotificationsBootstrap") as? NSObject.Type)?
///   .perform(Selector(("install")))
/// ```
@objc(NitroNotificationsBootstrap)
final class NitroNotificationsBootstrap: NSObject {
  @objc static func install() {
    NotificationDelegate.shared.install()
  }
}

/// Singleton `UNUserNotificationCenterDelegate` and APNs NotificationCenter bridge.
final class NotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
  static let shared = NotificationDelegate()

  private struct ForegroundBehavior {
    var shouldShowBanner: Bool = true
    var shouldShowList: Bool = true
    var shouldPlaySound: Bool = true
    var shouldSetBadge: Bool = true
  }

  private struct PendingTokenRequest {
    let id: UUID
    let timeoutItem: DispatchWorkItem
    let completion: (Result<String, Error>) -> Void
  }

  private let lock = NSLock()
  private var installed = false
  private var behavior = ForegroundBehavior()
  private var onNotificationReceived: (any Callback<String, Void>)?
  private var onNotificationResponse: (any Callback<String, Void>)?
  private var onDevicePushToken: (any Callback<String, Void>)?
  private var lastNotificationResponseJson: String?
  private var cachedDeviceToken: String?
  private var pendingTokenRequests: [PendingTokenRequest] = []
  private var observers: [any NSObjectProtocol] = []

  private static let apnsTimeoutSeconds: TimeInterval = 15.0

  private override init() {
    super.init()
  }

  /// Installs the UNUserNotificationCenter delegate and NotificationCenter APNs observers. Idempotent.
  func install() {
    lock.lock()
    if installed {
      lock.unlock()
      return
    }
    installed = true
    lock.unlock()

    let center = UNUserNotificationCenter.current()
    if center.delegate !== self {
      center.delegate = self
    }

    let notificationCenter = NotificationCenter.default
    let registerObserver = notificationCenter.addObserver(
      forName: NitroNotificationsEvents.didRegisterToken,
      object: nil,
      queue: .main
    ) { [weak self] notification in
      self?.handleDidRegisterTokenNotification(notification)
    }

    let failObserver = notificationCenter.addObserver(
      forName: NitroNotificationsEvents.didFailToRegisterToken,
      object: nil,
      queue: .main
    ) { [weak self] notification in
      self?.handleDidFailToRegisterTokenNotification(notification)
    }

    let remoteObserver = notificationCenter.addObserver(
      forName: NitroNotificationsEvents.didReceiveRemoteNotification,
      object: nil,
      queue: .main
    ) { [weak self] notification in
      self?.handleDidReceiveRemoteNotification(notification)
    }

    let responseObserver = notificationCenter.addObserver(
      forName: NitroNotificationsEvents.didReceiveNotificationResponse,
      object: nil,
      queue: .main
    ) { [weak self] notification in
      if let response = notification.userInfo?["response"] as? UNNotificationResponse {
        self?.recordAndEmitResponse(response)
      }
    }

    lock.lock()
    observers = [registerObserver, failObserver, remoteObserver, responseObserver]
    lock.unlock()

    hydrateEarlyThreadState()
  }

  func setForegroundBehavior(
    shouldShowBanner: Bool,
    shouldShowList: Bool,
    shouldPlaySound: Bool,
    shouldSetBadge: Bool
  ) {
    lock.lock()
    behavior = ForegroundBehavior(
      shouldShowBanner: shouldShowBanner,
      shouldShowList: shouldShowList,
      shouldPlaySound: shouldPlaySound,
      shouldSetBadge: shouldSetBadge
    )
    lock.unlock()
  }

  func setOnNotificationReceived(_ callback: (any Callback<String, Void>)?) {
    lock.lock()
    onNotificationReceived = callback
    lock.unlock()
  }

  func setOnNotificationResponse(_ callback: (any Callback<String, Void>)?) {
    lock.lock()
    onNotificationResponse = callback
    lock.unlock()
  }

  func setOnDevicePushToken(_ callback: (any Callback<String, Void>)?) {
    lock.lock()
    onDevicePushToken = callback
    lock.unlock()
  }

  func getLastNotificationResponse() -> String? {
    hydrateEarlyThreadState()
    lock.lock()
    let value = lastNotificationResponseJson
    lock.unlock()
    return value
  }

  func clearLastNotificationResponse() {
    lock.lock()
    lastNotificationResponseJson = nil
    lock.unlock()
    if Thread.isMainThread {
      Thread.main.threadDictionary.removeObject(forKey: NitroNotificationsEvents.initialResponseThreadKey)
    } else {
      DispatchQueue.main.async {
        Thread.main.threadDictionary.removeObject(forKey: NitroNotificationsEvents.initialResponseThreadKey)
      }
    }
  }

  func requestDevicePushToken(completion: @escaping (Result<String, Error>) -> Void) {
    install()
    hydrateEarlyThreadState()

    lock.lock()
    if let cached = cachedDeviceToken, !cached.isEmpty {
      lock.unlock()
      completion(.success(cached))
      return
    }

    let requestId = UUID()
    let timeoutItem = DispatchWorkItem { [weak self] in
      self?.timeoutTokenRequest(id: requestId)
    }
    pendingTokenRequests.append(
      PendingTokenRequest(id: requestId, timeoutItem: timeoutItem, completion: completion)
    )
    lock.unlock()

    DispatchQueue.main.asyncAfter(
      deadline: .now() + Self.apnsTimeoutSeconds,
      execute: timeoutItem
    )

    DispatchQueue.main.async {
      UIApplication.shared.registerForRemoteNotifications()
    }
  }

  // MARK: - UNUserNotificationCenterDelegate

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    let json = NotificationSerialization.serializeNotification(notification)

    lock.lock()
    let currentBehavior = behavior
    let callback = onNotificationReceived
    lock.unlock()

    if let callback {
      DispatchQueue.main.async {
        callback.callAndForget(json)
      }
    }

    var options: UNNotificationPresentationOptions = []
    if currentBehavior.shouldShowBanner {
      options.insert(.banner)
    }
    if currentBehavior.shouldShowList {
      options.insert(.list)
    }
    if currentBehavior.shouldPlaySound {
      options.insert(.sound)
    }
    if currentBehavior.shouldSetBadge {
      options.insert(.badge)
    }
    completionHandler(options)
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    recordAndEmitResponse(response)
    completionHandler()
  }

  // MARK: - Internal helpers

  private func recordAndEmitResponse(_ response: UNNotificationResponse) {
    let json = NotificationSerialization.serializeResponse(response)

    lock.lock()
    lastNotificationResponseJson = json
    let callback = onNotificationResponse
    lock.unlock()

    if let callback {
      DispatchQueue.main.async {
        callback.callAndForget(json)
      }
    }
  }

  private func hydrateEarlyThreadState() {
    let hydrate = {
      let dict = Thread.main.threadDictionary
      if let rawToken = dict[NitroNotificationsEvents.deviceTokenThreadKey] {
        let token = Self.extractHexToken(from: rawToken)
        if let token, !token.isEmpty {
          self.lock.lock()
          if self.cachedDeviceToken == nil {
            self.cachedDeviceToken = token
          }
          self.lock.unlock()
        }
      }
      if let initialResponse = dict[NitroNotificationsEvents.initialResponseThreadKey] as? UNNotificationResponse {
        dict.removeObject(forKey: NitroNotificationsEvents.initialResponseThreadKey)
        let json = NotificationSerialization.serializeResponse(initialResponse)
        self.lock.lock()
        if self.lastNotificationResponseJson == nil {
          self.lastNotificationResponseJson = json
        }
        self.lock.unlock()
      }
    }

    if Thread.isMainThread {
      hydrate()
    } else {
      DispatchQueue.main.sync(execute: hydrate)
    }
  }

  private func handleDidRegisterTokenNotification(_ notification: Notification) {
    let rawToken =
      notification.userInfo?["deviceToken"]
      ?? notification.userInfo?["token"]
      ?? notification.object
    guard let token = Self.extractHexToken(from: rawToken), !token.isEmpty else {
      return
    }

    lock.lock()
    cachedDeviceToken = token
    let requests = pendingTokenRequests
    pendingTokenRequests = []
    let tokenCallback = onDevicePushToken
    lock.unlock()

    for request in requests {
      request.timeoutItem.cancel()
      request.completion(.success(token))
    }

    if let tokenCallback {
      let eventJson = NotificationSerialization.serializeTokenEvent(token: token)
      DispatchQueue.main.async {
        tokenCallback.callAndForget(eventJson)
      }
    }
  }

  private func handleDidFailToRegisterTokenNotification(_ notification: Notification) {
    let message: String
    if let error = (notification.userInfo?["error"] as? Error) ?? (notification.object as? Error) {
      message = error.localizedDescription
    } else if let text = notification.userInfo?["message"] as? String {
      message = text
    } else {
      message = "Failed to register for remote notifications."
    }

    let failure = RuntimeError("APNS_REGISTRATION_FAILED: \(message)")

    lock.lock()
    let requests = pendingTokenRequests
    pendingTokenRequests = []
    lock.unlock()

    for request in requests {
      request.timeoutItem.cancel()
      request.completion(.failure(failure))
    }
  }

  private func handleDidReceiveRemoteNotification(_ notification: Notification) {
    let userInfo =
      (notification.userInfo?["userInfo"] as? [AnyHashable: Any])
      ?? notification.userInfo
      ?? [:]
    let json = NotificationSerialization.serializeRemoteNotification(userInfo: userInfo)

    lock.lock()
    let callback = onNotificationReceived
    lock.unlock()

    if let callback {
      DispatchQueue.main.async {
        callback.callAndForget(json)
      }
    }
  }

  private func timeoutTokenRequest(id: UUID) {
    lock.lock()
    guard let index = pendingTokenRequests.firstIndex(where: { $0.id == id }) else {
      lock.unlock()
      return
    }
    let request = pendingTokenRequests.remove(at: index)
    lock.unlock()

    let error = RuntimeError(
      "APNS_REGISTRATION_TIMEOUT: Timed out waiting for APNs device token. Ensure AppDelegate forwards "
        + "didRegisterForRemoteNotificationsWithDeviceToken to NotificationCenter (NitroNotifications.didRegisterToken) "
        + "and run on an APNs-capable device."
    )
    request.completion(.failure(error))
  }

  private static func extractHexToken(from value: Any?) -> String? {
    if let data = value as? Data {
      return NotificationSerialization.hexToken(from: data)
    }
    if let string = value as? String {
      return string
    }
    return nil
  }
}
