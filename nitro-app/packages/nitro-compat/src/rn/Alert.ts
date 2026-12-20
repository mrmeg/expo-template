/**
 * `Alert.alert` as the system alert. NitroUI 0.6.1 has none, so the app's
 * native module presents it (`UIAlertController`, Android's `AlertDialog`) and
 * answers with the button that was pressed.
 *
 * Android has three button slots and shows more than three as a list; Back or
 * a tap outside picks the cancel button when the alert has one.
 */
import { showAlert } from '@mrmeg/nitro-host'

export interface AlertButton {
  text?: string
  onPress?: (value?: string) => void
  style?: 'default' | 'cancel' | 'destructive'
  isPreferred?: boolean
}

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: { cancelable?: boolean; onDismiss?: () => void }): void {
    const shown = buttons === undefined || buttons.length === 0 ? [{ text: 'OK' } satisfies AlertButton] : buttons
    showAlert({
      title: title,
      message: message,
      buttons: shown.map(button => ({ text: button.text ?? 'OK', style: button.style })),
    }).then(
      index => {
        const pressed = shown[index]
        if (pressed === undefined) options?.onDismiss?.()
        else pressed.onPress?.()
      },
      error => console.warn('[rn] Alert.alert could not be shown:', error),
    )
  },
  /** The system prompt with a text field is not in the module; this shows the question without one. */
  prompt(title: string, message?: string, buttons?: AlertButton[]): void {
    Alert.alert(title, message, buttons)
  },
}
