/**
 * `expo-web-browser`. NitroUI opens a URL in the system browser and has no in-app browser sheet, so a
 * page opens there and the person leaves the app. An auth session ends when a link that starts with its
 * redirect URL opens the app again (`success`, with the link), or when the person comes back without one
 * (`dismiss`): `rn/authSession.ts`.
 *
 * The link also reaches the router, as it does in the Expo app on Android, so the route it names opens.
 */
import { AppState, Linking } from '~/rn/apis'
import { runAuthSession } from '~/rn/authSession'

export type WebBrowserResult = { type: 'cancel' | 'dismiss' | 'opened' | 'locked' }
export type WebBrowserAuthSessionResult = WebBrowserResult | { type: 'success'; url: string }

export async function openBrowserAsync(url: string): Promise<WebBrowserResult> {
  await Linking.openURL(url)
  return { type: 'opened' }
}

export function openAuthSessionAsync(url: string, redirectUrl?: string): Promise<WebBrowserAuthSessionResult> {
  return runAuthSession(
    {
      open: target => Linking.openURL(target),
      onLink: handler => Linking.addEventListener('url', event => handler(event.url)).remove,
      onAppState: handler => AppState.addEventListener('change', handler).remove,
    },
    url,
    redirectUrl,
  )
}

export function dismissBrowser(): void {}

export function maybeCompleteAuthSession(): { type: 'failed'; message: string } {
  return { type: 'failed', message: 'No auth session to complete.' }
}

export function warmUpAsync(): Promise<void> {
  return Promise.resolve()
}

export function coolDownAsync(): Promise<void> {
  return Promise.resolve()
}
