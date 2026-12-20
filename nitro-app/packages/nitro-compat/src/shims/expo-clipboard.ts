/** `expo-clipboard` on the app's native module (`Modules/Host`): the system pasteboard. Text only. */
import { Clipboard } from '@mrmeg/nitro-host'

export function setStringAsync(text: string): Promise<boolean> {
  Clipboard.setString(text)
  return Promise.resolve(true)
}

export function getStringAsync(): Promise<string> {
  return Clipboard.getString()
}

export function hasStringAsync(): Promise<boolean> {
  return Clipboard.getString().then(text => text !== '')
}

export const setString = (text: string): void => {
  Clipboard.setString(text)
}
