import {
  addDevicePushTokenListener,
  addNotificationReceivedListener as addCoreNotificationReceivedListener,
  addNotificationResponseReceivedListener as addCoreNotificationResponseReceivedListener,
  cancelAllScheduledNotifications,
  cancelScheduledNotification,
  clearLastNotificationResponse as clearCoreLastNotificationResponse,
  deleteNotificationChannelAsync as deleteCoreNotificationChannelAsync,
  dismissAllNotifications,
  getBadgeCountAsync as getCoreBadgeCountAsync,
  getDevicePushTokenAsync as getCoreDevicePushTokenAsync,
  getLastNotificationResponse as getCoreLastNotificationResponse,
  getNotificationChannelsAsync as getCoreNotificationChannelsAsync,
  getPermissionsAsync as getCorePermissionsAsync,
  NotificationChannelImportance,
  requestPermissionsAsync as requestCorePermissionsAsync,
  scheduleLocalNotification,
  setBadgeCountAsync as setCoreBadgeCountAsync,
  setForegroundBehavior,
  setNotificationChannelAsync as setCoreNotificationChannelAsync,
} from './index'
import { generateUuidV4, normalizeHexColor } from './payload'
import type {
  DevicePushToken,
  Notification as CoreNotification,
  NotificationChannelInfo,
  NotificationPermissionState,
  NotificationResponse as CoreNotificationResponse,
  NotificationSubscription,
} from './types'

export const DEFAULT_ACTION_IDENTIFIER = 'expo.modules.notifications.actions.DEFAULT'

export enum PermissionStatus {
  GRANTED = 'granted',
  DENIED = 'denied',
  UNDETERMINED = 'undetermined',
}

export enum IosAuthorizationStatus {
  NOT_DETERMINED = 0,
  DENIED = 1,
  AUTHORIZED = 2,
  PROVISIONAL = 3,
  EPHEMERAL = 4,
}

export enum IosAlertStyle {
  NONE = 0,
  BANNER = 1,
  ALERT = 2,
}

export enum AndroidImportance {
  UNKNOWN = 0,
  UNSPECIFIED = 1,
  NONE = 2,
  MIN = 3,
  LOW = 4,
  DEFAULT = 5,
  HIGH = 6,
  MAX = 7,
}

export enum AndroidNotificationPriority {
  MIN = 'min',
  LOW = 'low',
  DEFAULT = 'default',
  HIGH = 'high',
  MAX = 'max',
}

export enum AndroidNotificationVisibility {
  UNKNOWN = 0,
  PUBLIC = 1,
  PRIVATE = 2,
  SECRET = 3,
}

export enum SchedulableTriggerInputTypes {
  CALENDAR = 'calendar',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
  DATE = 'date',
  TIME_INTERVAL = 'timeInterval',
}

export type EventSubscription = NotificationSubscription
export type Subscription = EventSubscription

export type Notification = CoreNotification
export type NotificationResponse = CoreNotificationResponse
export type MaybeNotificationResponse = NotificationResponse | null | undefined

export interface NotificationPermissionsStatus {
  status: 'granted' | 'denied' | 'undetermined'
  granted: boolean
  canAskAgain: boolean
  expires: 'never' | number
  ios?: {
    status: IosAuthorizationStatus
    allowsDisplayInNotificationCenter: boolean | null
    allowsDisplayOnLockScreen: boolean | null
    allowsDisplayInCarPlay: boolean | null
    allowsAlert: boolean | null
    allowsBadge: boolean | null
    allowsSound: boolean | null
    allowsCriticalAlerts: boolean | null
    alertStyle: IosAlertStyle
    allowsPreviews: number | null
    providesAppNotificationSettings: boolean | null
    allowsAnnouncements: boolean | null
  }
  android?: {
    importance: number
    interruptionFilter?: number
  }
}

export interface IosNotificationPermissionsRequest {
  allowAlert?: boolean
  allowBadge?: boolean
  allowSound?: boolean
  allowDisplayInCarPlay?: boolean
  allowCriticalAlerts?: boolean
  provideAppNotificationSettings?: boolean
  allowProvisional?: boolean
}

export interface NotificationPermissionsRequest {
  ios?: IosNotificationPermissionsRequest
  android?: Record<string, unknown>
}

