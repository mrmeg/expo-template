import { beforeEach, describe, expect, test } from 'bun:test'
import type { ExpoNotificationsError, FetchLike } from '../src/expoCompat'
import { installNitroSpecMock, makeNotificationPayload, MockNotificationsDriver } from './mockNative'

installNitroSpecMock()

const { resetNotificationsForTesting, setNativeNotificationsDriver } = await import('../src/index')
const Notifications = await import('../src/expoCompat')

let driver: MockNotificationsDriver

beforeEach(() => {
  Notifications.resetExpoCompatForTesting()
  resetNotificationsForTesting(false)
  driver = new MockNotificationsDriver()
  setNativeNotificationsDriver(driver)
})

describe('expoCompat permissions', () => {
  test('maps iOS provisional authorization status for push opt-in flows', async () => {
    driver.permissionState = {
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
      iosStatus: Notifications.IosAuthorizationStatus.PROVISIONAL,
    }

    const permission = await Notifications.getPermissionsAsync()
    expect(permission.status).toBe('undetermined')
    expect(permission.granted).toBe(false)
    expect(permission.expires).toBe('never')
    expect(permission.ios?.status).toBe(Notifications.IosAuthorizationStatus.PROVISIONAL)
    expect(permission.android).toBeUndefined()
  })

  test('maps Android permission state when iosStatus is -1', async () => {
    driver.permissionState = {
      status: 'granted',
      granted: true,
      canAskAgain: true,
      iosStatus: -1,
    }

    const permission = await Notifications.getPermissionsAsync()
    expect(permission.granted).toBe(true)
    expect(permission.ios).toBeUndefined()
    expect(permission.android?.importance).toBe(Notifications.AndroidImportance.DEFAULT)
  })

  test('forwards iOS permission request options', async () => {
    driver.nextPermissionState = {
      status: 'granted',
      granted: true,
      canAskAgain: true,
      iosStatus: Notifications.IosAuthorizationStatus.AUTHORIZED,
    }

    const result = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: true,
        allowProvisional: true,
      },
    })
    expect(driver.lastPermissionRequestArgs).toEqual({
      alert: true,
      badge: false,
      sound: true,
      provisional: true,
    })
    expect(result.granted).toBe(true)
    expect(result.ios?.status).toBe(Notifications.IosAuthorizationStatus.AUTHORIZED)
  })
})

describe('expoCompat setNotificationHandler', () => {
  test('pre-syncs foreground behavior eagerly and handles legacy shouldShowAlert', async () => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    })

    await Promise.resolve()
    await Promise.resolve()

    expect(driver.foregroundBehaviorHistory.at(-1)).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    })
  })

  test('invokes handleSuccess and handleError for incoming notifications and silences on null', async () => {
    const successes: string[] = []
    const errors: Array<{ id: string; message: string }> = []

    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        if (notification.request.identifier === 'boom') {
          throw new Error('handler failed')
        }
        return {
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: false,
          shouldSetBadge: true,
        }
      },
      handleSuccess: (id) => successes.push(id),
      handleError: (id, err) => errors.push({ id, message: err.message }),
    })

    driver.emitReceived(makeNotificationPayload({ identifier: 'ok-1' }))
    driver.emitReceived(makeNotificationPayload({ identifier: 'boom' }))

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(successes).toEqual(['ok-1'])
    expect(errors).toEqual([{ id: 'boom', message: 'handler failed' }])
    expect(driver.foregroundBehaviorHistory.at(-1)).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    })

    Notifications.setNotificationHandler(null)
    expect(driver.foregroundBehaviorHistory.at(-1)).toEqual({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    })
    expect(driver.onNotificationReceived).toBeUndefined()
  })
})

