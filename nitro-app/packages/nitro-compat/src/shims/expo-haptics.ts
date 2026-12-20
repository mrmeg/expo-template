/** `expo-haptics` on the app's native module (`Modules/Host`): UIKit's feedback generators, Android's haptic constants. */
import { Haptics, type HapticImpactStyle, type HapticNotificationType } from '@mrmeg/nitro-host'

export const ImpactFeedbackStyle = { Light: 'light', Medium: 'medium', Heavy: 'heavy', Rigid: 'rigid', Soft: 'soft' } as const
export const NotificationFeedbackType = { Success: 'success', Warning: 'warning', Error: 'error' } as const
export const AndroidHaptics = {} as Record<string, string>

const IMPACTS = new Set<string>(['light', 'medium', 'heavy', 'rigid', 'soft'])
const NOTIFICATIONS = new Set<string>(['success', 'warning', 'error'])

export async function impactAsync(style: string = 'medium'): Promise<void> {
  Haptics.impact((IMPACTS.has(style) ? style : 'medium') as HapticImpactStyle)
}

export async function notificationAsync(type: string = 'success'): Promise<void> {
  Haptics.notification((NOTIFICATIONS.has(type) ? type : 'success') as HapticNotificationType)
}

export async function selectionAsync(): Promise<void> {
  Haptics.selection()
}

/** Android's named effects have no counterpart in the module; the nearest is a selection tick. */
export async function performAndroidHapticsAsync(_type?: string): Promise<void> {
  Haptics.selection()
}
