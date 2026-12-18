internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// Native features NitroUI 0.6.1 leaves out. NitroUI calls hybrid objects on the main thread.
final class HybridHost: HybridHostSpec {
  func setAccessibility(view: any HybridViewSpec, options: AccessibilityOptions) throws {
    AccessibilityConfigurator.apply(options, to: view.view)
  }

  func configureTextInput(input: any HybridTextInputSpec, options: TextInputOptions) throws {
    try TextInputConfigurator.apply(options, to: input.view)
  }

  func setTextInputFont(input: any HybridTextInputSpec, font: any HybridLabelSpec) throws {
    guard let label = font.view as? UILabel, let resolved = label.font else {
      throw RuntimeError("The font label has no resolved font. Set its font and fontSize, then call afterUpdate().")
    }
    try TextInputConfigurator.setFont(resolved, on: input.view)
    input.invalidateLayout()
  }

  func setOnSubmitEditing(input: any HybridTextInputSpec, callback: (any Callback<String, Void>)?) throws {
    try SubmitEditingHandlers.set(callback, on: input.view)
  }

  func scrollTo(scroll: any HybridScrollViewSpec, x: Double, y: Double, animated: Bool) throws {
    let scrollView = try ScrollConfigurator.scrollView(of: scroll.view)
    scrollView.setContentOffset(CGPoint(x: x, y: y), animated: animated)
  }

  func getContentOffset(scroll: any HybridScrollViewSpec) throws -> ContentOffset {
    let scrollView = try ScrollConfigurator.scrollView(of: scroll.view)
    return ContentOffset(x: scrollView.contentOffset.x, y: scrollView.contentOffset.y)
  }

  func configureScroll(scroll: any HybridScrollViewSpec, scrollEnabled: Bool?, bounces: Bool?, alwaysBounceVertical: Bool?,
                       alwaysBounceHorizontal: Bool?, keyboardDismissMode: KeyboardDismissMode?, pagingEnabled: Bool?) throws {
    let scrollView = try ScrollConfigurator.scrollView(of: scroll.view)
    let options = ScrollSettings(scrollEnabled: scrollEnabled, bounces: bounces, alwaysBounceVertical: alwaysBounceVertical,
                                 alwaysBounceHorizontal: alwaysBounceHorizontal, keyboardDismissMode: keyboardDismissMode,
                                 pagingEnabled: pagingEnabled)
    ScrollConfigurator.apply(options, to: scrollView)
  }

  func setScrollEdgeEffectsHidden(scroll: any HybridScrollViewSpec, top: Bool, bottom: Bool) throws {
    let scrollView = try ScrollConfigurator.scrollView(of: scroll.view)
    if #available(iOS 26.0, *) {
      scrollView.topEdgeEffect.isHidden = top
      scrollView.bottomEdgeEffect.isHidden = bottom
    }
  }

  func impact(style: HapticImpactStyle) throws {
    Haptics.impact(style)
  }

  func notification(type: HapticNotificationType) throws {
    Haptics.notification(type)
  }

  func selection() throws {
    Haptics.selection()
  }

  func getClipboardString() throws -> any Promise<String> {
    return Promise_swift__String.resolved(with: UIPasteboard.general.string ?? "")
  }

  func setClipboardString(text: String) throws {
    UIPasteboard.general.string = text
  }

  func getSecureItem(key: String) throws -> any Promise<String?> {
    let promise = Promise_swift__Optional_swift__String_.pending()
    SecureStore.queue.async {
      do {
        promise.resolve(result: try SecureStore.get(key: key))
      } catch {
        promise.reject(error: error)
      }
    }
    return promise
  }

  func setSecureItem(key: String, value: String) throws -> any Promise<Void> {
    let promise = Promise_void.pending()
    SecureStore.queue.async {
      do {
        try SecureStore.set(key: key, value: value)
        promise.resolve()
      } catch {
        promise.reject(error: error)
      }
    }
    return promise
  }

  func removeSecureItem(key: String) throws -> any Promise<Void> {
    let promise = Promise_void.pending()
    SecureStore.queue.async {
      do {
        try SecureStore.remove(key: key)
        promise.resolve()
      } catch {
        promise.reject(error: error)
      }
    }
    return promise
  }

  func setTintColor(color: Double?) throws {
    try ChromeTint.set(color.map { try HostColor.uiColor($0) })
  }

  // The tab bar is system glass on iOS: it takes its colors from what is behind it.
  func setTabBarColors(background: Double?, indicator: Double?, unselected: Double?) throws {}

  func showAlert(options: AlertOptions) throws -> any Promise<Double> {
    let promise = Promise_double.pending()
    try AlertPresenter.present(options) { index in
      promise.resolve(result: Double(index))
    }
    return promise
  }

  func getAppState() throws -> String {
    return AppEvents.state
  }

  func setOnAppStateChange(callback: (any Callback<String, Void>)?) throws {
    AppEvents.setOnStateChange(callback)
  }

  func getInitialURL() throws -> String? {
    return AppEvents.initialURL
  }

  func setOnOpenURL(callback: (any Callback<String, Void>)?) throws {
    AppEvents.setOnOpenURL(callback)
  }

  func describeView(view: any HybridViewSpec) throws -> String {
    return ViewDescription.json(for: view.view)
  }
}