export interface ExpoPushToken {
  type: 'expo'
  data: string
}

export interface FetchResponseLike {
  ok: boolean
  status: number
  statusText: string
  json(): Promise<unknown>
  text(): Promise<string>
}

export interface FetchInitLike {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'
  headers?: Record<string, string>
  body?: string
}

export type FetchLike = (
  input: string,
  init?: FetchInitLike,
) => Promise<FetchResponseLike>

export interface ExpoPushTokenOptions {
  projectId?: string
  experienceId?: string
  applicationId?: string
  deviceId?: string
  devicePushToken?: DevicePushToken
  development?: boolean
  type?: 'apns' | 'fcm' | string
  baseUrl?: string
  url?: string
  fetch?: FetchLike
}

export interface NotificationBehavior {
  shouldShowAlert?: boolean
  shouldShowBanner?: boolean
  shouldShowList?: boolean
  shouldPlaySound: boolean
  shouldSetBadge: boolean
  priority?: AndroidNotificationPriority
}

export interface NotificationHandler {
  handleNotification: (notification: Notification) => Promise<NotificationBehavior>
  handleSuccess?: (notificationId: string) => void
  handleError?: (notificationId: string, error: Error) => void
}

export interface NotificationChannel {
  id: string
  name: string | null
  importance: AndroidImportance
  bypassDnd: boolean
  description: string | null
  groupId?: string | null
  lightColor: string
  lockscreenVisibility: AndroidNotificationVisibility
  showBadge: boolean
  sound: 'default' | 'custom' | null
  vibrationPattern: number[] | null
  enableLights: boolean
  enableVibrate: boolean
}

export interface NotificationChannelInput {
  name: string
  importance: AndroidImportance
  bypassDnd?: boolean
  description?: string | null
  groupId?: string | null
  lightColor?: string
  lockscreenVisibility?: AndroidNotificationVisibility
  showBadge?: boolean
  sound?: string | null
  vibrationPattern?: number[] | null
  enableLights?: boolean
  enableVibrate?: boolean
}

export type ChannelAwareTriggerInput = {
  channelId: string
}

export type TimeIntervalTriggerInput = {
  type: SchedulableTriggerInputTypes.TIME_INTERVAL | 'timeInterval'
  seconds: number
  repeats?: boolean
  channelId?: string
}

export type DateTriggerInput = {
  type: SchedulableTriggerInputTypes.DATE | 'date'
  date: Date | number
  channelId?: string
}

export type DailyTriggerInput = {
  type: SchedulableTriggerInputTypes.DAILY | 'daily'
  hour: number
  minute: number
  channelId?: string
}

export type WeeklyTriggerInput = {
  type: SchedulableTriggerInputTypes.WEEKLY | 'weekly'
  /** 1 = Sunday through 7 = Saturday. */
  weekday: number
  hour: number
  minute: number
  channelId?: string
}

export type MonthlyTriggerInput = {
  type: SchedulableTriggerInputTypes.MONTHLY | 'monthly'
  day: number
  hour: number
  minute: number
  channelId?: string
}

export type YearlyTriggerInput = {
  type: SchedulableTriggerInputTypes.YEARLY | 'yearly'
  /** Month index 0 (January) through 11 (December), matching JavaScript Date. */
  month: number
  day: number
  hour: number
  minute: number
  channelId?: string
}

export type CalendarTriggerInput = {
  type: SchedulableTriggerInputTypes.CALENDAR | 'calendar'
  year?: number
  month?: number
  day?: number
  hour?: number
  minute?: number
  second?: number
  seconds?: number
  repeats?: boolean
  channelId?: string
}

export type LegacySecondsTriggerInput = {
  seconds: number
  repeats?: boolean
  channelId?: string
}

export type NotificationTriggerInput =
  | null
  | undefined
  | Date
  | number
  | ChannelAwareTriggerInput
  | TimeIntervalTriggerInput
  | DateTriggerInput
  | DailyTriggerInput
  | WeeklyTriggerInput
  | MonthlyTriggerInput
  | YearlyTriggerInput
  | CalendarTriggerInput
  | LegacySecondsTriggerInput

