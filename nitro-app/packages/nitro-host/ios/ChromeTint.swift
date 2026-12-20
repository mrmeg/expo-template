internal import UIKit

/// Sets the tint every window inherits, which colors the tab bar's selected item and, before iOS 26, the navigation
/// bar's back button. From iOS 26 the back button ignores inherited tint and takes the tint of the back item of the
/// screen below (nitro-ui-navigation's UINavigationController+HeaderTint.swift): use the screen's `headerTintColor`.
enum ChromeTint {
  private static var statusBarStyle: StatusBarStyle = .auto

  static func set(_ color: UIColor?) {
    for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
      for window in scene.windows {
        window.tintColor = color
      }
    }
  }

  static func current() -> UIColor? {
    for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
      if let window = scene.windows.first(where: { $0.isKeyWindow }) ?? scene.windows.first {
        return window.tintColor
      }
    }
    return nil
  }

  /// iOS derives status bar appearance from the presenting view controller; keep the requested style for inspection.
  static func setStatusBarStyle(_ style: StatusBarStyle) {
    statusBarStyle = style
  }

  static func currentStatusBarStyle() -> StatusBarStyle {
    return statusBarStyle
  }
}
