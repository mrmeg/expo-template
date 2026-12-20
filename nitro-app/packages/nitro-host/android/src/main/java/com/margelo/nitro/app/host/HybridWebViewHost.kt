package com.margelo.nitro.app.host

import android.os.Handler
import android.os.Looper
import com.margelo.nitro.core.Callback
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

/** Native `android.webkit.WebView` registered with NitroUI's renderer. */
class HybridWebViewHost
private constructor(
  private val container: WebViewContainerView,
  override val nativeState: ViewState,
) : HybridWebViewHostSpec(), NativeView, ViewOperations by nativeState {
  init {
    nativeState.bind(this)
  }

  override var uri: String?
    get() = container.uri
    set(value) { container.uri = value }

  override var html: String?
    get() = container.html
    set(value) { container.html = value }

  override var baseUrl: String?
    get() = container.baseUrl
    set(value) { container.baseUrl = value }

  override var javaScriptEnabled: Boolean
    get() = container.javaScriptEnabled
    set(value) { container.javaScriptEnabled = value }

  override var allowsBackForwardNavigationGestures: Boolean
    get() = container.allowsBackForwardNavigationGestures
    set(value) { container.allowsBackForwardNavigationGestures = value }

  override var userAgent: String?
    get() = container.userAgent
    set(value) { container.userAgent = value }

  override fun setOnLoadStart(callback: Callback<(event: WebViewNavigationEvent) -> Unit>?) {
    container.setOnLoadStart(callback)
  }

  override fun setOnLoadEnd(callback: Callback<(event: WebViewNavigationEvent) -> Unit>?) {
    container.setOnLoadEnd(callback)
  }

  override fun setOnError(callback: Callback<(event: WebViewErrorEvent) -> Unit>?) {
    container.setOnError(callback)
  }

  override fun setOnMessage(callback: Callback<(data: String) -> Unit>?) {
    container.setOnMessage(callback)
  }

  override fun setOnNavigationStateChange(callback: Callback<(event: WebViewNavigationEvent) -> Unit>?) {
    container.setOnNavigationStateChange(callback)
  }

  override fun injectJavaScript(script: String) {
    container.injectJavaScript(script)
  }

  override fun goBack() {
    container.goBack()
  }

  override fun goForward() {
    container.goForward()
  }

  override fun reload() {
    container.reload()
  }

  override fun afterUpdate() {
    nativeState.afterUpdate()
    container.applyPendingLoad()
  }

  override fun dispose() {
    if (Looper.myLooper() == Looper.getMainLooper()) {
      container.destroy()
    } else {
      Handler(Looper.getMainLooper()).post { container.destroy() }
    }
    super.dispose()
  }

  companion object : HybridWebViewHostSpec.Companion {
    override fun constructor(): HybridWebViewHost {
      val context = runCatching { AndroidHost.activity }.getOrNull() ?: AndroidHost.context
      val container = WebViewContainerView(context)
      return HybridWebViewHost(container, ViewState(container))
    }
  }
}