export interface NotificationContentInput {
  title?: string | null
  subtitle?: string | null
  body?: string | null
  data?: Record<string, unknown>
  badge?: number
  sound?: boolean | string
  categoryIdentifier?: string
  threadIdentifier?: string
}

export interface NotificationRequestInput {
  identifier?: string
  content: NotificationContentInput
  trigger: NotificationTriggerInput
}

export class ExpoNotificationsError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'ExpoNotificationsError'
    this.code = code
  }
}

export interface ExpoCompatConfig {
  fetch?: FetchLike
  getDeviceId?: () => string | Promise<string>
  applicationId?: string
  defaultProjectId?: string
  development?: boolean
  baseUrl?: string
}

const EXPO_PUSH_BASE_URL = 'https://exp.host/--/api/v2/'

let compatConfig: ExpoCompatConfig = {}
let fallbackStableDeviceId: string | null = null
let activeHandlerSubscription: NotificationSubscription | null = null
let handlerGeneration = 0

const PROBE_NOTIFICATION: Notification = {
  date: 0,
  request: {
    identifier: '__nitro_notifications_probe__',
    content: {
      title: null,
      subtitle: null,
      body: null,
      data: {},
      badge: null,
      sound: null,
      categoryIdentifier: null,
      threadIdentifier: null,
    },
    trigger: null,
  },
}

/**
 * Configures optional defaults for `expo-notifications` compatibility (such as a custom `fetch`
 * implementation, stable `deviceId` provider, or `applicationId` for Expo Push Token exchange).
 */
export function configureExpoCompat(config: ExpoCompatConfig): void {
  compatConfig = { ...compatConfig, ...config }
}

/** Test seam: resets `expoCompat` configuration, cached device ID, and active notification handler. */
export function resetExpoCompatForTesting(): void {
  compatConfig = {}
  fallbackStableDeviceId = null
  handlerGeneration += 1
  if (activeHandlerSubscription !== null) {
    activeHandlerSubscription.remove()
    activeHandlerSubscription = null
  }
}

async function resolveStableDeviceId(): Promise<string> {
  if (typeof compatConfig.getDeviceId === 'function') {
    const provided = await compatConfig.getDeviceId()
    if (provided && provided.trim().length > 0) {
      return provided.trim()
    }
  }
  if (fallbackStableDeviceId === null) {
    fallbackStableDeviceId = generateUuidV4()
  }
  return fallbackStableDeviceId
}

function mapPermissionState(state: NotificationPermissionState): NotificationPermissionsStatus {
  const base: NotificationPermissionsStatus = {
    status: state.status,
    granted: state.granted,
    canAskAgain: state.canAskAgain,
    expires: 'never',
  }

  if (state.iosStatus >= 0) {
    const iosStatus = state.iosStatus as IosAuthorizationStatus
    const isAllowed =
      state.granted ||
      iosStatus === IosAuthorizationStatus.AUTHORIZED ||
      iosStatus === IosAuthorizationStatus.PROVISIONAL ||
      iosStatus === IosAuthorizationStatus.EPHEMERAL
    base.ios = {
      status: iosStatus,
      allowsDisplayInNotificationCenter: isAllowed,
      allowsDisplayOnLockScreen: isAllowed,
      allowsDisplayInCarPlay: null,
      allowsAlert: state.granted,
      allowsBadge: state.granted,
      allowsSound: state.granted,
      allowsCriticalAlerts: null,
      alertStyle: state.granted ? IosAlertStyle.BANNER : IosAlertStyle.NONE,
      allowsPreviews: null,
      providesAppNotificationSettings: null,
      allowsAnnouncements: null,
    }
  } else {
    base.android = {
      importance: state.granted ? AndroidImportance.DEFAULT : AndroidImportance.NONE,
    }
  }

  return base
}

export async function getPermissionsAsync(): Promise<NotificationPermissionsStatus> {
  const state = await getCorePermissionsAsync()
  return mapPermissionState(state)
}

export async function requestPermissionsAsync(
  permissions?: NotificationPermissionsRequest,
): Promise<NotificationPermissionsStatus> {
  const ios = permissions?.ios
  const state = await requestCorePermissionsAsync({
    alert: ios?.allowAlert ?? true,
    badge: ios?.allowBadge ?? true,
    sound: ios?.allowSound ?? true,
    provisional: ios?.allowProvisional ?? false,
  })
  return mapPermissionState(state)
}

