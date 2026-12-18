/** NitroUI has no haptics module yet, so every call is accepted and does nothing. */
export const ImpactFeedbackStyle = { Light: 'light', Medium: 'medium', Heavy: 'heavy', Rigid: 'rigid', Soft: 'soft' } as const
export const NotificationFeedbackType = { Success: 'success', Warning: 'warning', Error: 'error' } as const
export const AndroidHaptics = {} as Record<string, string>

export async function impactAsync(_style?: string): Promise<void> {}
export async function notificationAsync(_type?: string): Promise<void> {}
export async function selectionAsync(): Promise<void> {}
export async function performAndroidHapticsAsync(_type?: string): Promise<void> {}
