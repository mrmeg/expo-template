internal import NitroModules
internal import UIKit

/// The app's foreground state and the URLs that open it.
///
/// The app target's scene delegate receives the URLs. It cannot import this module, which compiles in C++
/// interoperability mode, so it leaves the launch URL in the main thread's dictionary and posts each later one
/// as a notification. `ios/NitroUI/SceneDelegate.swift` holds the other half and repeats the two names.
enum AppEvents {
  static let initialURLKey = "AppHost.initialURL"
  static let openURLNotification = Notification.Name("AppHost.openURL")

  private static var stateObservers: [any NSObjectProtocol] = []
  private static var urlObserver: (any NSObjectProtocol)?

  static var state: String {
    switch UIApplication.shared.applicationState {
    case .active: return "active"
    case .inactive: return "inactive"
    case .background: return "background"
    @unknown default: return "active"
    }
  }

  static var initialURL: String? {
    return Thread.main.threadDictionary[initialURLKey] as? String
  }

  static func setOnStateChange(_ callback: (any Callback<String, Void>)?) {
    let center = NotificationCenter.default
    for observer in stateObservers { center.removeObserver(observer) }
    stateObservers = []
    guard let callback else { return }
    // Returning from the background passes through inactive, as leaving does.
    let states: [(Notification.Name, String)] = [
      (UIApplication.didBecomeActiveNotification, "active"),
      (UIApplication.willResignActiveNotification, "inactive"),
      (UIApplication.didEnterBackgroundNotification, "background"),
      (UIApplication.willEnterForegroundNotification, "inactive"),
    ]
    stateObservers = states.map { name, state in
      center.addObserver(forName: name, object: nil, queue: .main) { _ in
        callback.callAndForget(state)
      }
    }
  }

  static func setOnOpenURL(_ callback: (any Callback<String, Void>)?) {
    let center = NotificationCenter.default
    if let urlObserver { center.removeObserver(urlObserver) }
    urlObserver = nil
    guard let callback else { return }
    urlObserver = center.addObserver(forName: openURLNotification, object: nil, queue: .main) { notification in
      guard let url = notification.userInfo?["url"] as? String else { return }
      callback.callAndForget(url)
    }
  }
}
