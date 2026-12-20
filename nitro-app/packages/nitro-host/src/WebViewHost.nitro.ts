import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import type { WebViewErrorEvent } from './types/WebViewErrorEvent'
import type { WebViewNavigationEvent } from './types/WebViewNavigationEvent'

export * from '#nitro/WebViewHost'

/** Embedded native web view (WKWebView on iOS, android.webkit.WebView on Android). */
@iOS({ language: 'swift', implementation: { className: 'HybridWebViewHost' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridWebViewHost' } })
export declare class WebViewHost extends View {
  public constructor()

  uri?: string
  html?: string
  baseUrl?: string
  javaScriptEnabled: boolean
  allowsBackForwardNavigationGestures: boolean
  userAgent?: string

  setOnLoadStart(callback: ((event: WebViewNavigationEvent) => void) | undefined): void
  setOnLoadEnd(callback: ((event: WebViewNavigationEvent) => void) | undefined): void
  setOnError(callback: ((event: WebViewErrorEvent) => void) | undefined): void
  setOnMessage(callback: ((data: string) => void) | undefined): void
  setOnNavigationStateChange(callback: ((event: WebViewNavigationEvent) => void) | undefined): void

  injectJavaScript(script: string): void
  goBack(): void
  goForward(): void
  reload(): void
}
