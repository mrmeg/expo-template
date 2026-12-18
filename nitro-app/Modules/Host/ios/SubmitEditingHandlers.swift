internal import NitroModules
internal import UIKit

/// Return-key callbacks. NitroUI owns the text field's delegate, so this listens to the
/// `editingDidEndOnExit` control event instead, which UIKit sends when the return key is pressed.
enum SubmitEditingHandlers {
  private static let actionIdentifier = UIAction.Identifier("app.host.submitEditing")

  static func set(_ callback: (any Callback<String, Void>)?, on view: UIView) throws {
    guard let field = view as? UITextField else {
      if view is UITextView {
        // A multiline text view inserts a newline on return and sends no submit event.
        throw RuntimeError("setOnSubmitEditing supports single-line inputs only. A multiline input inserts a newline on return.")
      }
      throw RuntimeError("Expected a NitroUI TextInput, got \(type(of: view)).")
    }
    field.removeAction(identifiedBy: actionIdentifier, for: .editingDidEndOnExit)
    guard let callback else { return }
    let action = UIAction(identifier: actionIdentifier) { [weak field] _ in
      callback.callAndForget(field?.text ?? "")
    }
    field.addAction(action, for: .editingDidEndOnExit)
  }

  static func hasHandler(_ view: UIView) -> Bool {
    guard let field = view as? UITextField else { return false }
    var found = false
    field.enumerateEventHandlers { action, _, event, _ in
      if action?.identifier == actionIdentifier && event.contains(.editingDidEndOnExit) { found = true }
    }
    return found
  }
}
