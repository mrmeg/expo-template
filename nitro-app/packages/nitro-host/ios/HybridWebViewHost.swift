internal import NitroModules
internal import NitroUIRenderer
internal import UIKit

/// Native `WKWebView` registered with NitroUI's renderer.
final class HybridWebViewHost: HybridWebViewHostSpec {
  typealias AllowedChildrenType = Never

  let view = WebViewContainerView()
  let layoutNode = LayoutNode()
  var parentReference: (any HybridViewSpec)?
  var gestureRecognizers: [any HybridGestureRecognizerSpec] = []

  var uri: String? {
    get { view.uri }
    set { view.uri = newValue }
  }

  var html: String? {
    get { view.html }
    set { view.html = newValue }
  }

  var baseUrl: String? {
    get { view.baseUrl }
    set { view.baseUrl = newValue }
  }

  var javaScriptEnabled: Bool {
    get { view.javaScriptEnabled }
    set { view.javaScriptEnabled = newValue }
  }

  var allowsBackForwardNavigationGestures: Bool {
    get { view.allowsBackForwardNavigationGestures }
    set { view.allowsBackForwardNavigationGestures = newValue }
  }

  var userAgent: String? {
    get { view.userAgent }
    set { view.userAgent = newValue }
  }

  func setOnLoadStart(callback: (any Callback<WebViewNavigationEvent, Void>)?) throws {
    view.setOnLoadStart(callback)
  }

  func setOnLoadEnd(callback: (any Callback<WebViewNavigationEvent, Void>)?) throws {
    view.setOnLoadEnd(callback)
  }

  func setOnError(callback: (any Callback<WebViewErrorEvent, Void>)?) throws {
    view.setOnError(callback)
  }

  func setOnMessage(callback: (any Callback<String, Void>)?) throws {
    view.setOnMessage(callback)
  }

  func setOnNavigationStateChange(callback: (any Callback<WebViewNavigationEvent, Void>)?) throws {
    view.setOnNavigationStateChange(callback)
  }

  func injectJavaScript(script: String) throws {
    view.injectJavaScript(script)
  }

  func goBack() throws {
    view.goBack()
  }

  func goForward() throws {
    view.goForward()
  }

  func reload() throws {
    view.reload()
  }

  func afterUpdate() throws {
    view.applyPendingLoad()
  }
}
