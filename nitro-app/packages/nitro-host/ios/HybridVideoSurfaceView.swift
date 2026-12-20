internal import CoreGraphics
internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// Native video surface registered with NitroUI's renderer.
final class HybridVideoSurfaceView: HybridVideoSurfaceViewSpec {
  typealias AllowedChildrenType = any View

  let view = VideoContainerView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  func setFrame(frame: Frame) throws {
    let width = max(0, frame.width)
    let height = max(0, frame.height)
    view.bounds.size = CGSize(width: width, height: height)
    view.center = CGPoint(x: frame.x + width / 2, y: frame.y + height / 2)
    view.updateSurfaceBounds()
  }

  func afterUpdate() throws {
    view.updateSurfaceBounds()
  }

  func setPlayer(player: (any HybridMediaPlayerSpec)?) throws {
    let mediaPlayer = player as? HybridMediaPlayer
    view.setPlayer(mediaPlayer?.avPlayer)
  }

  func setContentFit(fit: String) throws {
    view.setContentFit(fit)
  }

  func setNativeControls(enabled: Bool) throws {
    view.setNativeControls(enabled)
  }

  func setOnFirstFrameRender(callback: (any Callback<Void, Void>)?) throws {
    view.setOnFirstFrameRender(callback)
  }
}
