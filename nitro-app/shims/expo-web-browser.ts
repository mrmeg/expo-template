/**
 * `expo-web-browser`. NitroUI opens a URL in the system browser and cannot
 * show an in-app browser sheet or hear the redirect back, so an auth session
 * opens the page and reports `dismiss`; the screen that started it re-reads
 * its state when the person returns.
 */
import { Linking } from 'nitro-links'

export type WebBrowserResult = { type: 'cancel' | 'dismiss' | 'opened' | 'locked' }
export type WebBrowserAuthSessionResult = WebBrowserResult | { type: 'success'; url: string }

export async function openBrowserAsync(url: string): Promise<WebBrowserResult> {
  await Linking.openURL(url)
  return { type: 'opened' }
}

export async function openAuthSessionAsync(url: string, _redirectUrl?: string): Promise<WebBrowserAuthSessionResult> {
  await Linking.openURL(url)
  return { type: 'dismiss' }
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
