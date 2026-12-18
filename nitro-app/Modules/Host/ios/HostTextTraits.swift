internal import UIKit

/// The text input traits UITextField and UITextView both implement, as settable requirements.
/// `UITextInputTraits` declares them optional, which makes them read-only through the protocol.
protocol HostTextTraits: UIView {
  var isSecureTextEntry: Bool { get set }
  var keyboardType: UIKeyboardType { get set }
  var returnKeyType: UIReturnKeyType { get set }
  var autocapitalizationType: UITextAutocapitalizationType { get set }
  var autocorrectionType: UITextAutocorrectionType { get set }
  var spellCheckingType: UITextSpellCheckingType { get set }
  var textContentType: UITextContentType! { get set }
}

extension UITextField: HostTextTraits {}
extension UITextView: HostTextTraits {}
