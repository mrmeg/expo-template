import { mock } from 'bun:test'
import type {
  DevicePushToken,
  NotificationPermissionState,
  NotificationsNativeDriver,
} from '../src/types'

export interface RecordedScheduleCall {
  id: string
  title: string
  body: string
  dataJson: string
  channelId: string | undefined
  delaySeconds: number
  sound: boolean
  badge: number | undefined
}

export interface RecordedChannelCall {
  id: string
  name: string
  importance: number
  description: string | undefined
  showBadge: boolean
  enableVibrate: boolean
  enableLights: boolean
  lightColor: string | undefined
  sound: string | undefined
}

export interface MockStoredChannel {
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

/**
 * Stateful in-memory fake of the native `Notifications` HybridObject for Bun unit tests.
 */
export class MockNotificationsDriver implements NotificationsNativeDriver {
  permissionState: NotificationPermissionState = {
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
    iosStatus: 0,
  }
  nextPermissionState: NotificationPermissionState | null = null
  lastPermissionRequestArgs: {
    alert: boolean
    badge: boolean
    sound: boolean
    provisional: boolean
  } | null = null

  devicePushToken: DevicePushToken = {
    type: 'ios',
    data: 'deadbeef0123456789abcdef',
  }
  devicePushTokenError: Error | null = null

  foregroundBehaviorHistory: Array<{
    shouldShowBanner: boolean
    shouldShowList: boolean
    shouldPlaySound: boolean
    shouldSetBadge: boolean
  }> = []

  onNotificationReceived: ((notificationJson: string) => void) | undefined = undefined
  onNotificationResponse: ((responseJson: string) => void) | undefined = undefined
  onDevicePushToken: ((tokenJson: string) => void) | undefined = undefined

  onNotificationReceivedSetCount = 0
  onNotificationResponseSetCount = 0
  onDevicePushTokenSetCount = 0

  lastNotificationResponseJson: string | undefined = undefined

  scheduledCalls: RecordedScheduleCall[] = []
  cancelledIds: string[] = []
  cancelAllCount = 0
  dismissAllCount = 0

  badgeCount = 0
  platformChannelsSupported = true
  channelCalls: RecordedChannelCall[] = []
  channels = new Map<string, MockStoredChannel>()

  async getPermissions(): Promise<NotificationPermissionState> {
    return { ...this.permissionState }
  }

  async requestPermissions(
    alert: boolean,
    badge: boolean,
    sound: boolean,
    provisional: boolean,
  ): Promise<NotificationPermissionState> {
    this.lastPermissionRequestArgs = { alert, badge, sound, provisional }
    if (this.nextPermissionState !== null) {
      this.permissionState = { ...this.nextPermissionState }
    }
    return { ...this.permissionState }
  }

  async getDevicePushToken(): Promise<DevicePushToken> {
    if (this.devicePushTokenError !== null) {
      throw this.devicePushTokenError
    }
    return { ...this.devicePushToken }
  }

  setForegroundBehavior(
    shouldShowBanner: boolean,
    shouldShowList: boolean,
    shouldPlaySound: boolean,
    shouldSetBadge: boolean,
  ): void {
    this.foregroundBehaviorHistory.push({
      shouldShowBanner,
      shouldShowList,
      shouldPlaySound,
      shouldSetBadge,
    })
  }

  setOnNotificationReceived(callback: ((notificationJson: string) => void) | undefined): void {
    this.onNotificationReceivedSetCount += 1
    this.onNotificationReceived = callback
  }

  setOnNotificationResponse(callback: ((responseJson: string) => void) | undefined): void {
    this.onNotificationResponseSetCount += 1
    this.onNotificationResponse = callback
  }

  setOnDevicePushToken(callback: ((tokenJson: string) => void) | undefined): void {
    this.onDevicePushTokenSetCount += 1
    this.onDevicePushToken = callback
  }

  getLastNotificationResponse(): string | undefined {
    return this.lastNotificationResponseJson
  }

  clearLastNotificationResponse(): void {
    this.lastNotificationResponseJson = undefined
  }

  async scheduleLocalNotification(
    id: string,
    title: string,
    body: string,
    dataJson: string,
    channelId: string | undefined,
    delaySeconds: number,
    sound: boolean,
    badge: number | undefined,
  ): Promise<string> {
    this.scheduledCalls.push({
      id,
      title,
      body,
      dataJson,
      channelId,
      delaySeconds,
      sound,
      badge,
    })
    return id
  }

  async cancelScheduledNotification(id: string): Promise<void> {
    this.cancelledIds.push(id)
  }

  async cancelAllScheduledNotifications(): Promise<void> {
    this.cancelAllCount += 1
  }

  async dismissAllNotifications(): Promise<void> {
    this.dismissAllCount += 1
  }

  async getBadgeCount(): Promise<number> {
    return this.badgeCount
  }

  async setBadgeCount(count: number): Promise<boolean> {
    this.badgeCount = count
    return true
  }

  async setNotificationChannel(
    id: string,
    name: string,
    importance: number,
    description: string | undefined,
    showBadge: boolean,
    enableVibrate: boolean,
    enableLights: boolean,
    lightColor: string | undefined,
    sound: string | undefined,
  ): Promise<void> {
    this.channelCalls.push({
      id,
      name,
      importance,
      description,
      showBadge,
      enableVibrate,
      enableLights,
      lightColor,
      sound,
    })
    if (!this.platformChannelsSupported) return
    const normalizedSound: 'default' | 'custom' | null =
      sound === 'none' || sound === 'false' || sound === ''
        ? null
        : sound === undefined || sound === 'default'
          ? 'default'
          : 'custom'
    this.channels.set(id, {
      id,
      name,
      importance,
      description: description ?? null,
      showBadge,
      enableVibrate,
      enableLights,
      lightColor: lightColor ?? '#00000000',
      sound: normalizedSound,
      bypassDnd: false,
      lockscreenVisibility: 1,
      vibrationPattern: null,
      groupId: null,
    })
  }

  async deleteNotificationChannel(id: string): Promise<void> {
    this.channels.delete(id)
  }

  async getNotificationChannels(): Promise<string> {
    if (!this.platformChannelsSupported) return '[]'
    return JSON.stringify([...this.channels.values()])
  }

  emitReceived(payload: unknown): void {
    this.onNotificationReceived?.(typeof payload === 'string' ? payload : JSON.stringify(payload))
  }

  emitResponse(payload: unknown): void {
    const json = typeof payload === 'string' ? payload : JSON.stringify(payload)
    this.lastNotificationResponseJson = json
    this.onNotificationResponse?.(json)
  }

  emitPushToken(token: DevicePushToken): void {
    this.onDevicePushToken?.(JSON.stringify(token))
  }
}

export function installNitroSpecMock(): void {
  mock.module('../src/specs/Notifications.nitro', () => ({
    Notifications: class FakeNotifications extends MockNotificationsDriver {},
  }))
}

export function makeNotificationPayload(overrides?: {
  identifier?: string
  title?: string | null
  body?: string | null
  data?: Record<string, unknown>
  date?: number
}) {
  return {
    date: overrides?.date ?? 1_750_000_000_000,
    request: {
      identifier: overrides?.identifier ?? 'notif-1',
      content: {
        title: overrides?.title ?? 'Order update',
        subtitle: null,
        body: overrides?.body ?? 'Your order has shipped.',
        data: overrides?.data ?? { entityType: 'order', entityId: 'ord-42' },
        badge: 1,
        sound: 'default',
        categoryIdentifier: null,
        threadIdentifier: null,
      },
      trigger: {
        type: 'push',
        payload: {},
      },
    },
  }
}
