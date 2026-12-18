/**
 * `/server-alpha/<example>`: one pattern from the catalog, picked by the route
 * param, as the Expo build's `ServerAlphaExampleScreen`. The Expo screen
 * fetches `/api/template/examples` after it mounts, because its static export
 * cannot serve a loader for a route with a param; this server renders every
 * request, so the catalog comes from the same loader as the overview and the
 * first HTML already carries the pattern.
 */
import { Link, useRouter } from '@tanstack/react-router'
import type { i18n as I18n } from 'i18next'
import { useTranslation } from 'react-i18next'

import { getAppName } from '@/client/lib/identity'

import { Button, EmptyState, ItemGroup, Page, PageHeader } from '~/kit'

import { InfoRow } from './InfoRow'
import type { ServerAlphaLoaderData } from './loader'
import { sourceLabel } from './ServerAlphaPage'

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
    <Page data-testid="server-alpha-example-page">
      <PageHeader
        back={(
          <Button asChild preset="link">
            <Link to="/server-alpha">{t('web.server-alpha.back')}</Link>
          </Button>
        )}
        title={title}
        description={t('web.server-alpha.exampleDescription')}
      />

      {!loaded.ok && (
        <EmptyState
          tone="error"
          icon="triangle-exclamation-point"
          title={t('web.server-alpha.catalogFailed')}
          description={t('web.server-alpha.requestFailedDescription', { message: loaded.message })}
          action={<Button preset="outline" onClick={() => void router.invalidate()}>{t('web.server-alpha.tryAgain')}</Button>}
        />
      )}

      {entry !== undefined
        ? (
            <>
              <ItemGroup title={t('web.server-alpha.pattern')} footer={t('web.server-alpha.expoPaths')}>
                <InfoRow label={t('web.server-alpha.route')} value={entry.route} code />
                <InfoRow label={t('web.server-alpha.loaderEndpoint')} value={entry.loaderPath ?? none} code={entry.loaderPath !== null} />
                <InfoRow label={t('web.server-alpha.apiEndpoint')} value={entry.apiPath ?? none} code={entry.apiPath !== null} />
                <InfoRow label={t('web.server-alpha.pattern')} value={entry.pattern} />
                <InfoRow label={t('web.server-alpha.useCase')} value={entry.useCase} />
              </ItemGroup>

              <ItemGroup title={t('web.server-alpha.codePointers')}>
                {entry.codePointers.map(pointer => (
                  <InfoRow key={pointer} label={t('web.server-alpha.file')} value={pointer} code />
                ))}
              </ItemGroup>
            </>
          )
        : loaded.ok && (
          <ItemGroup title={t('web.server-alpha.notFound')} data-testid="server-alpha-not-found">
            <InfoRow label={t('web.server-alpha.requested')} value={example} code />
          </ItemGroup>
        )}

      <ItemGroup title={t('web.server-alpha.dataSource')}>
        <InfoRow label={t('web.server-alpha.routeParam')} value={example === '' ? t('web.server-alpha.missing') : example} code />
        {loaded.ok && (
          <>
            <InfoRow label={t('web.server-alpha.loadedBy')} value={sourceLabel(t, loaded.source)} />
            <InfoRow label={t('web.server-alpha.servedAt')} value={loaded.catalog.status.servedAt} code />
            <InfoRow label={t('web.server-alpha.requestPath')} value={loaded.catalog.status.request.path ?? t('web.server-alpha.staticExport')} code />
            <InfoRow label={t('web.server-alpha.mode')} value={loaded.catalog.status.runtime.mode} />
          </>
        )}
        <InfoRow label={t('web.server-alpha.whyLoader')} value={t('web.server-alpha.whyLoaderValue')} />
      </ItemGroup>
    </Page>
  )
}
