import { Notifications } from './specs/Notifications.nitro'
import type { NotificationsNativeDriver } from './types'

let overrideDriver: NotificationsNativeDriver | null = null
let cachedNativeDriver: NotificationsNativeDriver | null = null

/**
 * Returns the active native `Notifications` HybridObject instance, creating it lazily on first use.
 */
export function getNativeNotifications(): NotificationsNativeDriver {
  if (overrideDriver !== null) {
    return overrideDriver
  }
  if (cachedNativeDriver === null) {
    cachedNativeDriver = new Notifications()
  }
  return cachedNativeDriver
}

/**
 * Test seam: inject a mock native driver or pass `null` to restore the default native HybridObject.
 */
export function setNativeNotificationsDriver(driver: NotificationsNativeDriver | null): void {
  overrideDriver = driver
  if (driver === null) {
    cachedNativeDriver = null
  }
}
