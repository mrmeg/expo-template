import { beforeEach, describe, expect, test } from 'bun:test'
import { installNitroSpecMock, makeNotificationPayload, MockNotificationsDriver } from './mockNative'

installNitroSpecMock()

const {
  addDevicePushTokenListener,
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
  cancelAllScheduledNotifications,
  cancelScheduledNotification,
  clearLastNotificationResponse,
  deleteNotificationChannelAsync,
  dismissAllNotifications,
  getBadgeCountAsync,
  getDevicePushTokenAsync,
  getLastNotificationResponse,
  getNotificationChannelsAsync,
  getPermissionsAsync,
  NotificationChannelImportance,
  requestPermissionsAsync,
  resetNotificationsForTesting,
  scheduleLocalNotification,
  setBadgeCountAsync,
  setForegroundBehavior,
  setNativeNotificationsDriver,
  setNotificationChannelAsync,
} = await import('../src/index')

let driver: MockNotificationsDriver

beforeEach(() => {
  resetNotificationsForTesting(false)
  driver = new MockNotificationsDriver()
  setNativeNotificationsDriver(driver)
})

describe('permissions', () => {
  test('reads current permission state without prompting', async () => {
    driver.permissionState = {
      status: 'denied',
      granted: false,
      canAskAgain: false,
      iosStatus: 1,
    }
    const state = await getPermissionsAsync()
    expect(state).toEqual({
      status: 'denied',
      granted: false,
      canAskAgain: false,
      iosStatus: 1,
    })
  })

  test('requests permissions with sensible defaults and supports provisional option', async () => {
    driver.nextPermissionState = {
      status: 'granted',
      granted: true,
      canAskAgain: true,
      iosStatus: 2,
    }

    const granted = await requestPermissionsAsync()
    expect(driver.lastPermissionRequestArgs).toEqual({
      alert: true,
      badge: true,
      sound: true,
      provisional: false,
    })
    expect(granted.granted).toBe(true)

    driver.nextPermissionState = {
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
      iosStatus: 3,
    }
    const provisional = await requestPermissionsAsync({
      alert: false,
      badge: true,
      sound: false,
      provisional: true,
    })
    expect(driver.lastPermissionRequestArgs).toEqual({
      alert: false,
      badge: true,
      sound: false,
      provisional: true,
    })
    expect(provisional.iosStatus).toBe(3)
  })
})

describe('device push token', () => {
  test('resolves native APNs and FCM tokens and surfaces errors', async () => {
    driver.devicePushToken = { type: 'ios', data: 'aabbccdd' }
    expect(await getDevicePushTokenAsync()).toEqual({ type: 'ios', data: 'aabbccdd' })

    driver.devicePushToken = { type: 'android', data: 'fcm-token-123' }
    expect(await getDevicePushTokenAsync()).toEqual({ type: 'android', data: 'fcm-token-123' })

    driver.devicePushTokenError = new Error('FCM_NOT_CONFIGURED: missing google-services.json')
    await expect(getDevicePushTokenAsync()).rejects.toThrow('FCM_NOT_CONFIGURED')
  })

  test('multiplexes native push token rotation listeners and detaches on last remove', () => {
    const first: string[] = []
    const second: string[] = []

    const sub1 = addDevicePushTokenListener((token) => first.push(`${token.type}:${token.data}`))
    const sub2 = addDevicePushTokenListener((token) => second.push(`${token.type}:${token.data}`))
    expect(driver.onDevicePushTokenSetCount).toBe(1)

    driver.emitPushToken({ type: 'ios', data: 'rotated-token' })
    expect(first).toEqual(['ios:rotated-token'])
    expect(second).toEqual(['ios:rotated-token'])

    sub1.remove()
    expect(driver.onDevicePushToken).toBeDefined()

    sub2.remove()
    expect(driver.onDevicePushToken).toBeUndefined()
  })
})