export function getDevicePushTokenAsync(): Promise<DevicePushToken> {
  return getCoreDevicePushTokenAsync()
}

/**
 * Acquires the native APNs/FCM token and exchanges it with Expo's push service
 * (`https://exp.host/--/api/v2/push/getExpoPushToken`) for an `ExponentPushToken[...]`.
 */
export async function getExpoPushTokenAsync(
  options: ExpoPushTokenOptions = {},
): Promise<ExpoPushToken> {
  const projectId = (options.projectId ?? compatConfig.defaultProjectId)?.trim()
  if (!projectId) {
    throw new ExpoNotificationsError(
      'ERR_NOTIFICATIONS_NO_PROJECT_ID',
      'No "projectId" provided. Pass `{ projectId }` to getExpoPushTokenAsync() or configure it via configureExpoCompat().',
    )
  }

  const devicePushToken = options.devicePushToken ?? (await getCoreDevicePushTokenAsync())
  const deviceId = (options.deviceId?.trim() || (await resolveStableDeviceId())).toLowerCase()
  const applicationId = options.applicationId ?? compatConfig.applicationId ?? projectId
  const development = options.development ?? compatConfig.development ?? false
  const tokenType =
    options.type ??
    (devicePushToken.type === 'ios'
      ? 'apns'
      : devicePushToken.type === 'android'
        ? 'fcm'
        : devicePushToken.type)

  const baseUrl = (options.baseUrl ?? compatConfig.baseUrl ?? EXPO_PUSH_BASE_URL).replace(/\/?$/, '/')
  const endpoint = options.url ?? `${baseUrl}push/getExpoPushToken`
  const fetchFn: FetchLike | undefined = options.fetch ?? compatConfig.fetch ?? globalThis.fetch
  if (typeof fetchFn !== 'function') {
    throw new ExpoNotificationsError(
      'ERR_NOTIFICATIONS_NETWORK_ERROR',
      'No fetch implementation available to exchange the Expo push token.',
    )
  }

  const requestBody = {
    type: tokenType,
    deviceId,
    development,
    appId: applicationId,
    deviceToken: devicePushToken.data,
    projectId,
  }

  let response: FetchResponseLike
  try {
    response = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new ExpoNotificationsError(
      'ERR_NOTIFICATIONS_NETWORK_ERROR',
      `Failed to contact Expo push token service: ${message}`,
    )
  }

  if (!response.ok) {
    let bodyText = ''
    try {
      bodyText = await response.text()
    } catch {
      bodyText = ''
    }
    const statusLabel = response.statusText || String(response.status)
    throw new ExpoNotificationsError(
      'ERR_NOTIFICATIONS_SERVER_ERROR',
      `Expo push token exchange failed with ${statusLabel} (HTTP ${response.status}): ${bodyText}`,
    )
  }

  let parsed: unknown
  try {
    parsed = await response.json()
  } catch {
    throw new ExpoNotificationsError(
      'ERR_NOTIFICATIONS_SERVER_ERROR',
      'Expo push token service returned invalid JSON.',
    )
  }

  const expoPushToken = (parsed as { data?: { expoPushToken?: unknown } } | null)?.data?.expoPushToken
  if (typeof expoPushToken !== 'string' || expoPushToken.trim().length === 0) {
    throw new ExpoNotificationsError(
      'ERR_NOTIFICATIONS_SERVER_ERROR',
      `Malformed Expo push token response: expected "{ data: { expoPushToken: string } }", received ${JSON.stringify(parsed)}`,
    )
  }

  return {
    type: 'expo',
    data: expoPushToken,
  }
}

function applyBehaviorToNative(behavior: NotificationBehavior): void {
  const legacyAlert = behavior.shouldShowAlert ?? false
  setForegroundBehavior({
    shouldShowBanner: behavior.shouldShowBanner ?? legacyAlert,
    shouldShowList: behavior.shouldShowList ?? legacyAlert,
    shouldPlaySound: behavior.shouldPlaySound,
    shouldSetBadge: behavior.shouldSetBadge,
  })
}

