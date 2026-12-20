/**
 * Navigation drawer content — shared by the desktop docked rail and the phone
 * overlay drawer, matching `client/features/navigation/DrawerNavContent.tsx`.
 *
 * Structure:
 * - Header: wordmark (`@mrmeg/expo-ui` with accent dot) + optional sidebar toggle
 * - Search link (`Search…` -> `/`)
 * - "Library" group: Overview, Components 46, Blocks 6, Templates 17, Looks 5
 * - Page-contextual section:
 *   - `/components`: Categories (`All 46`, `Form 13`, …)
 *   - `/components/<id>`: All components grouped by category
 *   - `/blocks/<id>`: All blocks
 * - "App" group: Media, Profile, Settings
 * - Footer: "Theme: System (light)" + theme toggle button
 */
import { Link, useLocation } from '@tanstack/react-router'
import { Fragment, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ALL_CATEGORIES,
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_LABELS,
  WEB_SHOWCASE_ROUTES as SHOWCASE_ROUTES,
  countByCategory,
  groupComponentsByCategory,
  webBlockDetailRoute as blockDetailRoute,
  webComponentDetailRoute as componentDetailRoute,
} from '@/client/logic/showcase/filters'
import { BLOCKS, COMPONENTS } from '@/client/showcase/registry'
import { cx, Icon } from '@mrmeg/web-ui'

import { APP_DESTINATIONS, LIBRARY_DESTINATIONS } from './destinations'
import styles from './Shell.module.css'
import { toggleThemePreference, useResolvedScheme, useThemePreference } from '@mrmeg/web-ui/ssr'

export interface DrawerNavContentProps {
  /** Called after any nav link is activated (overlay drawer uses this to close). */
  onNavigate?: () => void
  /** Renders the collapse sidebar toggle beside the wordmark (rail mode only). */
  onToggleSidebar?: () => void
  toggleSidebarLabel?: string
}

interface DrawerNavItemProps {
  label: string
  to: string
  search?: Record<string, string>
  active: boolean
  count?: number
  testID: string
  onNavigate?: () => void
  sibling?: boolean
}

function DrawerNavItem({
  label,
  to,
  search,
  active,
  count,
  testID,
  onNavigate,
  sibling = false,
}: DrawerNavItemProps) {
  const ref = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    if (!sibling || !active) return
    ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [sibling, active])

  return (
    <Link
      ref={ref}
      to={to as never}
      search={search as never}
      replace={sibling}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      data-testid={testID}
      className={cx(styles.navItem, active && styles.navItemActive)}
    >
      <span className={cx(styles.navItemLabel, active && styles.navItemLabelActive)}>
        {label}
      </span>
      {typeof count === 'number' && (
        <span className={styles.navItemCount}>{count}</span>
      )}
    </Link>
  )
}

