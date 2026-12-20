import { useCallback, useMemo, useState } from 'react'

import { useHydrated } from '@mrmeg/expo-ui/hooks'

import { Button, EmptyState, Icon, IconButton, notify, Skeleton, Text, type IconName } from '@mrmeg/web-ui'

import styles from './NotificationsPage.module.css'

interface NotificationItem {
  id: string
  icon: IconName
  title: string
  body: string
  timestamp: Date
  read: boolean
}

function hoursAgo(hours: number): Date {
  return new Date(Date.now() - hours * 60 * 60 * 1000)
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

function sampleNotifications(): NotificationItem[] {
  return [
    { id: '1', icon: 'message-circle', title: 'New comment', body: 'Alice replied to your post about the design system update.', timestamp: hoursAgo(0.5), read: false },
    { id: '2', icon: 'user-plus', title: 'Added to a project', body: 'Bob added you to the Mobile launch project.', timestamp: hoursAgo(2), read: false },
    { id: '3', icon: 'heart', title: 'Post liked', body: 'Carol liked your photo from the team offsite.', timestamp: hoursAgo(4), read: true },
    { id: '4', icon: 'bell', title: 'Reminder', body: 'Your weekly standup starts in 15 minutes.', timestamp: hoursAgo(6), read: true },
    { id: '5', icon: 'download', title: 'Export ready', body: 'Your CSV export has finished processing and is ready to download.', timestamp: hoursAgo(20), read: false },
    { id: '6', icon: 'check', title: 'Task completed', body: 'Dana marked "Update onboarding copy" as done.', timestamp: daysAgo(1), read: true },
    { id: '7', icon: 'shield', title: 'New sign-in', body: 'A new device signed in to your account from San Francisco.', timestamp: daysAgo(1), read: false },
    { id: '8', icon: 'mail', title: 'Message received', body: 'Dave sent you a direct message about the project deadline.', timestamp: daysAgo(3), read: true },
    { id: '9', icon: 'calendar', title: 'Event tomorrow', body: 'Team lunch is scheduled for noon.', timestamp: daysAgo(4), read: true },
    { id: '10', icon: 'git-pull-request', title: 'Pull request approved', body: 'Your pull request #142 was approved by two reviewers.', timestamp: daysAgo(5), read: true },
  ]
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function formatSectionTitle(date: Date, now: Date): string {
  if (isSameDay(date, now)) return 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (isSameDay(date, yesterday)) return 'Yesterday'
  return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
}

function formatRelativeTime(date: Date, now: Date): string {
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000)
  const diffMin = Math.floor(diffSec / 60)
  const diffHr = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHr / 24)
  if (diffSec < 60) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  if (diffHr < 24) return `${diffHr}h ago`
  if (diffDay < 7) return `${diffDay}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function NotificationsPage() {
  const hydrated = useHydrated()
  const [notifications, setNotifications] = useState<NotificationItem[]>(sampleNotifications)

  const handleMarkAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  const handlePress = useCallback((notification: NotificationItem) => {
    setNotifications(prev => prev.map(n => (n.id === notification.id ? { ...n, read: true } : n)))
    window.alert(notification.title)
  }, [])

  const handleRestore = useCallback((notification: NotificationItem) => {
    setNotifications(prev => (prev.some(n => n.id === notification.id) ? prev : [...prev, notification]))
  }, [])

  const handleArchive = useCallback((notification: NotificationItem) => {
    setNotifications(prev => prev.filter(n => n.id !== notification.id))
    notify({
      type: 'info',
      title: 'Notification archived',
      action: { label: 'Undo', onPress: () => handleRestore(notification) },
    })
  }, [handleRestore])

  const now = useMemo(() => (hydrated ? new Date() : null), [hydrated])

  const sections = useMemo(() => {
    if (!now) return []
    const sorted = [...notifications].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    const groups = new Map<string, NotificationItem[]>()
    for (const item of sorted) {
      const key = formatSectionTitle(item.timestamp, now)
      const list = groups.get(key)
      if (list) list.push(item)
      else groups.set(key, [item])
    }
    return Array.from(groups.entries()).map(([title, data]) => ({ title, data }))
  }, [notifications, now])

  if (!now) {
    return (
      <div className={styles.screen} data-testid="notifications-screen">
        <div className={styles.skeletonList} data-testid="notifications-skeleton">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className={styles.skeletonItem}>
              <Skeleton width={40} height={40} radius="full" />
              <div className={styles.skeletonText}>
                <Skeleton width="60%" height={14} />
                <Skeleton width="85%" height={12} />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className={styles.screen} data-testid="notifications-screen">
      {notifications.some(n => !n.read) && (
        <div className={styles.markAll}>
          <Button preset="ghost" size="sm" onClick={handleMarkAllRead}>
            Mark all as read
          </Button>
        </div>
      )}

      {sections.length === 0 ? (
        <EmptyState
          icon="bell-off"
          title="All caught up"
          description="New notifications will appear here."
        />
      ) : (
        <div data-testid="notifications-list">
          {sections.map(section => (
            <section key={section.title}>
              <div className={styles.sectionHeader}>
                <Text as="h2" semantic="eyebrow">{section.title}</Text>
              </div>
              <div role="list" className={styles.rows}>
                {section.data.map((item) => {
                  const time = formatRelativeTime(item.timestamp, now)
                  return (
                    <div key={item.id} role="listitem" className={styles.rowCell} data-testid={`notification-${item.id}`}>
                      <button
                        type="button"
                        className={styles.rowButton}
                        onClick={() => handlePress(item)}
                        aria-label={`${item.read ? '' : 'Unread. '}${item.title}. ${item.body}. ${time}`}
                      >
                        <span className={styles.media}>
                          <Icon name={item.icon} size={20} />
                        </span>
                        <span className={styles.content}>
                          <span className={styles.titleLine}>
                            <Text as="span" size="body" className={item.read ? styles.titleRead : styles.titleUnread}>
                              {item.title}
                            </Text>
                            <Text as="span" size="base" tone="dim" className={styles.time}>
                              {time}
                            </Text>
                          </span>
                          <Text as="span" size="base" tone="dim" className={styles.body}>
                            {item.body}
                          </Text>
                        </span>
                      </button>

                      <div className={styles.trailing}>
                        {!item.read && <span className={styles.unreadDot} aria-hidden />}
                        <IconButton
                          icon="archive"
                          size="sm"
                          label={`Archive ${item.title}`}
                          onClick={() => handleArchive(item)}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
