/**
 * `expo-clipboard`. NitroUI 0.6.1 has no pasteboard API, so a copy stays inside
 * the app: `getStringAsync` returns what this app last copied, and nothing
 * reaches other apps. `setStringAsync` says so by resolving to false.
 */
import { noteUnsupported } from '~/rn/unsupported'

let held = ''

export function setStringAsync(text: string): Promise<boolean> {
  held = text
  noteUnsupported('Clipboard', 'copied text stays inside the app')
  return Promise.resolve(false)
}

export function getStringAsync(): Promise<string> {
  return Promise.resolve(held)
}

export function hasStringAsync(): Promise<boolean> {
  return Promise.resolve(held !== '')
}

export const setString = (text: string): void => {
  void setStringAsync(text)
}