describe('expoCompat getExpoPushTokenAsync', () => {
  test('exchanges iOS APNs token with exp.host and reuses stable deviceId', async () => {
    driver.devicePushToken = { type: 'ios', data: 'apns-hex-token' }
    const calls: Array<{ url: string; body: Record<string, unknown> }> = []

    const fakeFetch: FetchLike = async (input, init) => {
      calls.push({
        url: String(input),
        body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
      })
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({
          data: { expoPushToken: 'ExponentPushToken[ios-test-token]' },
        }),
        text: async () => '',
      }
    }

    const first = await Notifications.getExpoPushTokenAsync({
      projectId: 'proj-123',
      fetch: fakeFetch,
    })
    const second = await Notifications.getExpoPushTokenAsync({
      projectId: 'proj-123',
      fetch: fakeFetch,
    })

    expect(first).toEqual({ type: 'expo', data: 'ExponentPushToken[ios-test-token]' })
    expect(second).toEqual({ type: 'expo', data: 'ExponentPushToken[ios-test-token]' })
    expect(calls).toHaveLength(2)
    expect(calls[0]!.url).toBe('https://exp.host/--/api/v2/push/getExpoPushToken')
    expect(calls[0]!.body).toMatchObject({
      type: 'apns',
      development: false,
      appId: 'proj-123',
      deviceToken: 'apns-hex-token',
      projectId: 'proj-123',
    })
    expect(typeof calls[0]!.body.deviceId).toBe('string')
    expect(calls[0]!.body.deviceId).toBe(calls[1]!.body.deviceId)
  })

  test('exchanges Android FCM token using configureExpoCompat defaults', async () => {
    driver.devicePushToken = { type: 'android', data: 'fcm-device-token' }
    let capturedBody: Record<string, unknown> | null = null
    let capturedUrl = ''

    Notifications.configureExpoCompat({
      applicationId: 'com.mrmeg.app',
      getDeviceId: async () => 'DEVICE-UUID-UPPER',
      development: true,
      baseUrl: 'https://custom.expo.test/api/v2',
      fetch: async (input, init) => {
        capturedUrl = String(input)
        capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({ data: { expoPushToken: 'ExponentPushToken[android-token]' } }),
          text: async () => '',
        }
      },
    })

    const token = await Notifications.getExpoPushTokenAsync({ projectId: 'proj-android' })
    expect(token).toEqual({ type: 'expo', data: 'ExponentPushToken[android-token]' })
    expect(capturedUrl).toBe('https://custom.expo.test/api/v2/push/getExpoPushToken')
    expect(capturedBody).toEqual({
      type: 'fcm',
      deviceId: 'device-uuid-upper',
      development: true,
      appId: 'com.mrmeg.app',
      deviceToken: 'fcm-device-token',
      projectId: 'proj-android',
    })
  })

  test('rejects with ERR_NOTIFICATIONS_NO_PROJECT_ID when projectId is missing', async () => {
    try {
      await Notifications.getExpoPushTokenAsync({})
      throw new Error('Expected getExpoPushTokenAsync to throw')
    } catch (error) {
      expect(error).toBeInstanceOf(Notifications.ExpoNotificationsError)
      expect((error as ExpoNotificationsError).code).toBe('ERR_NOTIFICATIONS_NO_PROJECT_ID')
    }
  })

  test('rejects with ERR_NOTIFICATIONS_SERVER_ERROR on non-2xx HTTP response', async () => {
    const failingFetch: FetchLike = async () => ({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      json: async () => ({}),
      text: async () => 'upstream unavailable',
    })

    try {
      await Notifications.getExpoPushTokenAsync({
        projectId: 'proj-503',
        fetch: failingFetch,
      })
      throw new Error('Expected getExpoPushTokenAsync to throw')
    } catch (error) {
      expect(error).toBeInstanceOf(Notifications.ExpoNotificationsError)
      const typed = error as ExpoNotificationsError
      expect(typed.code).toBe('ERR_NOTIFICATIONS_SERVER_ERROR')
      expect(typed.message).toContain('503')
      expect(typed.message).toContain('upstream unavailable')
    }
  })

  test('rejects with ERR_NOTIFICATIONS_SERVER_ERROR on malformed response body', async () => {
    const malformedFetch: FetchLike = async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ data: {} }),
      text: async () => '',
    })

    try {
      await Notifications.getExpoPushTokenAsync({
        projectId: 'proj-bad-json',
        fetch: malformedFetch,
      })
      throw new Error('Expected getExpoPushTokenAsync to throw')
    } catch (error) {
      expect(error).toBeInstanceOf(Notifications.ExpoNotificationsError)
      expect((error as ExpoNotificationsError).code).toBe('ERR_NOTIFICATIONS_SERVER_ERROR')
    }
  })

  test('rejects with ERR_NOTIFICATIONS_NETWORK_ERROR when fetch throws', async () => {
    const networkFailFetch: FetchLike = async () => {
      throw new TypeError('offline')
    }

    try {
      await Notifications.getExpoPushTokenAsync({
        projectId: 'proj-offline',
        fetch: networkFailFetch,
      })
      throw new Error('Expected getExpoPushTokenAsync to throw')
    } catch (error) {
      expect(error).toBeInstanceOf(Notifications.ExpoNotificationsError)
      expect((error as ExpoNotificationsError).code).toBe('ERR_NOTIFICATIONS_NETWORK_ERROR')
    }
  })
})

