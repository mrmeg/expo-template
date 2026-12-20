package com.margelo.nitro.app.host

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import java.lang.ref.WeakReference

/**
 * Hosts an embedded `android.webkit.WebView` with a `@JavascriptInterface`
 * `window.ReactNativeWebView.postMessage(data)` bridge and `WebViewClient` lifecycle forwarding.
 */
@SuppressLint("SetJavaScriptEnabled")
internal class WebViewContainerView(context: Context) : FrameLayout(context) {
  private class JsBridge(
    private val owner: WeakReference<WebViewContainerView>,
    private val mainHandler: Handler,
  ) {
    @JavascriptInterface
    fun postMessage(data: String?) {
      val payload = data ?: ""
      mainHandler.post {
        owner.get()?.dispatchMessage(payload)
      }
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private val webView: WebView = WebView(context)
  private var destroyed = false

  var uri: String? = null
    set(value) {
      if (field == value) return
      field = value
      markNeedsLoad()
    }

  var html: String? = null
    set(value) {
      if (field == value) return
      field = value
      markNeedsLoad()
    }

  var baseUrl: String? = null
    set(value) {
      if (field == value) return
      field = value
      markNeedsLoad()
    }

  var javaScriptEnabled: Boolean = true
    set(value) {
      field = value
      if (!destroyed) webView.settings.javaScriptEnabled = value
    }

  var allowsBackForwardNavigationGestures: Boolean = false

  var userAgent: String? = null
    set(value) {
      field = value
      if (!destroyed) {
        webView.settings.userAgentString = value ?: defaultUserAgent
      }
    }

  private val defaultUserAgent: String? = webView.settings.userAgentString
  private var onLoadStart: Callback<(event: WebViewNavigationEvent) -> Unit>? = null
  private var onLoadEnd: Callback<(event: WebViewNavigationEvent) -> Unit>? = null
  private var onError: Callback<(event: WebViewErrorEvent) -> Unit>? = null
  private var onMessage: Callback<(data: String) -> Unit>? = null
  private var onNavigationStateChange: Callback<(event: WebViewNavigationEvent) -> Unit>? = null

  private var needsLoad = false
  private var loadScheduled = false
  private var lastLoadedKey: String? = null
  private var currentUrl: String = ""
  private var currentTitle: String = ""
  private var currentLoading: Boolean = false

  private val pendingLoadRunnable = Runnable { applyPendingLoad() }

  init {
    clipChildren = true
    clipToPadding = true
    webView.settings.javaScriptEnabled = true
    webView.settings.domStorageEnabled = true
    webView.settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
    webView.addJavascriptInterface(JsBridge(WeakReference(this), mainHandler), "ReactNativeWebView")
    webView.webViewClient = object : WebViewClient() {
      override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
        if (destroyed) return
        currentLoading = true
        if (!url.isNullOrEmpty()) currentUrl = url
        val event = navigationEvent(loading = true)
        onLoadStart?.callAndForget(event)
        onNavigationStateChange?.callAndForget(event)
      }

      override fun onPageFinished(view: WebView?, url: String?) {
        if (destroyed) return
        currentLoading = false
        if (!url.isNullOrEmpty()) currentUrl = url
        val title = view?.title
        if (title != null) currentTitle = title
        val event = navigationEvent(loading = false)
        onLoadEnd?.callAndForget(event)
        onNavigationStateChange?.callAndForget(event)
      }

      override fun onReceivedError(
        view: WebView?,
        request: WebResourceRequest?,
        error: WebResourceError?,
      ) {
        if (destroyed) return
        if (request?.isForMainFrame != true) return
        val failingUrl = request.url?.toString() ?: currentUrl
        val code = error?.errorCode?.toDouble() ?: -1.0
        val description = error?.description?.toString() ?: "WebView error"
        onError?.callAndForget(WebViewErrorEvent(url = failingUrl, code = code, description = description))
      }
    }
    webView.webChromeClient = object : WebChromeClient() {
      override fun onReceivedTitle(view: WebView?, title: String?) {
        if (destroyed) return
        currentTitle = title ?: ""
        onNavigationStateChange?.callAndForget(navigationEvent(loading = currentLoading))
      }
    }
    addView(webView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  val currentLoadedUrl: String?
    get() = if (destroyed) currentUrl.ifEmpty { null } else (webView.url ?: currentUrl.ifEmpty { null })

  fun setOnLoadStart(callback: Callback<(event: WebViewNavigationEvent) -> Unit>?) {
    onLoadStart = callback
  }

  fun setOnLoadEnd(callback: Callback<(event: WebViewNavigationEvent) -> Unit>?) {
    onLoadEnd = callback
  }

  fun setOnError(callback: Callback<(event: WebViewErrorEvent) -> Unit>?) {
    onError = callback
  }

  fun setOnMessage(callback: Callback<(data: String) -> Unit>?) {
    onMessage = callback
  }

  fun setOnNavigationStateChange(callback: Callback<(event: WebViewNavigationEvent) -> Unit>?) {
    onNavigationStateChange = callback
  }

  fun injectJavaScript(script: String) {
    if (destroyed) return
    webView.evaluateJavascript(script, null)
  }

  fun goBack() {
    if (!destroyed && webView.canGoBack()) webView.goBack()
  }

  fun goForward() {
    if (!destroyed && webView.canGoForward()) webView.goForward()
  }

  fun reload() {
    if (!destroyed) webView.reload()
  }

  fun applyPendingLoad() {
    if (destroyed || !needsLoad) return
    needsLoad = false
    loadScheduled = false
    mainHandler.removeCallbacks(pendingLoadRunnable)

    val key = "${uri ?: ""}\u0000${html ?: ""}\u0000${baseUrl ?: ""}"
    if (key == lastLoadedKey) return
    lastLoadedKey = key

    val htmlContent = html
    if (htmlContent != null) {
      val base = baseUrl ?: "about:blank"
      currentUrl = base
      webView.loadDataWithBaseURL(base, htmlContent, "text/html", "UTF-8", null)
      return
    }
    val targetUri = uri
    if (!targetUri.isNullOrEmpty()) {
      currentUrl = targetUri
      webView.loadUrl(targetUri)
    }
  }

  fun destroy() {
    if (destroyed) return
    destroyed = true
    mainHandler.removeCallbacks(pendingLoadRunnable)
    onLoadStart = null
    onLoadEnd = null
    onError = null
    onMessage = null
    onNavigationStateChange = null
    webView.stopLoading()
    webView.removeJavascriptInterface("ReactNativeWebView")
    webView.webViewClient = WebViewClient()
    webView.webChromeClient = null
    (webView.parent as? ViewGroup)?.removeView(webView)
    webView.destroy()
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val w = MeasureSpec.getSize(widthMeasureSpec).coerceAtLeast(0)
    val h = MeasureSpec.getSize(heightMeasureSpec).coerceAtLeast(0)
    setMeasuredDimension(w, h)
    if (!destroyed && w > 0 && h > 0) {
      webView.measure(
        MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
      )
    }
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    val w = (right - left).coerceAtLeast(0)
    val h = (bottom - top).coerceAtLeast(0)
    if (!destroyed && w > 0 && h > 0) {
      webView.measure(
        MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
      )
      webView.layout(0, 0, w, h)
    }
  }

  private fun markNeedsLoad() {
    needsLoad = true
    if (loadScheduled) return
    loadScheduled = true
    mainHandler.post(pendingLoadRunnable)
  }

  private fun dispatchMessage(payload: String) {
    if (destroyed) return
    onMessage?.callAndForget(payload)
  }

  private fun navigationEvent(loading: Boolean): WebViewNavigationEvent =
    WebViewNavigationEvent(
      url = (if (destroyed) null else webView.url) ?: currentUrl,
      title = (if (destroyed) null else webView.title) ?: currentTitle,
      loading = loading,
      canGoBack = !destroyed && webView.canGoBack(),
      canGoForward = !destroyed && webView.canGoForward(),
    )
}
