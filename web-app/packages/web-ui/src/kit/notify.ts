/**
 * `notify`: the Expo kit's imperative toast API (`@mrmeg/expo-ui/state`), for
 * the DOM. One toast shows at a time; a new one replaces it. The shell draws
 * it (`<Notifications />`).
 *
 *   notify.success('Profile updated')
 *   notify({ type: 'error', title: 'Upload failed', action: { label: 'Try again', onPress: retry } })
 *   await notify.promise(save(), { loading: 'Saving…', success: 'Saved', error: "Couldn't save" })
 *
 * Write the title as the whole message; `messages` are a detail line under it.
 */
export type NotificationType = 'success' | 'error' | 'info' | 'warning'

export interface NotificationAlert {
  type: NotificationType
  title: string
  messages?: string[]
  /** ms before it dismisses itself; 0 keeps it until dismissed or replaced. @default 4000 */
  duration?: number
  loading?: boolean
  action?: { label: string; onPress: () => void }
}

export type NotifyOptions = Omit<NotificationAlert, 'type' | 'title'>

export interface NotificationState extends NotificationAlert {
  /** Changes with every toast, so a repeated message still announces and restarts its timer. */
  id: number
}

export const DEFAULT_NOTIFICATION_DURATION = 4000

let current: NotificationState | null = null
let sequence = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function hide(): void {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  if (current === null) return
  current = null
  emit()
}

function show(alert: NotificationAlert): void {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  sequence += 1
  current = { ...alert, id: sequence }
  const duration = alert.loading === true ? 0 : alert.duration ?? DEFAULT_NOTIFICATION_DURATION
  if (duration > 0) timer = setTimeout(hide, duration)
  emit()
}

const showType = (type: NotificationType) => (title: string, options?: NotifyOptions) => show({ type, title, ...options })

export const notify = Object.assign(show, {
  success: showType('success'),
  error: showType('error'),
  info: showType('info'),
  warning: showType('warning'),
  /** A persistent spinner toast: it stays until another replaces it or `notify.hide()` runs. */
  loading: (title: string, options?: NotifyOptions) => show({ type: 'info', title, loading: true, ...options }),
  /** Loading, then success or error. Returns the value and rethrows the error. */
  promise: async <T>(
    promise: Promise<T>,
    messages: { loading: string; success: string | ((value: T) => string); error: string | ((error: unknown) => string) },
  ): Promise<T> => {
    notify.loading(messages.loading)
    try {
      const value = await promise
      notify.success(typeof messages.success === 'function' ? messages.success(value) : messages.success)
      return value
    } catch (error) {
      notify.error(typeof messages.error === 'function' ? messages.error(error) : messages.error)
      throw error
    }
  },
  hide,
})

export function subscribeToNotification(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getNotification(): NotificationState | null {
  return current
}
