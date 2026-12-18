internal import UIKit
internal import UIKit.UIGestureRecognizerSubclass

/// Keeps a tap on a text field from the tap recognizers of the views around it.
///
/// In React Native a tap on a field belongs to the field: a pressable around it does not fire, and
/// a scroll view does not put the keyboard away. UIKit also asks the tap recognizers of the views
/// around a field that has focus, because the field's own tap waits to see whether a second tap
/// follows. NitroUI's pressables and the app's tap-away handlers would then run on a tap that only
/// moves the caret.
///
/// This recognizer begins when a finger goes down on the field. While it runs, tap and long-press
/// recognizers on views outside the field cannot recognize. It takes no touch from the field, and
/// it leaves the field's own recognizers and every pan (scrolling) alone.
final class TapClaimRecognizer: UIGestureRecognizer {
  /// Adds the recognizer to `view` unless it already has one.
  static func attach(to view: UIView) {
    let attached = view.gestureRecognizers?.contains { $0 is TapClaimRecognizer } ?? false
    if !attached { view.addGestureRecognizer(TapClaimRecognizer(target: nil, action: nil)) }
  }

  override init(target: Any?, action: Selector?) {
    super.init(target: target, action: action)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    if state == .possible { state = .began }
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    if state == .began || state == .changed { state = .changed }
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    state = state == .possible ? .failed : .ended
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    state = state == .possible ? .failed : .cancelled
  }

  override func canPrevent(_ preventedGestureRecognizer: UIGestureRecognizer) -> Bool {
    guard preventedGestureRecognizer is UITapGestureRecognizer || preventedGestureRecognizer is UILongPressGestureRecognizer else {
      return false
    }
    guard let field = view, let other = preventedGestureRecognizer.view else { return false }
    // `isDescendant(of:)` is true for the field itself, so its own recognizers stay.
    return !other.isDescendant(of: field)
  }

  override func canBePrevented(by preventingGestureRecognizer: UIGestureRecognizer) -> Bool {
    false
  }
}
