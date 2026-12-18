/**
 * The frame around every page: a rail on a wide screen, a tab bar on a narrow
 * one, both drawing the same four destinations. CSS picks which shows
 * (`Shell.module.css`), so the server needs no viewport hint and nothing moves
 * at hydration.
 *
 * The browser scrolls the page. The rail is `position: sticky` at the window's
 * height and the tab bar is `position: fixed`; `--tabbar-height` tells the
 * rest of the app how much of the window's bottom the bar covers.
 */
import { Link, useLocation } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { navRailCookieString } from '@/shared/ssrNavRail'

import { cx, Icon, IconButton, Notifications } from '~/kit'
import { AlertHost } from '~/kit/Alert'
import { TooltipProvider } from '~/kit/Tooltip'
import { Route as RootRoute } from '~/routes/__root'

import { destinationFor, DESTINATIONS } from './destinations'
import styles from './Shell.module.css'

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { hints } = RootRoute.useRouteContext()
  const [collapsed, setCollapsed] = useState(hints.railCollapsed)
  const active = destinationFor(useLocation({ select: location => location.pathname }))

  function toggleRail(): void {
    const next = !collapsed
    setCollapsed(next)
    // The next request draws the rail as it was left.
    document.cookie = navRailCookieString(next)
    if (next) document.documentElement.dataset.rail = 'collapsed'
    else delete document.documentElement.dataset.rail
  }

  return (
    <div className={cx(styles.shell, collapsed && styles.collapsed)}>
      <a href="#content" className={styles.skip}>
        {t('web.nav.skip')}
      </a>

      <nav className={styles.rail} aria-label={t('web.nav.primary')}>
        <div className={styles.railHeader}>
          <Link to="/" className={styles.wordmark}>
            <span className={styles.dot} aria-hidden />
            <span className={styles.wordmarkText}>@mrmeg/expo-ui</span>
          </Link>
          <IconButton
            icon="panel-left"
            label={collapsed ? t('web.nav.expand') : t('web.nav.collapse')}
            aria-expanded={!collapsed}
            onClick={toggleRail}
          />
        </div>
        <ul role="list" className={styles.railList}>
          {DESTINATIONS.map(destination => (
            <li key={destination.to}>
              <Link
                to={destination.to}
                className={cx(styles.railLink, destination === active && styles.active)}
                aria-current={destination === active ? 'page' : undefined}
                // Collapsed, the label is hidden: the link still needs its name.
                aria-label={collapsed ? t(`web.nav.${destination.label}`) : undefined}
                title={collapsed ? t(`web.nav.${destination.label}`) : undefined}
              >
                <Icon name={destination.icon} size={18} />
                <span className={styles.railLabel}>{t(`web.nav.${destination.label}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <main id="content" className={styles.main} tabIndex={-1}>
        <TooltipProvider>{children}</TooltipProvider>
      </main>

      <nav className={styles.tabbar} aria-label={t('web.nav.primary')}>
        {DESTINATIONS.map(destination => (
          <Link
            key={destination.to}
            to={destination.to}
            className={cx(styles.tab, destination === active && styles.active)}
            aria-current={destination === active ? 'page' : undefined}
          >
            <Icon name={destination.icon} size={22} />
            <span className={styles.tabLabel}>{t(`web.nav.${destination.label}`)}</span>
          </Link>
        ))}
      </nav>

      <Notifications dismissLabel={t('web.notification.dismiss')} />
      <AlertHost />
    </div>
  )
}
