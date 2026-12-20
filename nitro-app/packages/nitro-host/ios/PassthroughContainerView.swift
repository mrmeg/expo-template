internal import UIKit

/// Lets touches through wherever no subview takes them, like React Native's `pointerEvents="box-none"`.
final class PassthroughContainerView: UIView {
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let hit = super.hitTest(point, with: event)
    return hit === self ? nil : hit
  }
}
