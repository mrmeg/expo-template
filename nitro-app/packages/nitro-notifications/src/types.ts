import type {
  DevicePushToken,
  NotificationPermissionState,
  NotificationPermissionStatus,
  PushTokenPlatform,
} from './specs/Notifications.nitro'

export type {
  DevicePushToken,
  NotificationPermissionState,
  NotificationPermissionStatus,
  PushTokenPlatform,
}

export interface PermissionRequestOptions {
  /** iOS: request alert permission. Defaults to `true`. */
  alert?: boolean
  /** iOS: request app icon badge permission. Defaults to `true`. */
  badge?: boolean
  /** iOS: request notification sound permission. Defaults to `true`. */
  sound?: boolean
  /** iOS: request provisional (quiet) notification delivery. Defaults to `false`. */
  provisional?: boolean
}

export interface ForegroundBehavior {
  /** Show a system banner while the app is in the foreground. Defaults to `true`. */
  shouldShowBanner?: boolean
  /** Show the notification in Notification Center while foregrounded. Defaults to `true`. */
  shouldShowList?: boolean
  /** Play the notification sound while foregrounded. Defaults to `true`. */
  shouldPlaySound?: boolean
  /** Update the app icon badge while foregrounded. Defaults to `false`. */
  shouldSetBadge?: boolean
}

export interface NotificationContent {
  title: string | null
  subtitle: string | null
  body: string | null
  data: Record<string, unknown>
  badge: number | null
  sound: string | null
  categoryIdentifier: string | null
  threadIdentifier: string | null
}

export interface NotificationRequest {
  identifier: string
  content: NotificationContent
  trigger: Record<string, unknown> | null
}

export interface Notification {
  /** Delivery timestamp in milliseconds since Unix epoch. */
  date: number
  request: NotificationRequest
}

export interface NotificationResponse {
  notification: Notification
  actionIdentifier: string
  userText?: string
}

export interface ScheduleLocalNotificationOptions {
  /** Optional stable identifier. A UUID is generated when omitted. */
  id?: string
  title: string
  body: string
  /** Custom JSON-serializable payload attached to the notification. */
  data?: Record<string, unknown>
  /** Android notification channel ID. Defaults to `'default'`. */
  channelId?: string
  /** Delay in seconds before presenting. `0` (or omitted) delivers immediately. */
  delaySeconds?: number
  /** Play the default notification sound. Defaults to `true`. */
  sound?: boolean
  /** Optional app icon badge count. */
  badge?: number
}

/**
 * Android `NotificationManager` channel importance levels (API 26+).
 */
export enum NotificationChannelImportance {
  NONE = 0,
  MIN = 1,
  LOW = 2,
  DEFAULT = 3,
  HIGH = 4,
  MAX = 5,
}

export interface NotificationChannelConfig {
  id: string
  name: string
  importance?: NotificationChannelImportance | number
  description?: string
  showBadge?: boolean
  enableVibrate?: boolean
  enableLights?: boolean
  /** Hex color string (`#RRGGBB` or `#AARRGGBB`). */
  lightColor?: string
  /** `'default'`, `'none'` (silent), raw Android resource name, or content URI. */
  sound?: string | null
}

export interface NotificationChannelInfo {
  id: string
  name: string
  importance: number
  description: string | null
  showBadge: boolean
  enableVibrate: boolean
  enableLights: boolean
  lightColor: string
  sound: 'default' | 'custom' | null
  bypassDnd: boolean
  lockscreenVisibility: number
  vibrationPattern: number[] | null
  groupId: string | null
}

export interface NotificationSubscription {
  remove(): void
}

/**
 * Low-level interface matching the native `Notifications` HybridObject.
 */
export interface NotificationsNativeDriver {
  getPermissions(): Promise<NotificationPermissionState>
  requestPermissions(
    alert: boolean,
    badge: boolean,
    sound: boolean,
    provisional: boolean,
  ): Promise<NotificationPermissionState>
  getDevicePushToken(): Promise<DevicePushToken>
  setForegroundBehavior(
    shouldShowBanner: boolean,
    shouldShowList: boolean,
    shouldPlaySound: boolean,
    shouldSetBadge: boolean,
  ): void
  setOnNotificationReceived(callback: ((notificationJson: string) => void) | undefined): void
  setOnNotificationResponse(callback: ((responseJson: string) => void) | undefined): void
  setOnDevicePushToken?: (callback: ((tokenJson: string) => void) | undefined) => void
  getLastNotificationResponse(): string | undefined
  clearLastNotificationResponse(): void
  scheduleLocalNotification(
    id: string,
    title: string,
    body: string,
    dataJson: string,
    channelId: string | undefined,
    delaySeconds: number,
    sound: boolean,
    badge: number | undefined,
  ): Promise<string>
  cancelScheduledNotification(id: string): Promise<void>
  cancelAllScheduledNotifications(): Promise<void>
  dismissAllNotifications(): Promise<void>
  getBadgeCount(): Promise<number>
  setBadgeCount(count: number): Promise<boolean>
  setNotificationChannel(
    id: string,
    name: string,
    importance: number,
    description: string | undefined,
    showBadge: boolean,
    enableVibrate: boolean,
    enableLights: boolean,
    lightColor: string | undefined,
    sound: string | undefined,
  ): Promise<void>
  deleteNotificationChannel(id: string): Promise<void>
  getNotificationChannels(): Promise<string>
}
