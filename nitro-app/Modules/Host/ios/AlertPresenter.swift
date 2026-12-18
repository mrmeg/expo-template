internal import NitroModules
internal import UIKit

enum AlertPresenter {
  static func present(_ options: AlertOptions, completion: @escaping (Int) -> Void) throws {
    guard options.buttons.isEmpty == false else {
      throw RuntimeError("showAlert needs at least one button.")
    }
    guard let presenter = topViewController() else {
      throw RuntimeError("showAlert found no view controller to present from.")
    }
    let alert = UIAlertController(title: options.title, message: options.message, preferredStyle: .alert)
    var hasCancel = false
    for (index, button) in options.buttons.enumerated() {
      var style: UIAlertAction.Style
      switch button.style ?? .default {
      case .default: style = .default
      case .cancel: style = .cancel
      case .destructive: style = .destructive
      }
      // UIKit allows one cancel action per alert.
      if style == .cancel {
        if hasCancel { style = .default }
        hasCancel = true
      }
      alert.addAction(UIAlertAction(title: button.text, style: style) { _ in completion(index) })
    }
    presenter.present(alert, animated: true)
  }

  private static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let windows = scenes.flatMap(\.windows)
    let window = windows.first(where: \.isKeyWindow) ?? windows.first
    var top = window?.rootViewController
    while let presented = top?.presentedViewController, presented.isBeingDismissed == false {
      top = presented
    }
    return top
  }
}