/**
 * Configures foreground notification presentation behavior, matching `expo-notifications`.
 */
export function setNotificationHandler(handler: NotificationHandler | null): void {
  handlerGeneration += 1
  const currentGeneration = handlerGeneration

  if (activeHandlerSubscription !== null) {
    activeHandlerSubscription.remove()
    activeHandlerSubscription = null
  }

  if (handler === null) {
    setForegroundBehavior({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    })
    return
  }

  // Evaluate once eagerly so the native delegate has the resolved foreground flags before the first push arrives.
  try {
    void Promise.resolve(handler.handleNotification(PROBE_NOTIFICATION))
      .then((behavior) => {
        if (currentGeneration !== handlerGeneration) return
        applyBehaviorToNative(behavior)
      })
      .catch(() => {
        // Ignore probe failures for handlers that inspect notification-specific payload fields.
      })
  } catch {
    // Ignore synchronous probe failures for handlers that inspect notification-specific payload fields.
  }

  activeHandlerSubscription = addCoreNotificationReceivedListener((notification) => {
    void Promise.resolve()
      .then(() => handler.handleNotification(notification))
      .then((behavior) => {
        if (currentGeneration !== handlerGeneration) return
        applyBehaviorToNative(behavior)
        handler.handleSuccess?.(notification.request.identifier)
      })
      .catch((error: unknown) => {
        if (currentGeneration !== handlerGeneration) return
        const err = error instanceof Error ? error : new Error(String(error))
        handler.handleError?.(notification.request.identifier, err)
      })
  })
}

export function expoImportanceToNative(importance: AndroidImportance): NotificationChannelImportance {
  switch (importance) {
    case AndroidImportance.NONE:
      return NotificationChannelImportance.NONE
    case AndroidImportance.MIN:
      return NotificationChannelImportance.MIN
    case AndroidImportance.LOW:
      return NotificationChannelImportance.LOW
    case AndroidImportance.DEFAULT:
      return NotificationChannelImportance.DEFAULT
    case AndroidImportance.HIGH:
      return NotificationChannelImportance.HIGH
    case AndroidImportance.MAX:
      return NotificationChannelImportance.MAX
    case AndroidImportance.UNSPECIFIED:
    case AndroidImportance.UNKNOWN:
    default:
      return NotificationChannelImportance.DEFAULT
  }
}

export function nativeImportanceToExpo(importance: number): AndroidImportance {
  switch (importance) {
    case NotificationChannelImportance.NONE:
      return AndroidImportance.NONE
    case NotificationChannelImportance.MIN:
      return AndroidImportance.MIN
    case NotificationChannelImportance.LOW:
      return AndroidImportance.LOW
    case NotificationChannelImportance.DEFAULT:
      return AndroidImportance.DEFAULT
    case NotificationChannelImportance.HIGH:
      return AndroidImportance.HIGH
    case NotificationChannelImportance.MAX:
      return AndroidImportance.MAX
    default:
      return importance < 0 ? AndroidImportance.UNSPECIFIED : AndroidImportance.UNKNOWN
  }
}

function mapChannelInfoToExpo(channel: NotificationChannelInfo): NotificationChannel {
  return {
    id: channel.id,
    name: channel.name || null,
    importance: nativeImportanceToExpo(channel.importance),
    bypassDnd: channel.bypassDnd,
    description: channel.description,
    groupId: channel.groupId,
    lightColor: channel.lightColor,
    lockscreenVisibility: channel.lockscreenVisibility as AndroidNotificationVisibility,
    showBadge: channel.showBadge,
    sound: channel.sound,
    vibrationPattern: channel.vibrationPattern,
    enableLights: channel.enableLights,
    enableVibrate: channel.enableVibrate,
  }
}

export async function setNotificationChannelAsync(
  channelId: string,
  channelInput: NotificationChannelInput,
): Promise<NotificationChannel | null> {
  const lightColor = normalizeHexColor(channelInput.lightColor)
  const enableVibrate =
    channelInput.enableVibrate ??
    (channelInput.vibrationPattern !== undefined && channelInput.vibrationPattern !== null
      ? channelInput.vibrationPattern.length > 0
      : true)

  await setCoreNotificationChannelAsync({
    id: channelId,
    name: channelInput.name,
    importance: expoImportanceToNative(channelInput.importance),
    description: channelInput.description ?? undefined,
    showBadge: channelInput.showBadge ?? true,
    enableVibrate,
    enableLights: channelInput.enableLights ?? Boolean(lightColor),
    lightColor,
    sound: channelInput.sound === undefined ? 'default' : channelInput.sound,
  })

  return getNotificationChannelAsync(channelId)
}

