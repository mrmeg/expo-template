/**
 * `/server-alpha`: the Expo build's server alpha demo
 * (`client/features/server-alpha/ServerAlphaDemoScreen.tsx`): stack header,
 * full-width flat sections, exact rows and copy, plus live API demo buttons.
 */
import { useMutation } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Button,
  EmptyState,
  Item,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Skeleton,
  Text,
} from '@mrmeg/web-ui'

import {
  CATALOG_ENDPOINT,
  ECHO_ENDPOINT,
  failureMessage,
  fetchJson,
  STATUS_ENDPOINT,
  type TemplateEchoResponse,
  type TemplateServerCatalog,
  type TemplateServerStatus,
} from './api'
import { InfoRow } from './InfoRow'
import type { ServerAlphaLoaderData } from './loader'
import styles from './ServerAlpha.module.css'

/** The three requests the page makes from the browser, named for the failure state. */
type ApiRequest = 'status' | 'catalog' | 'echo'

export function ServerAlphaPage({ loaded }: { loaded: ServerAlphaLoaderData }) {
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <div className={styles.screen} data-testid="server-alpha-page">
      <div className={styles.content}>
        <div className={styles.header}>
          <Text as="h2" semantic="heading" weight="bold" className={styles.title}>
            {t('web.server-alpha.heading')}
          </Text>
          <Text size="base" tone="dim">
            {t('web.server-alpha.description')}
          </Text>
        </div>

        {loaded.ok
          ? <Overview catalog={loaded.catalog} />
          : (
              <div className={styles.failure}>
                <EmptyState
                  tone="error"
                  icon="triangle-exclamation-point"
                  title={t('web.server-alpha.catalogFailed')}
                  description={t('web.server-alpha.requestFailedDescription', { message: loaded.message })}
                  action={<Button onClick={() => void router.invalidate()}>{t('web.server-alpha.tryAgain')}</Button>}
                />
              </div>
            )}
      </div>
    </div>
  )
}

