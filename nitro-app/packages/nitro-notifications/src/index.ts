import { getNativeNotifications } from './native'
import {
  generateUuidV4,
  normalizeHexColor,
  parseDevicePushTokenJson,
  parseNotificationChannelsJson,
  parseNotificationJson,
  parseNotificationResponseJson,
} from './payload'
import {
  NotificationChannelImportance,
  type DevicePushToken,
  type ForegroundBehavior,
  type Notification,
  type NotificationChannelConfig,
  type NotificationChannelInfo,
  type NotificationPermissionState,
  type NotificationResponse,
  type NotificationsNativeDriver,
  type NotificationSubscription,
  type PermissionRequestOptions,
  type ScheduleLocalNotificationOptions,
} from './types'

export { Notifications } from './specs/Notifications.nitro'
export { setNativeNotificationsDriver } from './native'
export { NotificationChannelImportance } from './types'
export type {
  DevicePushToken,
  ForegroundBehavior,
  Notification,
  NotificationChannelConfig,
  NotificationChannelInfo,
  NotificationContent,
  NotificationPermissionState,
  NotificationPermissionStatus,
  NotificationRequest,
  NotificationResponse,
  NotificationsNativeDriver,
  NotificationSubscription,
  PermissionRequestOptions,
  PushTokenPlatform,
  ScheduleLocalNotificationOptions,
} from './types'

const receivedListeners = new Set<(notification: Notification) => void>()
const responseListeners = new Set<(response: NotificationResponse) => void>()
const tokenListeners = new Set<(token: DevicePushToken) => void>()

let receivedAttachedDriver: NotificationsNativeDriver | null = null
let responseAttachedDriver: NotificationsNativeDriver | null = null
let tokenAttachedDriver: NotificationsNativeDriver | null = null

/** Checks the current OS notification permission status without prompting the user. */
export function getPermissionsAsync(): Promise<NotificationPermissionState> {
  return getNativeNotifications().getPermissions()
}

/** Requests notification permissions from the OS. */
export function requestPermissionsAsync(
  options: PermissionRequestOptions = {},
): Promise<NotificationPermissionState> {
  return getNativeNotifications().requestPermissions(
    options.alert ?? true,
    options.badge ?? true,
    options.sound ?? true,
    options.provisional ?? false,
  )
}

/** Registers for remote notifications and resolves with the native APNs (iOS) or FCM (Android) token. */
export function getDevicePushTokenAsync(): Promise<DevicePushToken> {
  return getNativeNotifications().getDevicePushToken()
}

/** Configures how notifications delivered while the app is foregrounded are presented. */
export function setForegroundBehavior(behavior: ForegroundBehavior): void {
  getNativeNotifications().setForegroundBehavior(
    behavior.shouldShowBanner ?? true,
    behavior.shouldShowList ?? true,
    behavior.shouldPlaySound ?? true,
    behavior.shouldSetBadge ?? false,
  )
}

/** Subscribes to notifications received while the app is running. */
export function addNotificationReceivedListener(
  listener: (notification: Notification) => void,
): NotificationSubscription {
  const native = getNativeNotifications()
  if (receivedAttachedDriver !== native) {
    receivedAttachedDriver = native
    native.setOnNotificationReceived((json) => {
      const parsed = parseNotificationJson(json)
      if (parsed === null) return
      for (const each of [...receivedListeners]) {
        each(parsed)
      }
    })
  }
  receivedListeners.add(listener)
  return {
    remove() {
      if (receivedListeners.delete(listener) && receivedListeners.size === 0 && receivedAttachedDriver !== null) {
        const driver = receivedAttachedDriver
        receivedAttachedDriver = null
        driver.setOnNotificationReceived(undefined)
      }
    },
  }
}

/** Subscribes to user interactions (taps or action buttons) on notifications. */
export function addNotificationResponseReceivedListener(
  listener: (response: NotificationResponse) => void,
): NotificationSubscription {
  const native = getNativeNotifications()
  if (responseAttachedDriver !== native) {
    responseAttachedDriver = native
    native.setOnNotificationResponse((json) => {
      const parsed = parseNotificationResponseJson(json)
      if (parsed === null) return
      for (const each of [...responseListeners]) {
        each(parsed)
      }
    })
  }
  responseListeners.add(listener)
  return {
    remove() {
      if (responseListeners.delete(listener) && responseListeners.size === 0 && responseAttachedDriver !== null) {
        const driver = responseAttachedDriver
        responseAttachedDriver = null
        driver.setOnNotificationResponse(undefined)
      }
    },
  }
}

