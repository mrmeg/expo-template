/**
 * `Alert.alert`. NitroUI has no system alert, so the app draws one: it
 * registers a presenter (`src/AlertHost.tsx`) that shows the request in the
 * kit's dialog style.
 */
export interface AlertButton {
  text?: string
  onPress?: (value?: string) => void
  style?: 'default' | 'cancel' | 'destructive'
  isPreferred?: boolean
}

export interface AlertRequest {
  title: string
  message?: string
  buttons: AlertButton[]
  cancelable: boolean
  onDismiss?: () => void
}

type Presenter = (request: AlertRequest) => void

let presenter: Presenter | undefined
const waiting: AlertRequest[] = []

/** Registers the function that shows alerts, and shows any that arrived before it. */
export function setAlertPresenter(next: Presenter | undefined): void {
  presenter = next
  if (next === undefined) return
  for (const request of waiting.splice(0)) next(request)
}

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: { cancelable?: boolean; onDismiss?: () => void }): void {
    const request: AlertRequest = {
      title: title,
      message: message,
      buttons: buttons === undefined || buttons.length === 0 ? [{ text: 'OK' }] : buttons,
      cancelable: options?.cancelable === true,
      onDismiss: options?.onDismiss,
    }
    if (presenter === undefined) waiting.push(request)
    else presenter(request)
  },
  prompt(title: string, message?: string): void {
    Alert.alert(title, message)
  },
}
