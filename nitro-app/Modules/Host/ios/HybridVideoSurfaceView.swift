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
