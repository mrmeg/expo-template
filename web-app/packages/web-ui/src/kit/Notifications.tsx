/**
 * Draws the toast `notify` shows. Mounted once, by the shell. It sits at the
 * bottom of the window, above the tab bar on a narrow screen
 * (`--tabbar-height`, set by the shell).
 */
import { useSyncExternalStore } from 'react'

import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import styles from './Notifications.module.css'
import { getNotification, notify, subscribeToNotification, type NotificationType } from './notify'
import { Spinner } from './Spinner'
import { TOAST_HOST } from './toastPress'

const ICONS: Record<NotificationType, IconName> = {
  success: 'circle-check-big',
  error: 'circle-exclamation-point',
  warning: 'triangle-exclamation-point',
  info: 'info',
}

export interface NotificationsProps {
  /** The name of the dismiss button. */
  dismissLabel?: string
}

export function Notifications({ dismissLabel = 'Dismiss' }: NotificationsProps) {
  const alert = useSyncExternalStore(subscribeToNotification, getNotification, () => null)

  return (
    // Always in the tree, so assistive tech is already listening when a toast arrives.
    <div className={styles.region} aria-live="polite" aria-atomic {...{ [TOAST_HOST]: '' }}>
      {alert !== null && (
        <div key={alert.id} className={styles.toast} role={alert.type === 'error' ? 'alert' : 'status'}>
          {alert.loading === true
            ? <Spinner size={18} className={styles.icon} />
            : <Icon name={ICONS[alert.type]} size={18} className={cx(styles.icon, styles[alert.type])} />}
          <div className={styles.text}>
            <p className={styles.title}>{alert.title}</p>
            {alert.messages?.map(message => (
              <p key={message} className={styles.message}>
                {message}
              </p>
            ))}
          </div>
          {alert.action !== undefined && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                alert.action?.onPress()
                notify.hide()
              }}
            >
              {alert.action.label}
            </button>
          )}
          {alert.loading !== true && (
            <button type="button" className={styles.dismiss} aria-label={dismissLabel} onClick={() => notify.hide()}>
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
