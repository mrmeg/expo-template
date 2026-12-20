internal import NitroModules
internal import UIKit

/// Applies ``ScrollOptions`` to NitroUI's UIScrollView.
enum ScrollConfigurator {
  static func scrollView(of view: UIView) throws -> UIScrollView {
    guard let scrollView = view as? UIScrollView else {
      throw RuntimeError("Expected a NitroUI ScrollView, got \(type(of: view)).")
    }
    return scrollView
  }

  static func apply(_ options: ScrollSettings, to scrollView: UIScrollView) {
    if let scrollEnabled = options.scrollEnabled { scrollView.isScrollEnabled = scrollEnabled }
    if let bounces = options.bounces { scrollView.bounces = bounces }
    if let vertical = options.alwaysBounceVertical { scrollView.alwaysBounceVertical = vertical }
    if let horizontal = options.alwaysBounceHorizontal { scrollView.alwaysBounceHorizontal = horizontal }
    if let mode = options.keyboardDismissMode {
      switch mode {
      case .none: scrollView.keyboardDismissMode = .none
      case .onDrag: scrollView.keyboardDismissMode = .onDrag
      case .interactive: scrollView.keyboardDismissMode = .interactive
      }
    }
    if let paging = options.pagingEnabled { scrollView.isPagingEnabled = paging }
  }
}

/// The scroll settings to change; nil leaves a setting as it is.
struct ScrollSettings {
  var scrollEnabled: Bool?
  var bounces: Bool?
  var alwaysBounceVertical: Bool?
  var alwaysBounceHorizontal: Bool?
  var keyboardDismissMode: KeyboardDismissMode?
  var pagingEnabled: Bool?
}