describe('expoCompat responses, cold start, and push token listeners', () => {
  test('normalizes default action identifier to DEFAULT_ACTION_IDENTIFIER', async () => {
    driver.lastNotificationResponseJson = JSON.stringify({
      notification: makeNotificationPayload({ identifier: 'cold-expo-1' }),
      actionIdentifier: 'default',
    })

    const syncResponse = Notifications.getLastNotificationResponse()
    expect(syncResponse?.actionIdentifier).toBe(Notifications.DEFAULT_ACTION_IDENTIFIER)
    expect(syncResponse?.notification.request.identifier).toBe('cold-expo-1')

    const asyncResponse = await Notifications.getLastNotificationResponseAsync()
    expect(asyncResponse?.actionIdentifier).toBe(Notifications.DEFAULT_ACTION_IDENTIFIER)

    Notifications.clearLastNotificationResponse()
    expect(Notifications.getLastNotificationResponse()).toBeNull()

    const receivedActions: string[] = []
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      receivedActions.push(response.actionIdentifier)
    })

    driver.emitResponse({
      notification: makeNotificationPayload({ identifier: 'apple-default' }),
      actionIdentifier: 'com.apple.UNNotificationDefaultActionIdentifier',
    })
    driver.emitResponse({
      notification: makeNotificationPayload({ identifier: 'custom-btn' }),
      actionIdentifier: 'MARK_READ',
    })

    expect(receivedActions).toEqual([Notifications.DEFAULT_ACTION_IDENTIFIER, 'MARK_READ'])
    sub.remove()
  })

  test('forwards push token updates via addPushTokenListener', () => {
    const tokens: Array<{ type: string; data: string }> = []
    const sub = Notifications.addPushTokenListener((token) => tokens.push(token))
    driver.emitPushToken({ type: 'android', data: 'new-fcm-token' })
    expect(tokens).toEqual([{ type: 'android', data: 'new-fcm-token' }])
    sub.remove()
  })
})

describe('expoCompat trigger parsing and local scheduling', () => {
  test('parses immediate, channel-aware, timeInterval, date, daily, weekly, monthly, yearly, and calendar triggers', () => {
    // Local reference: Monday, June 15, 2026 at 10:00:00 local time.
    const now = new Date(2026, 5, 15, 10, 0, 0, 0).getTime()

    expect(Notifications.parseScheduleTrigger(null, now)).toEqual({ delaySeconds: 0 })
    expect(Notifications.parseScheduleTrigger({ channelId: 'orders' }, now)).toEqual({
      delaySeconds: 0,
      channelId: 'orders',
    })
    expect(
      Notifications.parseScheduleTrigger(
        {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 45,
          channelId: 'alerts',
        },
        now,
      ),
    ).toEqual({ delaySeconds: 45, channelId: 'alerts' })

    expect(
      Notifications.parseScheduleTrigger(
        {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(now + 12_500),
        },
        now,
      ),
    ).toEqual({ delaySeconds: 12.5, channelId: undefined })

    // Past date clamps to 0.
    expect(Notifications.parseScheduleTrigger(now - 5_000, now)).toEqual({ delaySeconds: 0 })

    // Daily: 11:00 today is 3600s away; 09:30 wraps to tomorrow (23.5h = 84600s).
    expect(
      Notifications.parseScheduleTrigger(
        { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 11, minute: 0 },
        now,
      ).delaySeconds,
    ).toBe(3600)
    expect(
      Notifications.parseScheduleTrigger(
        { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 9, minute: 30 },
        now,
      ).delaySeconds,
    ).toBe(84_600)

    // Weekly: Monday is weekday 2 (1 = Sunday). Wednesday (4) at 10:00 is +2 days.
    expect(
      Notifications.parseScheduleTrigger(
        { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 4, hour: 10, minute: 0 },
        now,
      ).delaySeconds,
    ).toBe(2 * 86_400)

    // Weekly same weekday earlier in the day wraps +7 days minus 1 hour.
    expect(
      Notifications.parseScheduleTrigger(
        { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 2, hour: 9, minute: 0 },
        now,
      ).delaySeconds,
    ).toBe(7 * 86_400 - 3600)

    // Monthly: day 20 at 10:00 is +5 days.
    expect(
      Notifications.parseScheduleTrigger(
        { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: 20, hour: 10, minute: 0 },
        now,
      ).delaySeconds,
    ).toBe(5 * 86_400)

    // Yearly: June (month 5) day 16 at 10:00 is +1 day.
    expect(
      Notifications.parseScheduleTrigger(
        { type: Notifications.SchedulableTriggerInputTypes.YEARLY, month: 5, day: 16, hour: 10, minute: 0 },
        now,
      ).delaySeconds,
    ).toBe(86_400)

    // Calendar with 1-indexed month (June = 6) day 15 10:05 is +300s.
    expect(
      Notifications.parseScheduleTrigger(
        {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          month: 6,
          day: 15,
          hour: 10,
          minute: 5,
        },
        now,
      ).delaySeconds,
    ).toBe(300)

    // Legacy seconds object without `type`.
    expect(Notifications.parseScheduleTrigger({ seconds: 10, channelId: 'legacy' }, now)).toEqual({
      delaySeconds: 10,
      channelId: 'legacy',
    })
  })

  test('schedules, cancels, dismisses, and updates badges via Expo wrappers', async () => {
    const id = await Notifications.scheduleNotificationAsync({
      identifier: 'delivery-1',
      content: {
        title: 'Delivered',
        body: 'Left at front gate.',
        data: { orderId: '99' },
        sound: false,
        badge: 2,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 12,
        channelId: 'orders',
      },
    })

    expect(id).toBe('delivery-1')
    expect(driver.scheduledCalls[0]).toEqual({
      id: 'delivery-1',
      title: 'Delivered',
      body: 'Left at front gate.',
      dataJson: JSON.stringify({ orderId: '99' }),
      channelId: 'orders',
      delaySeconds: 12,
      sound: false,
      badge: 2,
    })

    await Notifications.cancelScheduledNotificationAsync('delivery-1')
    await Notifications.cancelAllScheduledNotificationsAsync()
    await Notifications.dismissAllNotificationsAsync()
    expect(driver.cancelledIds).toEqual(['delivery-1'])
    expect(driver.cancelAllCount).toBe(1)
    expect(driver.dismissAllCount).toBe(1)

    await Notifications.setBadgeCountAsync(7)
    expect(await Notifications.getBadgeCountAsync()).toBe(7)
  })
})

