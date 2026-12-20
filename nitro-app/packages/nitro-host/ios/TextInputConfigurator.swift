internal import NitroModules
internal import UIKit

/// Applies ``TextInputOptions`` to NitroUI's UITextField (single line) or UITextView (multiline).
enum TextInputConfigurator {
  /// Placeholder colors per single-line field, reapplied when NitroUI replaces the placeholder string.
  private static let placeholderColors = NSMapTable<UITextField, UIColor>.weakToStrongObjects()

  static func apply(_ options: TextInputOptions, to view: UIView) throws {
    guard let input = view as? any HostTextTraits else {
      throw RuntimeError("Expected a NitroUI TextInput, got \(type(of: view)).")
    }
    TapClaimRecognizer.attach(to: view)
    var traitsChanged = false
    if let secure = options.secureTextEntry {
      input.isSecureTextEntry = secure
      traitsChanged = true
    }
    if let keyboardType = options.keyboardType {
      input.keyboardType = uiKeyboardType(keyboardType)
      traitsChanged = true
    }
    if let returnKeyType = options.returnKeyType {
      input.returnKeyType = uiReturnKeyType(returnKeyType)
      traitsChanged = true
    }
    if let autoCapitalize = options.autoCapitalize {
      input.autocapitalizationType = uiAutocapitalization(autoCapitalize)
      traitsChanged = true
    }
    if let autoCorrect = options.autoCorrect {
      input.autocorrectionType = autoCorrect ? .yes : .no
      input.spellCheckingType = autoCorrect ? .yes : .no
      traitsChanged = true
    }
    if let autoComplete = options.autoComplete {
      input.textContentType = uiTextContentType(autoComplete)
      traitsChanged = true
    }
    if let color = options.color {
      let uiColor = try HostColor.uiColor(color)
      if let field = view as? UITextField { field.textColor = uiColor }
      if let textView = view as? UITextView { textView.textColor = uiColor }
    }
    if let color = options.placeholderColor {
      let uiColor = try HostColor.uiColor(color)
      if let field = view as? UITextField {
        placeholderColors.setObject(uiColor, forKey: field)
        applyPlaceholderColor(to: field)
      } else {
        // NitroUI's multiline input draws its placeholder with its own label.
        for case let label as UILabel in view.subviews { label.textColor = uiColor }
      }
    }
    if let color = options.selectionColor {
      view.tintColor = try HostColor.uiColor(color)
    }
    if let textAlign = options.textAlign {
      let alignment = nsTextAlignment(textAlign)
      if let field = view as? UITextField { field.textAlignment = alignment }
      if let textView = view as? UITextView {
        textView.textAlignment = alignment
        for case let label as UILabel in view.subviews { label.textAlignment = alignment }
      }
    }
    if let editable = options.editable {
      if let field = view as? UITextField { field.isEnabled = editable }
      if let textView = view as? UITextView { textView.isEditable = editable }
      if editable == false { view.resignFirstResponder() }
    }
    if traitsChanged && view.isFirstResponder {
      view.reloadInputViews()
    }
  }

  /// Colors the current placeholder. NitroUI replaces `placeholder`, which drops the attributes, so the
  /// JavaScript side calls this again through `configureTextInput` when the placeholder changes.
  private static func applyPlaceholderColor(to field: UITextField) {
    guard let color = placeholderColors.object(forKey: field), let placeholder = field.placeholder else { return }
    field.attributedPlaceholder = NSAttributedString(string: placeholder, attributes: [.foregroundColor: color])
  }

  static func setFont(_ font: UIFont, on view: UIView) throws {
    if let field = view as? UITextField {
      field.font = font
      applyPlaceholderColor(to: field)
    } else if let textView = view as? UITextView {
      textView.font = font
      for case let label as UILabel in view.subviews { label.font = font }
    } else {
      throw RuntimeError("Expected a NitroUI TextInput, got \(type(of: view)).")
    }
  }

  private static func uiKeyboardType(_ type: KeyboardType) -> UIKeyboardType {
    switch type {
    case .default: return .default
    case .emailAddress: return .emailAddress
    // React Native's `numeric` on iOS: digits and a decimal point.
    case .numeric: return .decimalPad
    case .numberPad: return .numberPad
    case .decimalPad: return .decimalPad
    case .phonePad: return .phonePad
    case .url: return .URL
    }
  }

  private static func uiReturnKeyType(_ type: ReturnKeyType) -> UIReturnKeyType {
    switch type {
    case .default: return .default
    case .done: return .done
    case .go: return .go
    case .next: return .next
    case .search: return .search
    case .send: return .send
    }
  }

  private static func uiAutocapitalization(_ type: AutoCapitalize) -> UITextAutocapitalizationType {
    switch type {
    case .none: return .none
    case .sentences: return .sentences
    case .words: return .words
    case .characters: return .allCharacters
    }
  }

  private static func uiTextContentType(_ type: AutoComplete) -> UITextContentType? {
    switch type {
    case .off: return nil
    case .email: return .emailAddress
    case .username: return .username
    case .password: return .password
    case .newPassword: return .newPassword
    case .oneTimeCode: return .oneTimeCode
    case .name: return .name
    case .givenName: return .givenName
    case .familyName: return .familyName
    case .tel: return .telephoneNumber
    case .streetAddress: return .fullStreetAddress
    case .postalCode: return .postalCode
    case .url: return .URL
    }
  }

  private static func nsTextAlignment(_ align: TextAlign) -> NSTextAlignment {
    switch align {
    case .natural: return .natural
    case .left: return .left
    case .center: return .center
    case .right: return .right
    }
  }
}
