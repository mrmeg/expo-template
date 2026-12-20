/**
 * `/server-alpha/<example>`: one pattern from the catalog, picked by the route
 * param, matching the Expo build's `ServerAlphaExampleScreen`: stack header,
 * full-width flat sections, and exact rows.
 */
import { useRouter } from '@tanstack/react-router'
import type { i18n as I18n } from 'i18next'
import { useTranslation } from 'react-i18next'

import { getAppName } from '@/client/lib/identity'

import { Button, EmptyState, ItemGroup, Text } from '@mrmeg/web-ui'

import { CATALOG_ENDPOINT } from './api'
import { InfoRow } from './InfoRow'
import type { ServerAlphaLoaderData } from './loader'
import styles from './ServerAlpha.module.css'

function findExample(loaded: ServerAlphaLoaderData | undefined, example: string) {
  return loaded?.ok === true ? loaded.catalog.examples.find(entry => entry.id === example) : undefined
}

/** The page's `<title>`: the pattern's label, once the catalog names it. */
export function serverAlphaExampleHead(i18n: I18n, loaded: ServerAlphaLoaderData | undefined, example: string) {
  const entry = findExample(loaded, example)
  const title = entry?.label ?? i18n.t(loaded?.ok === true ? 'web.server-alpha.unknownTitle' : 'web.server-alpha.exampleTitle')
  return {
    meta: [
      { title: `${title} · ${getAppName()}` },
      { name: 'description', content: i18n.t('web.server-alpha.exampleDescription') },
    ],
  }
}

export function ServerAlphaExamplePage({ loaded, example }: { loaded: ServerAlphaLoaderData; example: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const entry = findExample(loaded, example)
  const title = entry?.label ?? (loaded.ok ? t('web.server-alpha.unknownTitle') : t('web.server-alpha.exampleTitle'))
  const none = t('web.server-alpha.none')

  return (
    <div className={styles.screen} data-testid="server-alpha-example-page">
      <div className={styles.content}>
        <div className={styles.header}>
          <Text as="h2" semantic="heading" weight="bold" className={styles.title}>
            {title}
          </Text>
          <Text size="base" tone="dim">
            {t('web.server-alpha.exampleDescription')}
          </Text>
        </div>

        {!loaded.ok && (
          <div className={styles.failure} data-testid="server-alpha-example-error">
            <EmptyState
              tone="error"
              icon="triangle-exclamation-point"
              title={t('web.server-alpha.catalogFailed')}
              description={t('web.server-alpha.requestFailedDescription', { message: loaded.message })}
              action={<Button onClick={() => void router.invalidate()}>{t('web.server-alpha.tryAgain')}</Button>}
            />
          </div>
        )}

        {entry !== undefined
          ? (
              <>
                <ItemGroup title={t('web.server-alpha.pattern')}>
                  <InfoRow label={t('web.server-alpha.route')} value={entry.route} />
                  <InfoRow label={t('web.server-alpha.loaderEndpoint')} value={entry.loaderPath ?? none} />
                  <InfoRow label={t('web.server-alpha.apiEndpoint')} value={entry.apiPath ?? none} />
                  <InfoRow label={t('web.server-alpha.pattern')} value={entry.pattern} />
                  <InfoRow label={t('web.server-alpha.useCase')} value={entry.useCase} />
                </ItemGroup>

                <ItemGroup title={t('web.server-alpha.codePointers')}>
                  {entry.codePointers.map(pointer => (
                    <InfoRow key={pointer} label={t('web.server-alpha.file')} value={pointer} />
                  ))}
                </ItemGroup>
              </>
            )
          : loaded.ok && (
            <ItemGroup title={t('web.server-alpha.notFound')} data-testid="server-alpha-not-found">
              <InfoRow label={t('web.server-alpha.requested')} value={example} />
            </ItemGroup>
          )}

        <ItemGroup title={t('web.server-alpha.dataSource')}>
          <InfoRow label={t('web.server-alpha.routeParam')} value={example === '' ? t('web.server-alpha.missing') : example} />
          <InfoRow label={t('web.server-alpha.fetchedFrom')} value={CATALOG_ENDPOINT} />
          <InfoRow label={t('web.server-alpha.whyNotLoader')} value={t('web.server-alpha.whyNotLoaderValue')} />
          {loaded.ok && (
            <>
              <InfoRow label={t('web.server-alpha.servedAt')} value={loaded.catalog.status.servedAt} />
              <InfoRow label={t('web.server-alpha.requestPath')} value={loaded.catalog.status.request.path ?? t('web.server-alpha.noRequest')} />
              <InfoRow label={t('web.server-alpha.mode')} value={loaded.catalog.status.runtime.mode} />
            </>
          )}
        </ItemGroup>
      </div>
    </div>
  )
}
