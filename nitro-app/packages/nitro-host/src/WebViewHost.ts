import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import type { WebViewErrorEvent } from './types/WebViewErrorEvent'
import type { WebViewNavigationEvent } from './types/WebViewNavigationEvent'
import { WebViewHost as WebViewHostHybrid } from './WebViewHost.nitro'

export interface WebViewHostProps extends SharedViewProps {
  uri?: string
  html?: string
  baseUrl?: string
  javaScriptEnabled?: boolean
  allowsBackForwardNavigationGestures?: boolean
  userAgent?: string
  onLoadStart?: (event: WebViewNavigationEvent) => void
  onLoadEnd?: (event: WebViewNavigationEvent) => void
  onError?: (event: WebViewErrorEvent) => void
  onMessage?: (data: string) => void
  onNavigationStateChange?: (event: WebViewNavigationEvent) => void
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    HostWebViewHost: { view: WebViewHostHybrid; props: WebViewHostProps }
  }
}

export const WebViewHost = registerView('HostWebViewHost', () => new WebViewHostHybrid(), {
  ...viewPropsSetters,
  uri: (view, uri) => { view.uri = uri },
  html: (view, html) => { view.html = html },
  baseUrl: (view, baseUrl) => { view.baseUrl = baseUrl },
  javaScriptEnabled: (view, enabled) => { view.javaScriptEnabled = enabled ?? true },
  allowsBackForwardNavigationGestures: (view, allowed) => { view.allowsBackForwardNavigationGestures = allowed ?? false },
  userAgent: (view, userAgent) => { view.userAgent = userAgent },
  onLoadStart: (view, callback) => { view.setOnLoadStart(callback) },
  onLoadEnd: (view, callback) => { view.setOnLoadEnd(callback) },
  onError: (view, callback) => { view.setOnError(callback) },
  onMessage: (view, callback) => { view.setOnMessage(callback) },
  onNavigationStateChange: (view, callback) => { view.setOnNavigationStateChange(callback) },
})
