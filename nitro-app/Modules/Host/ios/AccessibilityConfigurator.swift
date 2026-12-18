internal import UIKit

/// Applies an ``AccessibilityOptions`` state to a UIKit view, replacing the previous one.
enum AccessibilityConfigurator {
  /// Each view's default `isAccessibilityElement` and traits, captured before the first change.
  private static let defaults = NSMapTable<UIView, AccessibilityDefaults>.weakToStrongObjects()

  static func apply(_ options: AccessibilityOptions, to view: UIView) {
    let original = defaults(for: view)
    view.accessibilityIdentifier = options.identifier
    view.accessibilityLabel = options.label
    view.accessibilityHint = options.hint

    var traits = original.traits
    if let role = options.role {
      traits.subtract(roleTraits)
      traits.formUnion(traitsFor(role))
    }
    if options.selected == true { traits.insert(.selected) } else { traits.remove(.selected) }
    if options.disabled == true { traits.insert(.notEnabled) } else { traits.remove(.notEnabled) }
    view.accessibilityTraits = traits

    if let value = options.value {
      view.accessibilityValue = value
    } else if let checked = options.checked {
      view.accessibilityValue = options.role == .switch ? (checked ? "1" : "0") : (checked ? "checked" : "not checked")
    } else {
      view.accessibilityValue = nil
    }

    let hidden = options.hidden ?? false
    view.accessibilityElementsHidden = hidden
    if hidden {
      view.isAccessibilityElement = false
    } else if let accessible = options.accessible {
      view.isAccessibilityElement = accessible
    } else if options.label != nil || (options.role != nil && options.role != AccessibilityRole.none) {
      view.isAccessibilityElement = true
    } else {
      view.isAccessibilityElement = original.isElement
    }
  }

  private static let roleTraits: UIAccessibilityTraits = {
    var traits: UIAccessibilityTraits = [.button, .link, .header, .image, .staticText, .adjustable, .tabBar]
    if #available(iOS 17.0, *) { traits.insert(.toggleButton) }
    return traits
  }()

  private static func traitsFor(_ role: AccessibilityRole) -> UIAccessibilityTraits {
    switch role {
    case .none: return []
    case .button, .checkbox, .radio, .tab: return .button
    case .link: return .link
    case .header: return .header
    case .image: return .image
    case .text: return .staticText
    case .adjustable: return .adjustable
    case .switch:
      if #available(iOS 17.0, *) { return [.button, .toggleButton] }
      return .button
    }
  }

  private static func defaults(for view: UIView) -> AccessibilityDefaults {
    if let existing = defaults.object(forKey: view) { return existing }
    let captured = AccessibilityDefaults(isElement: view.isAccessibilityElement, traits: view.accessibilityTraits)
    defaults.setObject(captured, forKey: view)
    return captured
  }
}

final class AccessibilityDefaults {
  let isElement: Bool
  let traits: UIAccessibilityTraits

  init(isElement: Bool, traits: UIAccessibilityTraits) {
    self.isElement = isElement
    self.traits = traits
  }
}