describe('expoCompat Android notification channels', () => {
  test('maps Expo AndroidImportance enum to Android native values and back', async () => {
    const created = await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#e5654c',
    })

    expect(driver.channelCalls[0]).toMatchObject({
      id: 'default',
      name: 'Default',
      importance: 5, // Android NotificationManager.IMPORTANCE_MAX
      enableVibrate: true,
      enableLights: true,
      lightColor: '#e5654c',
      sound: 'default',
    })

    expect(created).not.toBeNull()
    expect(created?.id).toBe('default')
    expect(created?.importance).toBe(Notifications.AndroidImportance.MAX)
    expect(created?.lightColor).toBe('#e5654c')

    const all = await Notifications.getNotificationChannelsAsync()
    expect(all).toHaveLength(1)
    expect(all[0]?.importance).toBe(Notifications.AndroidImportance.MAX)

    await Notifications.deleteNotificationChannelAsync('default')
    expect(await Notifications.getNotificationChannelAsync('default')).toBeNull()
  })

  test('maps every AndroidImportance value accurately', () => {
    expect(Notifications.expoImportanceToNative(Notifications.AndroidImportance.NONE)).toBe(0)
    expect(Notifications.expoImportanceToNative(Notifications.AndroidImportance.MIN)).toBe(1)
    expect(Notifications.expoImportanceToNative(Notifications.AndroidImportance.LOW)).toBe(2)
    expect(Notifications.expoImportanceToNative(Notifications.AndroidImportance.DEFAULT)).toBe(3)
    expect(Notifications.expoImportanceToNative(Notifications.AndroidImportance.HIGH)).toBe(4)
    expect(Notifications.expoImportanceToNative(Notifications.AndroidImportance.MAX)).toBe(5)
    expect(Notifications.expoImportanceToNative(Notifications.AndroidImportance.UNSPECIFIED)).toBe(3)

    expect(Notifications.nativeImportanceToExpo(0)).toBe(Notifications.AndroidImportance.NONE)
    expect(Notifications.nativeImportanceToExpo(1)).toBe(Notifications.AndroidImportance.MIN)
    expect(Notifications.nativeImportanceToExpo(2)).toBe(Notifications.AndroidImportance.LOW)
    expect(Notifications.nativeImportanceToExpo(3)).toBe(Notifications.AndroidImportance.DEFAULT)
    expect(Notifications.nativeImportanceToExpo(4)).toBe(Notifications.AndroidImportance.HIGH)
    expect(Notifications.nativeImportanceToExpo(5)).toBe(Notifications.AndroidImportance.MAX)
  })

  test('returns null on iOS where notification channels are unsupported', async () => {
    driver.platformChannelsSupported = false
    const channel = await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.HIGH,
    })
    expect(channel).toBeNull()
    expect(await Notifications.getNotificationChannelsAsync()).toEqual([])
  })
})