export function deleteNotificationChannelAsync(channelId: string): Promise<void> {
  return deleteCoreNotificationChannelAsync(channelId)
}

export async function getNotificationChannelsAsync(): Promise<NotificationChannel[]> {
  const channels = await getCoreNotificationChannelsAsync()
  return channels.map(mapChannelInfoToExpo)
}

export async function getNotificationChannelAsync(
  channelId: string,
): Promise<NotificationChannel | null> {
  const channels = await getNotificationChannelsAsync()
  return channels.find((channel) => channel.id === channelId) ?? null
}

function normalizeExpoResponse(response: NotificationResponse | null): NotificationResponse | null {
  if (response === null) return null
  const action =
    response.actionIdentifier === 'default' ||
    response.actionIdentifier === 'com.apple.UNNotificationDefaultActionIdentifier' ||
    response.actionIdentifier.length === 0
      ? DEFAULT_ACTION_IDENTIFIER
      : response.actionIdentifier
  return {
    ...response,
    actionIdentifier: action,
  }
}

export function addNotificationReceivedListener(
  listener: (notification: Notification) => void,
): EventSubscription {
  return addCoreNotificationReceivedListener(listener)
}

export function addNotificationResponseReceivedListener(
  listener: (response: NotificationResponse) => void,
): EventSubscription {
  return addCoreNotificationResponseReceivedListener((response) => {
    const normalized = normalizeExpoResponse(response)
    if (normalized !== null) {
      listener(normalized)
    }
  })
}

export function addPushTokenListener(
  listener: (token: DevicePushToken) => void,
): EventSubscription {
  return addDevicePushTokenListener(listener)
}

export function getLastNotificationResponse(): NotificationResponse | null {
  return normalizeExpoResponse(getCoreLastNotificationResponse())
}

export async function getLastNotificationResponseAsync(): Promise<NotificationResponse | null> {
  return getLastNotificationResponse()
}

export function clearLastNotificationResponse(): void {
  clearCoreLastNotificationResponse()
}

export async function clearLastNotificationResponseAsync(): Promise<void> {
  clearCoreLastNotificationResponse()
}

export interface ParsedScheduleTrigger {
  delaySeconds: number
  channelId?: string
}

/**
 * Parses any `expo-notifications` trigger input into a relative delay in seconds and optional channel ID.
 */
