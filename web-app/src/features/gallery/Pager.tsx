/**
 * Previous and next links at the bottom of a component's page
 * (`client/showcase/Pager.tsx`).
 */
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { cx, Icon } from '@mrmeg/web-ui'

import styles from './Pager.module.css'

export interface PagerLink {
  label: string
  href: string
}

export function Pager({
  previous,
  next,
  testID,
}: {
  previous?: PagerLink
  next?: PagerLink
  testID?: string
}) {
  const { t } = useTranslation()
  if (previous === undefined && next === undefined) return null

  return (
    <nav className={styles.pager} aria-label="Component pagination" data-testid={testID}>
      {previous !== undefined ? (
        <Link
          to={previous.href as never}
          replace
          aria-label={`${t('web.gallery.previous')}: ${previous.label}`}
          data-testid={testID !== undefined ? `${testID}-previous` : undefined}
          className={styles.link}
        >
          <Icon name="chevron-left" size={16} />
          <span className={styles.text}>
            <span className={styles.direction}>{t('web.gallery.previous')}</span>
            <span className={styles.label}>{previous.label}</span>
          </span>
        </Link>
      ) : (
        <div className={styles.placeholder} aria-hidden />
      )}
      {next !== undefined ? (
        <Link
          to={next.href as never}
          replace
          aria-label={`${t('web.gallery.next')}: ${next.label}`}
          data-testid={testID !== undefined ? `${testID}-next` : undefined}
          className={cx(styles.link, styles.linkNext)}
        >
          <span className={cx(styles.text, styles.textNext)}>
            <span className={styles.direction}>{t('web.gallery.next')}</span>
            <span className={styles.label}>{next.label}</span>
          </span>
          <Icon name="chevron-right" size={16} />
        </Link>
      ) : (
        <div className={styles.placeholder} aria-hidden />
      )}
    </nav>
  )
}
