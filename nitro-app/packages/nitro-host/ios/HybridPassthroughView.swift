internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// A plain NitroUI view that never takes a touch itself. Its children lay out and take touches as usual.
final class HybridPassthroughView: HybridPassthroughViewSpec {
  typealias AllowedChildrenType = any View

  let view = PassthroughContainerView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []
}
