internal import CoreGraphics
internal import Foundation
internal import NitroModules
internal import UIKit
internal import WebKit

/// Hosts an embedded `WKWebView` with a `window.ReactNativeWebView.postMessage` bridge and
/// `WKNavigationDelegate` event forwarding.
final class WebViewContainerView: UIView, WKNavigationDelegate {
  private static let messageHandlerName = "nitroWebView"
  private static let bridgeScriptSource = """
    (function() {
      if (!window.ReactNativeWebView) {
        window.ReactNativeWebView = {
          postMessage: function(data) {
            window.webkit.messageHandlers.nitroWebView.postMessage(String(data));
          }
        };
      }
    })();
    """

  /// Breaks `WKUserContentController`'s strong retain of its message handler.
  private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var owner: WebViewContainerView?

    init(owner: WebViewContainerView) {
      self.owner = owner
      super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
      owner?.handleScriptMessage(message)
    }
  }

  let webView: WKWebView

  var uri: String? {
    didSet { if uri != oldValue { markNeedsLoad() } }
  }
  var html: String? {
    didSet { if html != oldValue { markNeedsLoad() } }
  }
  var baseUrl: String? {
    didSet { if baseUrl != oldValue { markNeedsLoad() } }
  }
  var javaScriptEnabled: Bool = true {
    didSet {
      webView.configuration.defaultWebpagePreferences.allowsContentJavaScript = javaScriptEnabled
    }
  }
  var allowsBackForwardNavigationGestures: Bool = false {
    didSet {
      webView.allowsBackForwardNavigationGestures = allowsBackForwardNavigationGestures
    }
  }
  var userAgent: String? {
    didSet {
      webView.customUserAgent = userAgent
    }
  }

  private var onLoadStart: (any Callback<WebViewNavigationEvent, Void>)?
  private var onLoadEnd: (any Callback<WebViewNavigationEvent, Void>)?
  private var onError: (any Callback<WebViewErrorEvent, Void>)?
  private var onMessage: (any Callback<String, Void>)?
  private var onNavigationStateChange: (any Callback<WebViewNavigationEvent, Void>)?

  private var needsLoad = false
  private var loadScheduled = false
  private var lastLoadedKey: String?
  private var requestedUrl: String = ""

  override init(frame: CGRect) {
    let contentController = WKUserContentController()
    let script = WKUserScript(
      source: Self.bridgeScriptSource,
      injectionTime: .atDocumentStart,
      forMainFrameOnly: false
    )
    contentController.addUserScript(script)

    let config = WKWebViewConfiguration()
    config.userContentController = contentController
    config.allowsInlineMediaPlayback = true
    config.defaultWebpagePreferences.allowsContentJavaScript = true

    self.webView = WKWebView(frame: frame, configuration: config)
    super.init(frame: frame)

    clipsToBounds = true
    contentController.add(WeakMessageHandler(owner: self), name: Self.messageHandlerName)
    webView.navigationDelegate = self
    webView.allowsBackForwardNavigationGestures = allowsBackForwardNavigationGestures
    webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(webView)
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) is not supported")
  }

  deinit {
    webView.navigationDelegate = nil
    webView.configuration.userContentController.removeScriptMessageHandler(forName: Self.messageHandlerName)
    webView.stopLoading()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    webView.frame = bounds
  }

  var currentUrl: String? {
    return webView.url?.absoluteString
  }

  func setOnLoadStart(_ callback: (any Callback<WebViewNavigationEvent, Void>)?) {
    onLoadStart = callback
  }

  func setOnLoadEnd(_ callback: (any Callback<WebViewNavigationEvent, Void>)?) {
    onLoadEnd = callback
  }

  func setOnError(_ callback: (any Callback<WebViewErrorEvent, Void>)?) {
    onError = callback
  }

  func setOnMessage(_ callback: (any Callback<String, Void>)?) {
    onMessage = callback
  }

  func setOnNavigationStateChange(_ callback: (any Callback<WebViewNavigationEvent, Void>)?) {
    onNavigationStateChange = callback
  }

  func injectJavaScript(_ script: String) {
    webView.evaluateJavaScript(script, completionHandler: nil)
  }

  func goBack() {
    if webView.canGoBack { webView.goBack() }
  }

  func goForward() {
    if webView.canGoForward { webView.goForward() }
  }

  func reload() {
    webView.reload()
  }

  func applyPendingLoad() {
    guard needsLoad else { return }
    needsLoad = false
    loadScheduled = false

    let key = "\(uri ?? "")\0\(html ?? "")\0\(baseUrl ?? "")"
    if key == lastLoadedKey { return }
    lastLoadedKey = key

    if let html {
      requestedUrl = baseUrl ?? "about:blank"
      let base = baseUrl.flatMap { URL(string: $0) }
      webView.loadHTMLString(html, baseURL: base)
      return
    }
    if let uri, !uri.isEmpty {
      requestedUrl = uri
      guard let url = URL(string: uri) else {
        onError?.callAndForget(WebViewErrorEvent(url: uri, code: -1000, description: "Invalid URL: \(uri)"))
        return
      }
      if url.isFileURL {
        webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
      } else {
        webView.load(URLRequest(url: url))
      }
    }
  }

  private func markNeedsLoad() {
    needsLoad = true
    guard !loadScheduled else { return }
    loadScheduled = true
    DispatchQueue.main.async { [weak self] in
      self?.applyPendingLoad()
    }
  }

  private func handleScriptMessage(_ message: WKScriptMessage) {
    let payload: String
    if let text = message.body as? String {
      payload = text
    } else if let number = message.body as? NSNumber {
      payload = number.stringValue
    } else {
      payload = String(describing: message.body)
    }
    onMessage?.callAndForget(payload)
  }

  private func navigationEvent(loading: Bool) -> WebViewNavigationEvent {
    return WebViewNavigationEvent(
      url: webView.url?.absoluteString ?? requestedUrl,
      title: webView.title ?? "",
      loading: loading,
      canGoBack: webView.canGoBack,
      canGoForward: webView.canGoForward
    )
  }

  // MARK: - WKNavigationDelegate

  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationAction: WKNavigationAction,
    preferences: WKWebpagePreferences,
    decisionHandler: @escaping (WKNavigationActionPolicy, WKWebpagePreferences) -> Void
  ) {
    preferences.allowsContentJavaScript = javaScriptEnabled
    decisionHandler(.allow, preferences)
  }

  func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
    let event = navigationEvent(loading: true)
    onLoadStart?.callAndForget(event)
    onNavigationStateChange?.callAndForget(event)
  }

  func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
    onNavigationStateChange?.callAndForget(navigationEvent(loading: true))
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    let event = navigationEvent(loading: false)
    onLoadEnd?.callAndForget(event)
    onNavigationStateChange?.callAndForget(event)
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
    handleNavigationError(error)
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
    handleNavigationError(error)
  }

  private func handleNavigationError(_ error: any Error) {
    let nsError = error as NSError
    if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled {
      return
    }
    let url = (nsError.userInfo[NSURLErrorFailingURLStringErrorKey] as? String)
      ?? webView.url?.absoluteString
      ?? requestedUrl
    onError?.callAndForget(WebViewErrorEvent(url: url, code: Double(nsError.code), description: error.localizedDescription))
    let event = navigationEvent(loading: false)
    onLoadEnd?.callAndForget(event)
    onNavigationStateChange?.callAndForget(event)
  }
}