function Overview({ catalog }: { catalog: TemplateServerCatalog }) {
  const { t } = useTranslation()
  const { status, examples } = catalog
  const [failure, setFailure] = useState<{ request: ApiRequest; message: string } | null>(null)
  const failed = (request: ApiRequest) => (error: Error) => setFailure({ request, message: failureMessage(error) })
  const succeeded = () => setFailure(null)

  const statusRequest = useMutation({
    mutationFn: () => fetchJson<TemplateServerStatus>(STATUS_ENDPOINT),
    onSuccess: succeeded,
    onError: failed('status'),
  })
  const catalogRequest = useMutation({
    mutationFn: () => fetchJson<TemplateServerCatalog>(CATALOG_ENDPOINT),
    onSuccess: succeeded,
    onError: failed('catalog'),
  })
  const echoRequest = useMutation({
    mutationFn: () =>
      fetchJson<TemplateEchoResponse>(ECHO_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ui-demo', exampleCount: examples.length, source: 'server-alpha-screen' }),
      }),
    onSuccess: succeeded,
    onError: failed('echo'),
  })
  const requests = { status: statusRequest, catalog: catalogRequest, echo: echoRequest }

  const label = (request: ApiRequest) => t(`web.server-alpha.requests.${request}`)
  const apiStatus = statusRequest.data
  const apiCatalog = catalogRequest.data
  const echoResult = echoRequest.data

  return (
    <>
      <ItemGroup title={t('web.server-alpha.overview')}>
        <InfoRow label={t('web.server-alpha.servedAt')} value={status.servedAt} />
        <InfoRow label={t('web.server-alpha.mode')} value={status.runtime.mode} />
        <InfoRow label={t('web.server-alpha.requestPath')} value={status.request.path ?? t('web.server-alpha.staticExport')} />
        <InfoRow label={t('web.server-alpha.runtimeOrigin')} value={status.runtime.origin ?? t('web.server-alpha.notProvided')} />
        <InfoRow label={t('web.server-alpha.environment')} value={status.runtime.environment ?? t('web.server-alpha.defaultEnvironment')} />
      </ItemGroup>

      <ItemGroup title={t('web.server-alpha.patterns')}>
        {examples.map(example => (
          <Item key={example.id} asChild>
            <Link to="/server-alpha/$example" params={{ example: example.id }} data-testid={`server-alpha-pattern-${example.id}`}>
              <ItemContent>
                <ItemTitle>{example.label}</ItemTitle>
                <ItemDescription>{example.pattern}</ItemDescription>
              </ItemContent>
              <ItemChevron />
            </Link>
          </Item>
        ))}
      </ItemGroup>

      <ItemGroup title={t('web.server-alpha.matchingRoutes')}>
        <InfoRow label={t('web.server-alpha.statusEndpoint')} value={STATUS_ENDPOINT} />
        <InfoRow label={t('web.server-alpha.catalogEndpoint')} value={CATALOG_ENDPOINT} />
        <InfoRow label={t('web.server-alpha.echoEndpoint')} value={ECHO_ENDPOINT} />
        <InfoRow label={t('web.server-alpha.middlewareHeader')} value="X-Expo-Router-Middleware: 1" />
        <InfoRow label={t('web.server-alpha.caching')} value="Cache-Control: no-store" />
      </ItemGroup>

      <div className={styles.actions}>
        <Button preset="outline" size="sm" leftIcon="refresh-cw" disabled={statusRequest.isPending} onClick={() => statusRequest.mutate()}>
          {statusRequest.isPending ? t('web.server-alpha.refreshing') : label('status')}
        </Button>
        <Button preset="outline" size="sm" leftIcon="list" disabled={catalogRequest.isPending} onClick={() => catalogRequest.mutate()}>
          {catalogRequest.isPending ? t('web.server-alpha.loading') : label('catalog')}
        </Button>
        <Button preset="outline" size="sm" leftIcon="send" disabled={echoRequest.isPending} onClick={() => echoRequest.mutate()}>
          {echoRequest.isPending ? t('web.server-alpha.posting') : label('echo')}
        </Button>
      </div>

      {failure !== null && (
        <div className={styles.failure} data-testid="server-alpha-request-error">
          <EmptyState
            tone="error"
            icon="triangle-exclamation-point"
            title={t('web.server-alpha.requestFailed', { request: label(failure.request) })}
            description={t('web.server-alpha.requestFailedDescription', { message: failure.message })}
            action={<Button onClick={() => requests[failure.request].mutate()}>{t('web.server-alpha.tryAgain')}</Button>}
          />
        </div>
      )}

      {(apiStatus !== undefined || apiCatalog !== undefined || echoResult !== undefined) && (
        <ItemGroup title={t('web.server-alpha.responses')} data-testid="server-alpha-responses">
          {apiStatus !== undefined && <InfoRow label={t('web.server-alpha.clientFetched')} value={apiStatus.servedAt} />}
          {apiCatalog !== undefined && (
            <InfoRow
              label={t('web.server-alpha.catalogFetched')}
              value={t('web.server-alpha.catalogFetchedValue', { count: apiCatalog.examples.length, at: apiCatalog.generatedAt })}
            />
          )}
          {echoResult !== undefined && (
            <InfoRow label={t('web.server-alpha.echoResponse')} value={`${echoResult.echoedAt}: ${JSON.stringify(echoResult.body)}`} />
          )}
        </ItemGroup>
      )}
    </>
  )
}

/** What a navigation shows while the loader fetches: the overview's shape. */
export function ServerAlphaPending() {
  return (
    <div className={styles.screen} aria-busy>
      <div className={styles.content}>
        <div className={styles.pending}>
          <Skeleton height={32} width="40%" />
          <Skeleton height={20} width="80%" />
        </div>
        <div className={styles.pending}>
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      </div>
    </div>
  )
}
