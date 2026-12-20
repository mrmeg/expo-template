internal import AVFoundation
internal import AVKit
internal import CoreGraphics
internal import Foundation
internal import NitroModules
internal import QuartzCore
internal import UIKit

/// Hosts either an `AVPlayerLayer` (when `nativeControls` is false) or an `AVPlayerViewController`
/// (when `nativeControls` is true), mapping `contentFit` to `AVLayerVideoGravity` and reporting
/// the first rendered frame.
///
/// The video surface lives inside a dedicated clipping container at subview index 0 so that
/// portrait videos capped by Yoga `maxHeight`, aspect-fill (`cover`) zoom, and `AVPlayerViewController`
/// subviews are always strictly clipped to the Yoga frame even when `clipsToBounds` is toggled or
/// overlaid JS children are appended.
final class VideoContainerView: UIView {
  private let surfaceContainer = UIView()
  private let playerLayer = AVPlayerLayer()
  private var playerViewController: AVPlayerViewController?
  private var readyObserver: NSKeyValueObservation?
  private var currentPlayer: AVPlayer?
  private var contentFit: String = "contain"
  private var nativeControls: Bool = false
  private var onFirstFrame: (any Callback<Void, Void>)?
  private var didReportFirstFrame: Bool = false

  override init(frame: CGRect) {
    super.init(frame: frame)
    clipsToBounds = true
    layer.masksToBounds = true
    backgroundColor = .black

    surfaceContainer.frame = bounds
    surfaceContainer.clipsToBounds = true
    surfaceContainer.layer.masksToBounds = true
    surfaceContainer.backgroundColor = .clear
    surfaceContainer.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(surfaceContainer)

    playerLayer.videoGravity = .resizeAspect
    playerLayer.masksToBounds = true
    playerLayer.frame = surfaceContainer.bounds
    surfaceContainer.layer.addSublayer(playerLayer)
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) is not supported")
  }

  deinit {
    readyObserver?.invalidate()
    detachPlayerViewController()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    updateSurfaceBounds()
  }

  /// Synchronizes the clipping container, `AVPlayerLayer`, and `AVPlayerViewController` to `bounds`.
  func updateSurfaceBounds() {
    let targetBounds = bounds
    if surfaceContainer.superview === self && subviews.first !== surfaceContainer {
      sendSubviewToBack(surfaceContainer)
    }
    surfaceContainer.frame = targetBounds
    surfaceContainer.clipsToBounds = true
    surfaceContainer.layer.masksToBounds = true

    CATransaction.begin()
    CATransaction.setDisableActions(true)
    playerLayer.frame = surfaceContainer.bounds
    playerLayer.masksToBounds = true
    CATransaction.commit()

    if let vc = playerViewController {
      vc.view.translatesAutoresizingMaskIntoConstraints = true
      vc.view.clipsToBounds = true
      vc.view.layer.masksToBounds = true
      vc.view.frame = surfaceContainer.bounds
      vc.view.setNeedsLayout()
      vc.view.layoutIfNeeded()
    }
  }

  var surfaceBoundsSize: CGSize {
    return surfaceContainer.bounds.size
  }

  var isSurfaceClipped: Bool {
    return surfaceContainer.clipsToBounds && playerLayer.masksToBounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if nativeControls, window != nil {
      attachPlayerViewControllerToParent()
    }
  }

  func setPlayer(_ player: AVPlayer?) {
    if currentPlayer === player { return }
    currentPlayer = player
    didReportFirstFrame = false
    applySurface()
  }

  func setContentFit(_ fit: String) {
    contentFit = fit
    let gravity = videoGravity(for: fit)
    playerLayer.videoGravity = gravity
    playerViewController?.videoGravity = gravity
    updateSurfaceBounds()
  }

  func setNativeControls(_ enabled: Bool) {
    if nativeControls == enabled { return }
    nativeControls = enabled
    applySurface()
  }

  func setOnFirstFrameRender(_ callback: (any Callback<Void, Void>)?) {
    onFirstFrame = callback
  }

  private func applySurface() {
    readyObserver?.invalidate()
    readyObserver = nil

    let gravity = videoGravity(for: contentFit)
    if nativeControls {
      playerLayer.player = nil
      playerLayer.isHidden = true
      let controller = playerViewController ?? makePlayerViewController()
      controller.player = currentPlayer
      controller.videoGravity = gravity
      controller.showsPlaybackControls = true
      updateSurfaceBounds()
      readyObserver = controller.observe(\.isReadyForDisplay, options: [.initial, .new]) { [weak self] vc, _ in
        if vc.isReadyForDisplay {
          DispatchQueue.main.async { self?.reportFirstFrameIfNeeded() }
        }
      }
    } else {
      detachPlayerViewController()
      playerLayer.isHidden = false
      playerLayer.videoGravity = gravity
      playerLayer.player = currentPlayer
      updateSurfaceBounds()
      readyObserver = playerLayer.observe(\.isReadyForDisplay, options: [.initial, .new]) { [weak self] layer, _ in
        if layer.isReadyForDisplay {
          DispatchQueue.main.async { self?.reportFirstFrameIfNeeded() }
        }
      }
    }
  }

  private func makePlayerViewController() -> AVPlayerViewController {
    let vc = AVPlayerViewController()
    vc.showsPlaybackControls = true
    vc.view.backgroundColor = .clear
    vc.view.clipsToBounds = true
    vc.view.layer.masksToBounds = true
    vc.view.translatesAutoresizingMaskIntoConstraints = true
    vc.view.frame = surfaceContainer.bounds
    vc.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    surfaceContainer.addSubview(vc.view)
    playerViewController = vc
    attachPlayerViewControllerToParent()
    return vc
  }

  private func attachPlayerViewControllerToParent() {
    guard let vc = playerViewController, vc.parent == nil, let parent = nearestViewController() else { return }
    parent.addChild(vc)
    vc.didMove(toParent: parent)
  }

  private func detachPlayerViewController() {
    guard let vc = playerViewController else { return }
    vc.player = nil
    vc.willMove(toParent: nil)
    vc.view.removeFromSuperview()
    vc.removeFromParent()
    playerViewController = nil
  }

  private func nearestViewController() -> UIViewController? {
    var responder: UIResponder? = next
    while let current = responder {
      if let vc = current as? UIViewController { return vc }
      responder = current.next
    }
    return nil
  }

  private func reportFirstFrameIfNeeded() {
    guard didReportFirstFrame == false else { return }
    didReportFirstFrame = true
    onFirstFrame?.callAndForget()
  }

  private func videoGravity(for fit: String) -> AVLayerVideoGravity {
    switch fit {
    case "cover": return .resizeAspectFill
    case "fill": return .resize
    default: return .resizeAspect
    }
  }
}