/** Subscribes to native APNs or FCM device push token updates. */
export function addDevicePushTokenListener(
  listener: (token: DevicePushToken) => void,
): NotificationSubscription {
  const native = getNativeNotifications()
  if (tokenAttachedDriver !== native && typeof native.setOnDevicePushToken === 'function') {
    tokenAttachedDriver = native
    native.setOnDevicePushToken((json) => {
      const parsed = parseDevicePushTokenJson(json)
      if (parsed === null) return
      for (const each of [...tokenListeners]) {
        each(parsed)
      }
    })
  }
  tokenListeners.add(listener)
  return {
    remove() {
      if (tokenListeners.delete(listener) && tokenListeners.size === 0 && tokenAttachedDriver !== null) {
        const driver = tokenAttachedDriver
        tokenAttachedDriver = null
        driver.setOnDevicePushToken?.(undefined)
      }
    },
  }
}

/** Returns the most recent notification tap response (including a cold-start tap), or `null`. */
export function getLastNotificationResponse(): NotificationResponse | null {
  const raw = getNativeNotifications().getLastNotificationResponse()
  return parseNotificationResponseJson(raw)
}

/** Clears the cached last notification response so subsequent reads return `null`. */
export function clearLastNotificationResponse(): void {
  getNativeNotifications().clearLastNotificationResponse()
}

/** Schedules a local notification immediately (`delaySeconds <= 0`) or after a delay. */
export function scheduleLocalNotification(options: ScheduleLocalNotificationOptions): Promise<string> {
  const id = options.id && options.id.trim().length > 0 ? options.id : generateUuidV4()
  let dataJson = '{}'
  if (options.data !== undefined) {
    dataJson = JSON.stringify(options.data)
  }
  const delaySeconds =
    typeof options.delaySeconds === 'number' && Number.isFinite(options.delaySeconds)
      ? Math.max(0, options.delaySeconds)
      : 0
  const badge =
    typeof options.badge === 'number' && Number.isFinite(options.badge)
      ? Math.max(0, Math.trunc(options.badge))
      : undefined
  return getNativeNotifications().scheduleLocalNotification(
    id,
    options.title,
    options.body,
    dataJson,
    options.channelId,
    delaySeconds,
    options.sound ?? true,
    badge,
  )
}

/** Cancels a scheduled local notification by identifier. */
export function cancelScheduledNotification(id: string): Promise<void> {
  return getNativeNotifications().cancelScheduledNotification(id)
}

/** Cancels all pending scheduled local notifications. */
export function cancelAllScheduledNotifications(): Promise<void> {
  return getNativeNotifications().cancelAllScheduledNotifications()
}

/** Dismisses all delivered notifications from the notification tray. */
export function dismissAllNotifications(): Promise<void> {
  return getNativeNotifications().dismissAllNotifications()
}

/** Reads the current app icon badge count. */
export function getBadgeCountAsync(): Promise<number> {
  return getNativeNotifications().getBadgeCount()
}

/** Sets the app icon badge count. */
export function setBadgeCountAsync(count: number): Promise<boolean> {
  const normalized = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0
  return getNativeNotifications().setBadgeCount(normalized)
}

/** Creates or updates an Android notification channel. No-op on iOS. */
export function setNotificationChannelAsync(config: NotificationChannelConfig): Promise<void> {
  const importance =
    typeof config.importance === 'number' && Number.isFinite(config.importance)
      ? config.importance
      : NotificationChannelImportance.DEFAULT
  const lightColor = normalizeHexColor(config.lightColor)
  const enableLights = config.enableLights ?? Boolean(lightColor)
  const sound = config.sound === null ? 'none' : config.sound
  return getNativeNotifications().setNotificationChannel(
    config.id,
    config.name,
    importance,
    config.description,
    config.showBadge ?? true,
    config.enableVibrate ?? true,
    enableLights,
    lightColor,
    sound,
  )
}

/** Deletes an Android notification channel by ID. No-op on iOS. */
export function deleteNotificationChannelAsync(id: string): Promise<void> {
  return getNativeNotifications().deleteNotificationChannel(id)
}

/** Returns all Android notification channels configured for this app (empty array on iOS). */
export async function getNotificationChannelsAsync(): Promise<NotificationChannelInfo[]> {
  const raw = await getNativeNotifications().getNotificationChannels()
  return parseNotificationChannelsJson(raw)
}

/** Test seam: clears all registered JS listeners and optionally detaches native callbacks. */
export function resetNotificationsForTesting(detachNative = false): void {
  if (detachNative) {
    receivedAttachedDriver?.setOnNotificationReceived(undefined)
    responseAttachedDriver?.setOnNotificationResponse(undefined)
    tokenAttachedDriver?.setOnDevicePushToken?.(undefined)
  }
  receivedListeners.clear()
  responseListeners.clear()
  tokenListeners.clear()
  receivedAttachedDriver = null
  responseAttachedDriver = null
  tokenAttachedDriver = null
}
