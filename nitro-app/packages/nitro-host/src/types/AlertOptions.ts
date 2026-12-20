import type { AlertButton } from './AlertButton'

export interface AlertOptions {
  title?: string
  message?: string
  /** At least one button. The promise resolves with the index of the one pressed. */
  buttons: AlertButton[]
}
