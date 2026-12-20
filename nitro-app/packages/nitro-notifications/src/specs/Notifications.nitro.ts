import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Notifications'

export type NotificationPermissionStatus = 'granted' | 'denied' | 'undetermined'

export interface NotificationPermissionState {
  status: NotificationPermissionStatus
  granted: boolean
  canAskAgain: boolean
  /** iOS UNAuthorizationStatus raw value (0..4), or -1 on Android. */
  iosStatus: number
}

export type PushTokenPlatform = 'ios' | 'android'

export interface DevicePushToken {
  type: PushTokenPlatform
  data: string
}

/** Native push and local notifications bridge for iOS and Android. */
@Android({
  language: 'kotlin',
  implementation: { className: 'HybridNotifications' },
})
@iOS({
  language: 'swift',
  implementation: { className: 'HybridNotifications' },
})
export declare class Notifications extends HybridObject {
  public constructor()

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

  setOnDevicePushToken(callback: ((tokenJson: string) => void) | undefined): void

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
