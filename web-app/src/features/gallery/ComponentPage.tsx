/** `/components/<id>`: what one component is for, how to import it, and its demo. */
import { Link } from '@tanstack/react-router'
import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, EmptyState, Page, PageHeader, Skeleton, Text } from '~/kit'

import styles from './ComponentPage.module.css'
import type { GalleryComponent } from './components'

export function ComponentPage({ component }: { component: GalleryComponent }) {
  const { t } = useTranslation()
  const { Demo, purpose } = component
  return (
    <Page>
      <PageHeader
        back={(
          <Button asChild preset="link">
            <Link to="/components">{t('web.gallery.back')}</Link>
          </Button>
        )}
        title={component.name}
        description={purpose?.useFor}
      />

      <dl className={styles.facts}>
        {purpose?.insteadOf !== undefined && (
          <div className={styles.fact}>
            <Text as="dt" semantic="eyebrow">
              {t('web.gallery.insteadOf')}
            </Text>
            <Text as="dd" size="base">
              {purpose.insteadOf}
            </Text>
          </div>
        )}
        {Demo !== undefined && (
          <div className={styles.fact}>
            <Text as="dt" semantic="eyebrow">
              {t('web.gallery.usage')}
            </Text>
            <Text as="dd" size="base" family="mono" className={styles.code}>
              {`import { ${component.name} } from '~/kit'`}
            </Text>
          </div>
        )}
      </dl>

      {Demo === undefined
        ? <EmptyState title={t('web.gallery.notBuilt')} description={t('web.gallery.notBuiltDescription')} />
        : (
            <Suspense fallback={<DemoSkeleton />}>
              <Demo />
            </Suspense>
          )}
    </Page>
  )
}

/** The shape of a demo: a heading and a row of specimens. */
function DemoSkeleton() {
  return (
    <div className={styles.skeleton}>
      <Skeleton width={160} height={24} />
      <Skeleton height={36} />
    </div>
  )
}
