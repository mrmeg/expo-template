internal import CoreGraphics
internal import Foundation
internal import UIKit

/// Reads back the native settings this module changes, for tests running in the app.
enum ViewDescription {
  static func json(for view: UIView) -> String {
    var result: [String: Any] = [
      "class": String(describing: type(of: view)),
      "isAccessibilityElement": view.isAccessibilityElement,
      "accessibilityElementsHidden": view.accessibilityElementsHidden,
      "traits": traitNames(view.accessibilityTraits),
    ]
    result["identifier"] = view.accessibilityIdentifier
    result["label"] = view.accessibilityLabel
    result["hint"] = view.accessibilityHint
    result["value"] = view.accessibilityValue
    result["tintColor"] = HostColor.hex(view.tintColor)
    result["windowTintColor"] = HostColor.hex(ChromeTint.current())
    result["statusBarStyle"] = ChromeTint.currentStatusBarStyle().stringValue
    if let headerInfo = HeaderButtonsConfigurator.describe(for: view) {
      for (key, value) in headerInfo {
        result[key] = value
      }
    }
    if let label = view as? UILabel {
      for (key, value) in TextConfigurator.describe(label) {
        result[key] = value
      }
    }
    if let input = view as? any HostTextTraits {
      result["secureTextEntry"] = input.isSecureTextEntry
      result["keyboardType"] = input.keyboardType.rawValue
      result["returnKeyType"] = input.returnKeyType.rawValue
      result["autocapitalizationType"] = input.autocapitalizationType.rawValue
      result["autocorrectionType"] = input.autocorrectionType.rawValue
      result["textContentType"] = input.textContentType?.rawValue
      result["hasSubmitHandler"] = SubmitEditingHandlers.hasHandler(view)
    }
    if let field = view as? UITextField {
      result["textColor"] = HostColor.hex(field.textColor)
      result["fontName"] = field.font?.fontName
      result["fontSize"] = field.font.map { Double($0.pointSize) }
      result["textAlignment"] = field.textAlignment.rawValue
      result["editable"] = field.isEnabled
      if let placeholder = field.attributedPlaceholder, placeholder.length > 0 {
        let color = placeholder.attribute(.foregroundColor, at: 0, effectiveRange: nil) as? UIColor
        result["placeholder"] = placeholder.string
        result["placeholderColor"] = HostColor.hex(color)
      }
    }
    if let textView = view as? UITextView {
      result["textColor"] = HostColor.hex(textView.textColor)
      result["fontName"] = textView.font?.fontName
      result["fontSize"] = textView.font.map { Double($0.pointSize) }
      result["textAlignment"] = textView.textAlignment.rawValue
      result["editable"] = textView.isEditable
      if let label = textView.subviews.compactMap({ $0 as? UILabel }).first {
        result["placeholder"] = label.text
        result["placeholderColor"] = HostColor.hex(label.textColor)
      }
    }
    if let scrollView = view as? UIScrollView, view is UITextView == false {
      result["scrollEnabled"] = scrollView.isScrollEnabled
      result["bounces"] = scrollView.bounces
      result["alwaysBounceVertical"] = scrollView.alwaysBounceVertical
      result["alwaysBounceHorizontal"] = scrollView.alwaysBounceHorizontal
      result["keyboardDismissMode"] = scrollView.keyboardDismissMode.rawValue
      result["pagingEnabled"] = scrollView.isPagingEnabled
      if #available(iOS 26.0, *) {
        result["topEdgeEffectHidden"] = scrollView.topEdgeEffect.isHidden
        result["bottomEdgeEffectHidden"] = scrollView.bottomEdgeEffect.isHidden
      }
      result["contentOffset"] = ["x": scrollView.contentOffset.x, "y": scrollView.contentOffset.y]
      result["hasRefreshControl"] = RefreshConfigurator.hasRefreshControl(scrollView)
      result["refreshing"] = RefreshConfigurator.isRefreshing(scrollView)
      result["refreshTintColor"] = HostColor.hex(RefreshConfigurator.tintColor(scrollView))
    }
    if let webContainer = view as? WebViewContainerView {
      result["webViewJavaScriptEnabled"] = webContainer.javaScriptEnabled
      result["webViewAllowsBackForwardNavigationGestures"] = webContainer.allowsBackForwardNavigationGestures
      result["webViewUserAgent"] = webContainer.userAgent
      result["webViewUrl"] = webContainer.currentUrl
    }
    if let videoContainer = view as? VideoContainerView {
      result["videoSurfaceWidth"] = Double(videoContainer.surfaceBoundsSize.width)
      result["videoSurfaceHeight"] = Double(videoContainer.surfaceBoundsSize.height)
      result["videoSurfaceClipped"] = videoContainer.isSurfaceClipped
    }
    guard let data = try? JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]) else { return "{}" }
    return String(data: data, encoding: .utf8) ?? "{}"
  }

  private static func traitNames(_ traits: UIAccessibilityTraits) -> [String] {
    var names: [(UIAccessibilityTraits, String)] = [
      (.button, "button"), (.link, "link"), (.header, "header"), (.image, "image"), (.staticText, "text"),
      (.adjustable, "adjustable"), (.selected, "selected"), (.notEnabled, "notEnabled"), (.tabBar, "tabBar"),
    ]
    if #available(iOS 17.0, *) { names.append((.toggleButton, "toggleButton")) }
    return names.filter { traits.contains($0.0) }.map(\.1)
  }
}
