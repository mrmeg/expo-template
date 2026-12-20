import type {
  DevicePushToken,
  Notification,
  NotificationChannelInfo,
  NotificationContent,
  NotificationRequest,
  NotificationResponse,
} from './types'

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function normalizeContent(raw: unknown): NotificationContent {
  const obj = asRecord(raw)
  const rawData = asRecord(obj?.data)
  return {
    title: asNullableString(obj?.title),
    subtitle: asNullableString(obj?.subtitle),
    body: asNullableString(obj?.body),
    data: rawData ?? {},
    badge: asNullableNumber(obj?.badge),
    sound: asNullableString(obj?.sound),
    categoryIdentifier: asNullableString(obj?.categoryIdentifier),
    threadIdentifier: asNullableString(obj?.threadIdentifier),
  }
}

function normalizeRequest(raw: unknown): NotificationRequest {
  const obj = asRecord(raw)
  return {
    identifier: typeof obj?.identifier === 'string' ? obj.identifier : '',
    content: normalizeContent(obj?.content),
    trigger: asRecord(obj?.trigger),
  }
}

export function normalizeNotification(raw: unknown): Notification | null {
  const obj = asRecord(raw)
  if (obj === null) return null
  const date = typeof obj.date === 'number' && Number.isFinite(obj.date) ? obj.date : Date.now()
  return {
    date,
    request: normalizeRequest(obj.request),
  }
}

export function parseNotificationJson(json: string): Notification | null {
  if (!json) return null
  try {
    return normalizeNotification(JSON.parse(json))
  } catch {
    return null
  }
}

export function parseNotificationResponseJson(json: string | undefined | null): NotificationResponse | null {
  if (!json) return null
  try {
    const obj = asRecord(JSON.parse(json))
    if (obj === null) return null
    const notification = normalizeNotification(obj.notification)
    if (notification === null) return null
    const actionIdentifier =
      typeof obj.actionIdentifier === 'string' && obj.actionIdentifier.length > 0
        ? obj.actionIdentifier
        : 'default'
    const response: NotificationResponse = {
      notification,
      actionIdentifier,
    }
    if (typeof obj.userText === 'string') {
      response.userText = obj.userText
    }
    return response
  } catch {
    return null
  }
}

export function parseDevicePushTokenJson(json: string): DevicePushToken | null {
  if (!json) return null
  try {
    const obj = asRecord(JSON.parse(json))
    if (obj === null) return null
    const type = obj.type
    const data = obj.data
    if ((type === 'ios' || type === 'android') && typeof data === 'string' && data.length > 0) {
      return { type, data }
    }
    return null
  } catch {
    return null
  }
}

export function parseNotificationChannelsJson(json: string): NotificationChannelInfo[] {
  if (!json) return []
  try {
    const parsed: unknown = JSON.parse(json)
    if (!Array.isArray(parsed)) return []
    const channels: NotificationChannelInfo[] = []
    for (const item of parsed) {
      const obj = asRecord(item)
      if (obj === null || typeof obj.id !== 'string') continue
      const sound =
        obj.sound === 'default' || obj.sound === 'custom'
          ? obj.sound
          : null
      const vibrationPattern = Array.isArray(obj.vibrationPattern)
        ? obj.vibrationPattern.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        : null
      channels.push({
        id: obj.id,
        name: typeof obj.name === 'string' ? obj.name : '',
        importance: typeof obj.importance === 'number' && Number.isFinite(obj.importance) ? obj.importance : 3,
        description: asNullableString(obj.description),
        showBadge: typeof obj.showBadge === 'boolean' ? obj.showBadge : true,
        enableVibrate: typeof obj.enableVibrate === 'boolean' ? obj.enableVibrate : false,
        enableLights: typeof obj.enableLights === 'boolean' ? obj.enableLights : false,
        lightColor: typeof obj.lightColor === 'string' ? obj.lightColor : '#00000000',
        sound,
        bypassDnd: typeof obj.bypassDnd === 'boolean' ? obj.bypassDnd : false,
        lockscreenVisibility:
          typeof obj.lockscreenVisibility === 'number' && Number.isFinite(obj.lockscreenVisibility)
            ? obj.lockscreenVisibility
            : 0,
        vibrationPattern,
        groupId: asNullableString(obj.groupId),
      })
    }
    return channels
  } catch {
    return []
  }
}

export function normalizeHexColor(color: string | undefined): string | undefined {
  if (color === undefined) return undefined
  const trimmed = color.trim()
  if (!trimmed) return undefined
  // Expand #RGB to #RRGGBB so Android Color.parseColor always accepts it.
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1]!
    const g = trimmed[2]!
    const b = trimmed[3]!
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return trimmed
}

export function generateUuidV4(): string {
  const cryptoObj = (globalThis as Record<string, unknown>).crypto as
    | { randomUUID?: () => string; getRandomValues?: (arr: Uint8Array) => Uint8Array }
    | undefined
  if (typeof cryptoObj?.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (typeof cryptoObj?.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
