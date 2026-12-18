/**
 * `/server-alpha`: the Expo build's server alpha demo
 * (`client/features/server-alpha/ServerAlphaDemoScreen.tsx`) on this server.
 * The overview comes from the route's loader (`loader.ts`); the three buttons
 * call the matching API routes from the browser and show what came back.
 *
 * Two rows of the Expo screen are left out because this server does not do
 * what they state: it runs no Expo Router middleware, so no
 * `X-Expo-Router-Middleware` header, and it has no `/_expo/loaders/` endpoint
 * (the catalog still names them: it is the Expo build's).
 */
import { useMutation } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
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
  Page,
  PageHeader,
  Skeleton,
} from '~/kit'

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
import type { CatalogSource, ServerAlphaLoaderData } from './loader'
import styles from './ServerAlpha.module.css'

/** The three requests the page makes from the browser, named for the failure state. */
type ApiRequest = 'status' | 'catalog' | 'echo'

export function ServerAlphaPage({ loaded }: { loaded: ServerAlphaLoaderData }) {
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <Page data-testid="server-alpha-page">
      <PageHeader title={t('web.server-alpha.title')} description={t('web.server-alpha.description')} />
      {loaded.ok
        ? <Overview catalog={loaded.catalog} source={loaded.source} />
        : (
            <EmptyState
              tone="error"
              icon="triangle-exclamation-point"
              title={t('web.server-alpha.catalogFailed')}
              description={t('web.server-alpha.requestFailedDescription', { message: loaded.message })}
              action={<Button preset="outline" onClick={() => void router.invalidate()}>{t('web.server-alpha.tryAgain')}</Button>}
            />
          )}
    </Page>
  )
}

function Overview({ catalog, source }: { catalog: TemplateServerCatalog; source: CatalogSource }) {
  const { t } = useTranslation()
  const { status, examples } = catalog
  // The last request that failed, until it or another request succeeds.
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
        // The Expo screen's sample body, so both servers echo the same thing.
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
        <InfoRow label={t('web.server-alpha.servedAt')} value={status.servedAt} code />
        <InfoRow label={t('web.server-alpha.mode')} value={status.runtime.mode} />
        <InfoRow label={t('web.server-alpha.requestPath')} value={status.request.path ?? t('web.server-alpha.staticExport')} code />
        <InfoRow label={t('web.server-alpha.runtimeOrigin')} value={status.runtime.origin ?? t('web.server-alpha.notProvided')} />
        <InfoRow label={t('web.server-alpha.environment')} value={status.runtime.environment ?? t('web.server-alpha.defaultEnvironment')} />
        <InfoRow label={t('web.server-alpha.loadedBy')} value={sourceLabel(t, source)} />
      </ItemGroup>

      <ItemGroup title={t('web.server-alpha.patterns')} footer={t('web.server-alpha.expoPaths')}>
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
        <InfoRow label={t('web.server-alpha.statusEndpoint')} value={STATUS_ENDPOINT} code />
        <InfoRow label={t('web.server-alpha.catalogEndpoint')} value={CATALOG_ENDPOINT} code />
        <InfoRow label={t('web.server-alpha.echoEndpoint')} value={ECHO_ENDPOINT} code />
        <InfoRow label={t('web.server-alpha.caching')} value="Cache-Control: no-store" code />
      </ItemGroup>

      <div className={styles.actions}>
        <Button preset="outline" size="sm" leftIcon="refresh-cw" loading={statusRequest.isPending} onClick={() => statusRequest.mutate()}>
          {label('status')}
        </Button>
        <Button preset="outline" size="sm" leftIcon="list" loading={catalogRequest.isPending} onClick={() => catalogRequest.mutate()}>
          {label('catalog')}
        </Button>
        <Button preset="outline" size="sm" leftIcon="send" loading={echoRequest.isPending} onClick={() => echoRequest.mutate()}>
          {label('echo')}
        </Button>
      </div>

      {failure !== null && (
        <EmptyState
          tone="error"
          icon="triangle-exclamation-point"
          title={t('web.server-alpha.requestFailed', { request: label(failure.request) })}
          description={t('web.server-alpha.requestFailedDescription', { message: failure.message })}
          action={<Button preset="outline" onClick={() => requests[failure.request].mutate()}>{t('web.server-alpha.tryAgain')}</Button>}
        />
      )}

      {(apiStatus !== undefined || apiCatalog !== undefined || echoResult !== undefined) && (
        <ItemGroup title={t('web.server-alpha.responses')} data-testid="server-alpha-responses">
          {apiStatus !== undefined && <InfoRow label={t('web.server-alpha.clientFetched')} value={apiStatus.servedAt} code />}
          {apiCatalog !== undefined && (
            <InfoRow
              label={t('web.server-alpha.catalogFetched')}
              value={t('web.server-alpha.catalogFetchedValue', { count: apiCatalog.examples.length, at: apiCatalog.generatedAt })}
            />
          )}
          {echoResult !== undefined && (
            <InfoRow label={t('web.server-alpha.echoResponse')} value={`${echoResult.echoedAt}: ${JSON.stringify(echoResult.body)}`} code />
          )}
        </ItemGroup>
      )}
    </>
  )
}

export function sourceLabel(t: TFunction, source: CatalogSource): string {
  return source === 'in-process' ? t('web.server-alpha.sourceInProcess') : t('web.server-alpha.sourceApi', { endpoint: CATALOG_ENDPOINT })
}

/** What a navigation shows while the loader fetches: the overview's shape. */
export function ServerAlphaPending() {
  return (
    <Page aria-busy>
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
    </Page>
  )
}