export function DrawerNavContent({
  onNavigate,
  onToggleSidebar,
  toggleSidebarLabel,
}: DrawerNavContentProps) {
  const { t } = useTranslation()
  const pathname = useLocation({ select: location => location.pathname })
  const categoryParam = useLocation({
    select: (location) => {
      const search = location.search as Record<string, unknown> | undefined
      return typeof search?.category === 'string' && search.category.length > 0
        ? search.category
        : ALL_CATEGORIES
    },
  })

  const currentTheme = useThemePreference()
  const resolvedScheme = useResolvedScheme() ?? 'light'

  const normalizedPath = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  const onComponentsGallery = normalizedPath === '/components' || normalizedPath.startsWith('/components/')
  const componentPageId = /^\/components\/([^/]+)/.exec(normalizedPath)?.[1]
  const blockPageId = /^\/blocks\/([^/]+)/.exec(normalizedPath)?.[1]

  const categoryCounts = countByCategory(COMPONENTS, COMPONENT_CATEGORIES)

  const themeValue =
    currentTheme === 'system'
      ? t('web.nav.themeSystem', { scheme: resolvedScheme })
      : resolvedScheme === 'dark'
        ? t('web.nav.themeDark')
        : t('web.nav.themeLight')

  return (
    <div className={styles.drawerRoot} data-testid="drawer-nav-content">
      <div className={styles.drawerScroll}>
        <div className={styles.drawerHeader}>
          <Link
            to="/"
            onClick={onNavigate}
            className={styles.drawerWordmark}
            data-testid="drawer-wordmark"
          >
            <span className={styles.wordmarkDot} aria-hidden />
            <span className={styles.wordmarkText}>@mrmeg/expo-ui</span>
          </Link>
          {onToggleSidebar !== undefined && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={toggleSidebarLabel ?? t('web.nav.collapse')}
              data-testid="drawer-sidebar-toggle"
              className={styles.sidebarToggle}
            >
              <Icon name="panel-left" size={18} />
            </button>
          )}
        </div>

        <Link
          to="/"
          onClick={onNavigate}
          aria-label={t('web.nav.searchAriaLabel')}
          data-testid="drawer-search"
          className={styles.drawerSearch}
        >
          <span className={styles.drawerSearchText}>{t('web.nav.searchPlaceholder')}</span>
        </Link>

        <p className={styles.sectionTitle}>{t('web.nav.library')}</p>
        <div className={styles.navGroup}>
          {LIBRARY_DESTINATIONS.map((item) => {
            const active =
              item.to === '/'
                ? normalizedPath === '/'
                : normalizedPath === item.to || normalizedPath.startsWith(`${item.to}/`)
            return (
              <DrawerNavItem
                key={item.id}
                label={t(`web.nav.${item.labelKey}`)}
                to={item.to}
                active={active}
                count={item.count}
                testID={item.testID}
                onNavigate={onNavigate}
              />
            )
          })}
        </div>

        {componentPageId !== undefined &&
          groupComponentsByCategory(COMPONENTS).map(group => (
            <Fragment key={group.category}>
              <p className={styles.sectionTitle}>{COMPONENT_CATEGORY_LABELS[group.category]}</p>
              <div className={styles.navGroup} data-testid={`drawer-components-${group.category}`}>
                {group.entries.map(entry => (
                  <DrawerNavItem
                    key={entry.id}
                    label={entry.id}
                    to={componentDetailRoute(entry.id)}
                    active={entry.id === decodeURIComponent(componentPageId)}
                    testID={`drawer-component-${entry.id}`}
                    onNavigate={onNavigate}
                    sibling
                  />
                ))}
              </div>
            </Fragment>
          ))}

        {blockPageId !== undefined && (
          <>
            <p className={styles.sectionTitle}>{t('web.nav.allBlocks')}</p>
            <div className={styles.navGroup} data-testid="drawer-block-nav">
              {BLOCKS.map(block => (
                <DrawerNavItem
                  key={block.id}
                  label={block.label}
                  to={blockDetailRoute(block.id)}
                  active={block.id === decodeURIComponent(blockPageId)}
                  testID={`drawer-block-${block.id}`}
                  onNavigate={onNavigate}
                  sibling
                />
              ))}
            </div>
          </>
        )}

        {onComponentsGallery && componentPageId === undefined && (
          <>
            <p className={styles.sectionTitle}>{t('web.nav.categories')}</p>
            <div className={styles.navGroup} data-testid="drawer-category-nav">
              <DrawerNavItem
                label={t('web.nav.all')}
                to={SHOWCASE_ROUTES.components}
                search={{ category: ALL_CATEGORIES }}
                active={categoryParam === ALL_CATEGORIES}
                count={COMPONENTS.length}
                testID="drawer-category-all"
                onNavigate={onNavigate}
              />
              {COMPONENT_CATEGORIES.map(category => (
                <DrawerNavItem
                  key={category}
                  label={COMPONENT_CATEGORY_LABELS[category]}
                  to={SHOWCASE_ROUTES.components}
                  search={{ category }}
                  active={categoryParam === category}
                  count={categoryCounts[category]}
                  testID={`drawer-category-${category}`}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </>
        )}

        <p className={styles.sectionTitle}>{t('web.nav.app')}</p>
        <div className={styles.navGroup}>
          {APP_DESTINATIONS.map(destination => (
            <DrawerNavItem
              key={destination.to}
              label={t(`web.nav.${destination.label}`)}
              to={destination.to}
              active={normalizedPath === destination.to || normalizedPath.startsWith(`${destination.to}/`)}
              testID={`drawer-nav-${destination.label}`}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </div>

      <div className={styles.drawerFooter}>
        <span className={styles.footerLabel}>{t('web.nav.themeLabel', { value: themeValue })}</span>
        <button
          type="button"
          onClick={toggleThemePreference}
          aria-label={t('web.nav.toggleTheme')}
          data-testid="drawer-theme-toggle"
          className={styles.footerButton}
        >
          <Icon name={resolvedScheme === 'dark' ? 'moon' : 'sun'} size={15} />
        </button>
      </div>
    </div>
  )
}
