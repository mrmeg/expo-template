/**
 * `react-native-webview` backed by `Modules/Host`'s `WebViewHost`
 * (`WKWebView` on iOS, `android.webkit.WebView` on Android).
 */
import { useImperativeHandle, useRef, type Ref } from 'react'
import {
  WebViewHost,
  type WebViewErrorEvent,
  type WebViewHostHybrid,
  type WebViewNavigationEvent,
} from '@mrmeg/nitro-host'
import { makeHandle, type NativeHandle } from '~/rn/handle'
import type { LayoutChangeEvent } from '~/rn/layoutEvents'
import { accessibilityOf, useAccessibility } from '~/rn/native'
import { flattenStyle, hostStyle } from '~/rn/style'
import { useOnLayout } from '~/rn/View'

export type { WebViewErrorEvent, WebViewNavigationEvent }

export type WebViewSource =
  | { uri: string; headers?: Record<string, string>; [key: string]: unknown }
  | { html: string; baseUrl?: string; [key: string]: unknown }

export interface WebViewMessageEvent {
  nativeEvent: {
    data: string
  }
}

export interface WebViewNativeNavigationEvent {
  nativeEvent: WebViewNavigationEvent
}

export interface WebViewNativeErrorEvent {
  nativeEvent: WebViewErrorEvent
}

export interface WebViewHandle extends NativeHandle {
  injectJavaScript(script: string): void
  goBack(): void
  goForward(): void
  reload(): void
}

export interface WebViewProps {
  source?: WebViewSource
  style?: unknown
  javaScriptEnabled?: boolean
  allowsBackForwardNavigationGestures?: boolean
  userAgent?: string
  onLoadStart?: (event: WebViewNativeNavigationEvent) => void
  onLoadEnd?: (event: WebViewNativeNavigationEvent) => void
  onError?: (event: WebViewNativeErrorEvent) => void
  onMessage?: (event: WebViewMessageEvent) => void
  onNavigationStateChange?: (event: WebViewNavigationEvent) => void
  onLayout?: (event: LayoutChangeEvent) => void
  ref?: Ref<WebViewHandle>
  [prop: string]: unknown
}

export interface ResolvedWebViewSource {
  uri: string | undefined
  html: string | undefined
  baseUrl: string | undefined
}

/** Splits a React Native WebView `source` into `{ uri, html, baseUrl }` for `WebViewHost`. */
export function resolveWebViewSource(source: WebViewSource | undefined): ResolvedWebViewSource {
  if (source === undefined || source === null) {
    return { uri: undefined, html: undefined, baseUrl: undefined }
  }
  if ('html' in source && typeof source.html === 'string') {
    return {
      uri: undefined,
      html: source.html,
      baseUrl: typeof source.baseUrl === 'string' ? source.baseUrl : undefined,
    }
  }
  if ('uri' in source && typeof source.uri === 'string') {
    return {
      uri: source.uri,
      html: undefined,
      baseUrl: undefined,
    }
  }
  return { uri: undefined, html: undefined, baseUrl: undefined }
}

export function WebView(props: WebViewProps) {
  const {
    source,
    style,
    javaScriptEnabled = true,
    allowsBackForwardNavigationGestures = false,
    userAgent,
    onLoadStart,
    onLoadEnd,
    onError,
    onMessage,
    onNavigationStateChange,
    onLayout,
    ref,
  } = props

  const native = useRef<WebViewHostHybrid | null>(null)
  const flat = flattenStyle(style)
  const defaultSizing = flat?.flex === undefined && flat?.height === undefined ? { flex: 1 } : undefined
  const host = hostStyle([defaultSizing, style])
  const resolved = resolveWebViewSource(source)

  useImperativeHandle(
    ref,
    () => ({
      ...makeHandle(() => native.current),
      injectJavaScript(script: string) {
        native.current?.injectJavaScript(script)
      },
      goBack() {
        native.current?.goBack()
      },
      goForward() {
        native.current?.goForward()
      },
      reload() {
        native.current?.reload()
      },
    }),
    [],
  )

  useOnLayout(native as never, onLayout)
  useAccessibility(native as never, accessibilityOf(props))

  return (
    <WebViewHost
      ref={native as Ref<never>}
      layout={{ ...host.layout, overflow: 'hidden' }}
      style={host.style as never}
      rn={host.extras}
      uri={resolved.uri}
      html={resolved.html}
      baseUrl={resolved.baseUrl}
      javaScriptEnabled={javaScriptEnabled}
      allowsBackForwardNavigationGestures={allowsBackForwardNavigationGestures}
      userAgent={userAgent}
      onLoadStart={onLoadStart === undefined ? undefined : event => onLoadStart({ nativeEvent: event })}
      onLoadEnd={onLoadEnd === undefined ? undefined : event => onLoadEnd({ nativeEvent: event })}
      onError={onError === undefined ? undefined : event => onError({ nativeEvent: event })}
      onMessage={onMessage === undefined ? undefined : data => onMessage({ nativeEvent: { data: data } })}
      onNavigationStateChange={onNavigationStateChange}
    />
  )
}

export default WebView
