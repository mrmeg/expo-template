/**
 * Web navigation shell, ported from Expo's `WebNavShell.tsx`,
 * `WebMainLayout.tsx`, `TabLayoutWeb.tsx`, and `webPageScroll.ts`.
 *
 * - Above `SCREEN_SIZES.SMALL` (768px): docks a persistent 248px left rail
 *   beside the content pane, with a collapse toggle in its header. Collapsing
 *   swaps in the 53px sticky top bar whose button docks the rail again,
 *   persisted in the `nav-rail-collapsed` cookie (`shared/ssrNavRail.ts`).
 * - At or below 768px: renders the 53px sticky top bar (menu button +
 *   wordmark) that opens the same navigation content in a left modal overlay
 *   `Drawer`.
 * - Breakpoint is SSR-aware via the `mrmeg-vw` cookie (`shared/ssrViewport.ts`)
 *   and `useViewport()`, so server HTML and first client render agree.
 * - Sticky stack headers follow `WebMainLayout.tsx`'s header policy and slide
 *   away with the top bar on scroll down via `useWebPageScroll`.
 */
import { useLocation } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { navRailCookieString } from '@/shared/ssrNavRail'

import { AlertHost, Drawer, Icon, Notifications, TooltipProvider } from '@mrmeg/web-ui'
import { Route as RootRoute } from '~/routes/__root'

import { stackHeaderTitleFor } from './destinations'
import { DrawerNavContent } from './DrawerNavContent'
import styles from './Shell.module.css'
import { StackHeader } from './StackHeader'
import { useViewport } from '@mrmeg/web-ui/ssr'
import { useWebPageScroll } from '@mrmeg/web-ui/ssr/pageScroll'

/** Rail width, matching Expo's `WEB_NAV_RAIL_WIDTH`. */
export const WEB_NAV_RAIL_WIDTH = 248

/** Top bar height: 8px * 2 + 36px button + 1px border, matching `WEB_TOP_BAR_HEIGHT`. */
export const WEB_TOP_BAR_HEIGHT = 53

/** Test IDs matching Expo's `WEB_NAV_TEST_IDS`. */
export const WEB_NAV_TEST_IDS = {
  overlayShell: 'web-nav-shell-overlay',
  collapsedShell: 'web-nav-shell-collapsed',
  railShell: 'web-nav-shell-rail',
  rail: 'web-nav-rail',
  topBar: 'web-nav-top-bar',
  pane: 'web-nav-pane',
} as const

function Wordmark() {
  return (
    <div className={styles.wordmark}>
      <span className={styles.wordmarkDot} aria-hidden />
      <span className={styles.wordmarkText}>@mrmeg/expo-ui</span>
    </div>
  )
}

function TopBar({
  onOpen,
  icon,
  label,
  testID,
}: {
  onOpen: () => void
  icon: 'menu' | 'panel-left'
  label: string
  testID: string
}) {
  return (
    <div
      className={styles.topBar}
      data-chrome="top-bar"
      data-testid={WEB_NAV_TEST_IDS.topBar}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={label}
        data-testid={testID}
        className={styles.menuButton}
      >
        <Icon name={icon} size={18} />
      </button>
      <Wordmark />
    </div>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { hints } = RootRoute.useRouteContext()
  const { isSmallScreen, isLargeScreen } = useViewport()
  const canDock = !isSmallScreen
  const pathname = useLocation({ select: location => location.pathname })

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [railCollapsed, setRailCollapsed] = useState(hints.railCollapsed)

  // Close the overlay drawer on route change during render (no extra effect paint).
  const [drawerPathname, setDrawerPathname] = useState(pathname)
  if (drawerPathname !== pathname) {
    setDrawerPathname(pathname)
    setDrawerOpen(false)
  }

  function setRailCollapsedPersisted(collapsed: boolean): void {
    setRailCollapsed(collapsed)
    document.cookie = navRailCookieString(collapsed)
    if (collapsed) document.documentElement.dataset.rail = 'collapsed'
    else delete document.documentElement.dataset.rail
  }

  useWebPageScroll({
    autoHideTopBar: true,
    pinned: drawerOpen,
    revealZone: WEB_TOP_BAR_HEIGHT,
  })

  const stackTitle = stackHeaderTitleFor(pathname, isLargeScreen)
  // `LooksPage` and `LookDetailPage` render their own `kit/StackHeader`.
  const pageOwnsStackHeader =
    pathname === '/looks'
    || pathname === '/looks/'
    || (/^\/looks\/[^/]+$/.test(pathname) && pathname !== '/looks/themed-showcase' && pathname !== '/looks/surface-lab')

  const paneContent = (
    <main id="content" className={styles.pane} data-testid={WEB_NAV_TEST_IDS.pane} tabIndex={-1}>
      {stackTitle !== null && !pageOwnsStackHeader && <StackHeader title={stackTitle} />}
      <TooltipProvider>{children}</TooltipProvider>
    </main>
  )

  const hosts = (
    <>
      <Notifications dismissLabel={t('web.notification.dismiss')} />
      <AlertHost />
    </>
  )

  if (canDock && railCollapsed) {
    return (
      <div
        className={styles.collapsedShell}
        data-shell-mode="collapsed"
        data-testid={WEB_NAV_TEST_IDS.collapsedShell}
      >
        <a href="#content" className={styles.skip}>
          {t('web.nav.skip')}
        </a>
        <TopBar
          onOpen={() => setRailCollapsedPersisted(false)}
          icon="panel-left"
          label={t('web.nav.expand')}
          testID="web-nav-rail-open"
        />
        {paneContent}
        {hosts}
      </div>
    )
  }

  if (canDock) {
    return (
      <div
        className={styles.railShell}
        data-shell-mode="rail"
        data-testid={WEB_NAV_TEST_IDS.railShell}
      >
        <a href="#content" className={styles.skip}>
          {t('web.nav.skip')}
        </a>
        <aside
          aria-label={t('web.nav.primary')}
          className={styles.rail}
          data-testid={WEB_NAV_TEST_IDS.rail}
        >
          <DrawerNavContent
            onToggleSidebar={() => setRailCollapsedPersisted(true)}
            toggleSidebarLabel={t('web.nav.collapse')}
          />
        </aside>
        {paneContent}
        {hosts}
      </div>
    )
  }

  return (
    <div
      className={styles.overlayShell}
      data-shell-mode="overlay"
      data-testid={WEB_NAV_TEST_IDS.overlayShell}
    >
      <a href="#content" className={styles.skip}>
        {t('web.nav.skip')}
      </a>
      <TopBar
        onOpen={() => setDrawerOpen(true)}
        icon="menu"
        label={t('web.nav.openNavigation')}
        testID="web-nav-menu-button"
      />
      {paneContent}
      <Drawer
        variant="overlay"
        side="left"
        width={WEB_NAV_RAIL_WIDTH}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      >
        <Drawer.Content
          className={styles.overlayDrawerContent}
          aria-describedby={undefined}
          data-testid="web-nav-overlay"
        >
          <Drawer.Title className="visually-hidden">{t('web.nav.primary')}</Drawer.Title>
          <DrawerNavContent onNavigate={() => setDrawerOpen(false)} />
        </Drawer.Content>
      </Drawer>
      {hosts}
    </div>
  )
}
