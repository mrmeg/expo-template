import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { cx, Icon } from '@mrmeg/web-ui'

import styles from './Pager.module.css'

export interface PagerLink {
  label: string
  to: string
  params?: Record<string, string>
}

export interface PagerProps {
  previous?: PagerLink
  next?: PagerLink
  'data-testid'?: string
}

export function Pager({ previous, next, 'data-testid': testId }: PagerProps) {
  const { t } = useTranslation()
  if (!previous && !next) return null

  return (
    <nav className={styles.pager} aria-label="Pagination" data-testid={testId}>
      <div className={styles.slot}>
        {previous && (
          <Link
            to={previous.to}
            params={previous.params}
            replace
            className={styles.link}
            aria-label={`${t('web.blocks.previous')}: ${previous.label}`}
            data-testid={testId ? `${testId}-previous` : undefined}
          >
            <Icon name="chevron-left" size={16} className={styles.chevron} />
            <span className={styles.text}>
              <span className={styles.direction}>{t('web.blocks.previous')}</span>
              <span className={styles.label}>{previous.label}</span>
            </span>
          </Link>
        )}
      </div>
      <div className={styles.slot}>
        {next && (
          <Link
            to={next.to}
            params={next.params}
            replace
            className={cx(styles.link, styles.linkNext)}
            aria-label={`${t('web.blocks.next')}: ${next.label}`}
            data-testid={testId ? `${testId}-next` : undefined}
          >
            <span className={styles.text}>
              <span className={styles.direction}>{t('web.blocks.next')}</span>
              <span className={styles.label}>{next.label}</span>
            </span>
            <Icon name="chevron-right" size={16} className={styles.chevron} />
          </Link>
        )}
      </div>
    </nav>
  )
}
