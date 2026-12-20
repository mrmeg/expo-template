internal import Foundation
internal import NitroModules
internal import UIKit

/// Attaches and updates a native `UIRefreshControl` on a NitroUI `UIScrollView`.
enum RefreshConfigurator {
  private final class Binding {
    let control: UIRefreshControl
    var onRefresh: any Callback<(), Void>
    let previousAlwaysBounceVertical: Bool
    var isRefreshingRequested: Bool = false

    init(
      control: UIRefreshControl,
      onRefresh: any Callback<(), Void>,
      previousAlwaysBounceVertical: Bool
    ) {
      self.control = control
      self.onRefresh = onRefresh
      self.previousAlwaysBounceVertical = previousAlwaysBounceVertical
    }
  }

  private static let bindings = NSMapTable<UIScrollView, Binding>.weakToStrongObjects()

  static func set(
    on scrollView: UIScrollView,
    refreshing: Bool,
    tintColor: UIColor?,
    onRefresh: any Callback<(), Void>
  ) {
    let binding: Binding
    if let existing = bindings.object(forKey: scrollView) {
      binding = existing
      binding.onRefresh = onRefresh
    } else {
      let control = UIRefreshControl()
      let created = Binding(
        control: control,
        onRefresh: onRefresh,
        previousAlwaysBounceVertical: scrollView.alwaysBounceVertical
      )
      let action = UIAction { [weak created] _ in
        created?.isRefreshingRequested = true
        created?.onRefresh.callAndForget()
      }
      control.addAction(action, for: .valueChanged)
      scrollView.alwaysBounceVertical = true
      scrollView.refreshControl = control
      bindings.setObject(created, forKey: scrollView)
      binding = created
    }

    binding.control.tintColor = tintColor
    binding.isRefreshingRequested = refreshing
    if refreshing && binding.control.isRefreshing == false {
      binding.control.beginRefreshing()
    } else if refreshing == false && binding.control.isRefreshing {
      binding.control.endRefreshing()
    }
  }

  static func clear(on scrollView: UIScrollView) {
    if let existing = bindings.object(forKey: scrollView) {
      bindings.removeObject(forKey: scrollView)
      existing.isRefreshingRequested = false
      existing.control.endRefreshing()
      if scrollView.refreshControl === existing.control {
        scrollView.refreshControl = nil
      }
      scrollView.alwaysBounceVertical = existing.previousAlwaysBounceVertical
      return
    }
    if let control = scrollView.refreshControl {
      control.endRefreshing()
      scrollView.refreshControl = nil
    }
  }

  static func hasRefreshControl(_ scrollView: UIScrollView) -> Bool {
    return scrollView.refreshControl != nil
  }

  static func isRefreshing(_ scrollView: UIScrollView) -> Bool {
    if let binding = bindings.object(forKey: scrollView) {
      return binding.isRefreshingRequested
    }
    return scrollView.refreshControl?.isRefreshing ?? false
  }

  static func tintColor(_ scrollView: UIScrollView) -> UIColor? {
    return scrollView.refreshControl?.tintColor
  }
}