describe('foreground behavior and listeners', () => {
  test('applies foreground presentation defaults and explicit overrides', () => {
    setForegroundBehavior({})
    expect(driver.foregroundBehaviorHistory[0]).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    })

    setForegroundBehavior({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    })
    expect(driver.foregroundBehaviorHistory[1]).toEqual({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    })
  })

  test('multiplexes received notifications, ignores malformed JSON, and detaches cleanly', () => {
    const receivedA: string[] = []
    const receivedB: string[] = []

    const subA = addNotificationReceivedListener((n) => receivedA.push(n.request.identifier))
    const subB = addNotificationReceivedListener((n) => receivedB.push(n.request.content.title ?? ''))
    expect(driver.onNotificationReceivedSetCount).toBe(1)

    driver.emitReceived('{not valid json')
    expect(receivedA).toEqual([])
    expect(receivedB).toEqual([])

    driver.emitReceived(makeNotificationPayload({ identifier: 'abc-1', title: 'Hello' }))
    expect(receivedA).toEqual(['abc-1'])
    expect(receivedB).toEqual(['Hello'])

    subA.remove()
    subA.remove() // idempotent
    expect(driver.onNotificationReceived).toBeDefined()

    driver.emitReceived(makeNotificationPayload({ identifier: 'abc-2', title: 'World' }))
    expect(receivedA).toEqual(['abc-1'])
    expect(receivedB).toEqual(['Hello', 'World'])

    subB.remove()
    expect(driver.onNotificationReceived).toBeUndefined()
  })

  test('handles cold-start last notification response, live responses, and clearing', () => {
    const coldPayload = {
      notification: makeNotificationPayload({
        identifier: 'cold-start-1',
        data: { entityType: 'session', entityId: 's-9' },
      }),
      actionIdentifier: 'default',
    }
    driver.lastNotificationResponseJson = JSON.stringify(coldPayload)

    const initial = getLastNotificationResponse()
    expect(initial?.notification.request.identifier).toBe('cold-start-1')
    expect(initial?.notification.request.content.data).toEqual({
      entityType: 'session',
      entityId: 's-9',
    })
    expect(initial?.actionIdentifier).toBe('default')

    // Persists across reads until explicitly cleared.
    expect(getLastNotificationResponse()?.notification.request.identifier).toBe('cold-start-1')

    clearLastNotificationResponse()
    expect(getLastNotificationResponse()).toBeNull()

    const seen: Array<{ id: string; action: string; userText?: string }> = []
    const sub = addNotificationResponseReceivedListener((response) => {
      seen.push({
        id: response.notification.request.identifier,
        action: response.actionIdentifier,
        userText: response.userText,
      })
    })

    driver.emitResponse({
      notification: makeNotificationPayload({ identifier: 'reply-1' }),
      actionIdentifier: 'REPLY_ACTION',
      userText: 'On my way',
    })

    expect(seen).toEqual([{ id: 'reply-1', action: 'REPLY_ACTION', userText: 'On my way' }])
    expect(getLastNotificationResponse()?.notification.request.identifier).toBe('reply-1')

    sub.remove()
    expect(driver.onNotificationResponse).toBeUndefined()
  })
})

describe('local scheduling, badges, and channels', () => {
  test('schedules local notifications with generated ID, data JSON, and cancellation', async () => {
    const generatedId = await scheduleLocalNotification({
      title: 'Check-in',
      body: 'Time for a range session.',
      data: { screen: 'home', count: 2 },
      delaySeconds: -5,
      badge: 3.9,
    })

    expect(generatedId.length).toBeGreaterThan(10)
    expect(driver.scheduledCalls[0]).toEqual({
      id: generatedId,
      title: 'Check-in',
      body: 'Time for a range session.',
      dataJson: JSON.stringify({ screen: 'home', count: 2 }),
      channelId: undefined,
      delaySeconds: 0,
      sound: true,
      badge: 3,
    })

    const explicitId = await scheduleLocalNotification({
      id: 'fixed-id',
      title: 'Silent reminder',
      body: 'Delayed notification',
      channelId: 'reminders',
      delaySeconds: 15,
      sound: false,
    })
    expect(explicitId).toBe('fixed-id')
    expect(driver.scheduledCalls[1]).toEqual({
      id: 'fixed-id',
      title: 'Silent reminder',
      body: 'Delayed notification',
      dataJson: '{}',
      channelId: 'reminders',
      delaySeconds: 15,
      sound: false,
      badge: undefined,
    })

    await cancelScheduledNotification('fixed-id')
    expect(driver.cancelledIds).toEqual(['fixed-id'])

    await cancelAllScheduledNotifications()
    expect(driver.cancelAllCount).toBe(1)

    await dismissAllNotifications()
    expect(driver.dismissAllCount).toBe(1)
  })

  test('reads and normalizes badge counts', async () => {
    expect(await getBadgeCountAsync()).toBe(0)
    expect(await setBadgeCountAsync(4.8)).toBe(true)
    expect(await getBadgeCountAsync()).toBe(4)

    expect(await setBadgeCountAsync(-10)).toBe(true)
    expect(await getBadgeCountAsync()).toBe(0)
  })

  test('creates, lists, and deletes Android notification channels with normalization', async () => {
    await setNotificationChannelAsync({
      id: 'orders',
      name: 'Order Updates',
      importance: NotificationChannelImportance.HIGH,
      description: 'Shipping and delivery updates',
      lightColor: '#f50',
      sound: null,
    })

    expect(driver.channelCalls[0]).toEqual({
      id: 'orders',
      name: 'Order Updates',
      importance: 4,
      description: 'Shipping and delivery updates',
      showBadge: true,
      enableVibrate: true,
      enableLights: true,
      lightColor: '#ff5500',
      sound: 'none',
    })

    const channels = await getNotificationChannelsAsync()
    expect(channels).toHaveLength(1)
    expect(channels[0]).toMatchObject({
      id: 'orders',
      name: 'Order Updates',
      importance: 4,
      description: 'Shipping and delivery updates',
      enableLights: true,
      lightColor: '#ff5500',
      sound: null,
    })

    await deleteNotificationChannelAsync('orders')
    expect(await getNotificationChannelsAsync()).toEqual([])
  })
})