export function parseScheduleTrigger(
  trigger: NotificationTriggerInput,
  nowMs: number = Date.now(),
): ParsedScheduleTrigger {
  if (trigger === null || trigger === undefined) {
    return { delaySeconds: 0 }
  }

  if (trigger instanceof Date) {
    return { delaySeconds: Math.max(0, (trigger.getTime() - nowMs) / 1000) }
  }

  if (typeof trigger === 'number') {
    return { delaySeconds: Math.max(0, (trigger - nowMs) / 1000) }
  }

  const channelId = 'channelId' in trigger ? trigger.channelId : undefined

  if (!('type' in trigger)) {
    if ('seconds' in trigger && typeof trigger.seconds === 'number') {
      return { delaySeconds: Math.max(0, trigger.seconds), channelId }
    }
    return { delaySeconds: 0, channelId }
  }

  switch (trigger.type) {
    case SchedulableTriggerInputTypes.TIME_INTERVAL: {
      const seconds = Number.isFinite(trigger.seconds) ? Math.max(0, trigger.seconds) : 0
      return { delaySeconds: seconds, channelId }
    }
    case SchedulableTriggerInputTypes.DATE: {
      const targetMs = trigger.date instanceof Date ? trigger.date.getTime() : trigger.date
      return { delaySeconds: Math.max(0, (targetMs - nowMs) / 1000), channelId }
    }
    case SchedulableTriggerInputTypes.DAILY: {
      const now = new Date(nowMs)
      const target = new Date(nowMs)
      target.setHours(trigger.hour, trigger.minute, 0, 0)
      if (target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1)
      }
      return { delaySeconds: Math.max(0, (target.getTime() - nowMs) / 1000), channelId }
    }
    case SchedulableTriggerInputTypes.WEEKLY: {
      const now = new Date(nowMs)
      // Expo weekdays are 1 (Sunday) .. 7 (Saturday); JS Date.getDay() is 0 .. 6.
      const targetDayOfWeek = ((Math.trunc(trigger.weekday) - 1) % 7 + 7) % 7
      const target = new Date(nowMs)
      target.setHours(trigger.hour, trigger.minute, 0, 0)
      let deltaDays = (targetDayOfWeek - now.getDay() + 7) % 7
      if (deltaDays === 0 && target.getTime() <= now.getTime()) {
        deltaDays = 7
      }
      target.setDate(target.getDate() + deltaDays)
      return { delaySeconds: Math.max(0, (target.getTime() - nowMs) / 1000), channelId }
    }
    case SchedulableTriggerInputTypes.MONTHLY: {
      const now = new Date(nowMs)
      const target = new Date(now.getFullYear(), now.getMonth(), trigger.day, trigger.hour, trigger.minute, 0, 0)
      if (target.getTime() <= now.getTime()) {
        target.setMonth(target.getMonth() + 1)
      }
      return { delaySeconds: Math.max(0, (target.getTime() - nowMs) / 1000), channelId }
    }
    case SchedulableTriggerInputTypes.YEARLY: {
      const now = new Date(nowMs)
      const target = new Date(now.getFullYear(), trigger.month, trigger.day, trigger.hour, trigger.minute, 0, 0)
      if (target.getTime() <= now.getTime()) {
        target.setFullYear(target.getFullYear() + 1)
      }
      return { delaySeconds: Math.max(0, (target.getTime() - nowMs) / 1000), channelId }
    }
    case SchedulableTriggerInputTypes.CALENDAR: {
      if (typeof trigger.seconds === 'number' && Number.isFinite(trigger.seconds)) {
        return { delaySeconds: Math.max(0, trigger.seconds), channelId }
      }
      const now = new Date(nowMs)
      const year = trigger.year ?? now.getFullYear()
      // UNCalendarNotificationTrigger months are 1..12.
      const month = trigger.month !== undefined ? trigger.month - 1 : now.getMonth()
      const day = trigger.day ?? now.getDate()
      const hour = trigger.hour ?? now.getHours()
      const minute = trigger.minute ?? now.getMinutes()
      const second = trigger.second ?? 0
      const target = new Date(year, month, day, hour, minute, second, 0)
      if (target.getTime() <= nowMs && trigger.year === undefined) {
        if (trigger.month !== undefined) {
          target.setFullYear(target.getFullYear() + 1)
        } else if (trigger.day !== undefined) {
          target.setMonth(target.getMonth() + 1)
        } else {
          target.setDate(target.getDate() + 1)
        }
      }
      return { delaySeconds: Math.max(0, (target.getTime() - nowMs) / 1000), channelId }
    }
    default:
      return { delaySeconds: 0, channelId }
  }
}

export function scheduleNotificationAsync(request: NotificationRequestInput): Promise<string> {
  const { delaySeconds, channelId } = parseScheduleTrigger(request.trigger)
  const { content } = request
  return scheduleLocalNotification({
    id: request.identifier,
    title: content.title ?? '',
    body: content.body ?? '',
    data: content.data,
    channelId,
    delaySeconds,
    sound: content.sound !== false,
    badge: content.badge,
  })
}

export function cancelScheduledNotificationAsync(identifier: string): Promise<void> {
  return cancelScheduledNotification(identifier)
}

export function cancelAllScheduledNotificationsAsync(): Promise<void> {
  return cancelAllScheduledNotifications()
}

export function dismissAllNotificationsAsync(): Promise<void> {
  return dismissAllNotifications()
}

export function getBadgeCountAsync(): Promise<number> {
  return getCoreBadgeCountAsync()
}

export function setBadgeCountAsync(badgeCount: number): Promise<boolean> {
  return setCoreBadgeCountAsync(badgeCount)
}
