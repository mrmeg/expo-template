/**
 * `/`: Explore, the web app's home. The Expo screen
 * (`app/(main)/(tabs)/index.tsx`) leads with a search field and then one
 * section per scale; this page lists what the web app has: the component
 * gallery and the demos with a web page (`explore.ts`).
 *
 * The query lives in the URL (`?q=`), so a search survives a reload and can
 * be shared, and the server draws the filtered list. Typing replaces the
 * history entry rather than adding one per key.
 */
import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Button,
  EmptyState,
  Icon,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  Page,
  PageHeader,
  Text,
  TextInput,
} from '~/kit'

import { BUILT_COMPONENT_COUNT, COMPONENT_COUNT, searchExplore, WEB_DEMOS, type ExploreHits, type WebDemo } from './explore'

export function ExplorePage({ query }: { query: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(query)
  // The status line speaks for a search the visitor typed, not for one the page opened with: that one is on screen.
  const [typed, setTyped] = useState(false)
  // The last query this page wrote to the URL. A URL that differs from it was changed from outside (back, forward, a link).
  const written = useRef(query)

  useEffect(() => {
    if (query === written.current) return
    written.current = query
    setDraft(query)
  }, [query])

  const change = (value: string) => {
    setDraft(value)
    setTyped(true)
    const q = value.trim() === '' ? undefined : value
    written.current = q ?? ''
    void navigate({ to: '/', search: q === undefined ? {} : { q }, replace: true, resetScroll: false })
  }

  const demoLabel = (demo: WebDemo) => t(`web.explore.demoLabels.${demo.id}`, { defaultValue: demo.label })
  const searching = draft.trim() !== ''
  const hits = searching ? searchExplore(draft, demoLabel) : undefined
  const hitCount = hits === undefined ? 0 : hits.components.length + hits.demos.length

  return (
    <Page data-testid="explore-page">
      <PageHeader title={t('web.nav.explore')} description={t('web.explore.description')} />

      <form role="search" onSubmit={event => event.preventDefault()}>
        <TextInput
          type="search"
          leftIcon="search"
          aria-label={t('web.explore.searchLabel')}
          placeholder={t('web.explore.searchPlaceholder')}
          value={draft}
          onChange={event => change(event.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          data-testid="explore-search"
        />
      </form>

      {/* What a search found, for a screen reader: the list itself changes silently. */}
      <p className="visually-hidden" role="status">
        {typed && searching ? (hitCount === 0 ? t('web.explore.noMatches') : t('web.explore.results', { count: hitCount })) : ''}
      </p>

      {hits === undefined
        ? <Directory demoLabel={demoLabel} />
        : <Results hits={hits} count={hitCount} query={draft.trim()} demoLabel={demoLabel} onClear={() => change('')} />}
    </Page>
  )
}

function Directory({ demoLabel }: { demoLabel: (demo: WebDemo) => string }) {
  const { t } = useTranslation()
  return (
    <>
      <ItemGroup>
        <Item asChild>
          <Link to="/components" data-testid="explore-components">
            <ItemMedia>
              <Icon name="layout-grid" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{t('web.explore.components')}</ItemTitle>
              <ItemDescription>
                {BUILT_COMPONENT_COUNT === COMPONENT_COUNT
                  ? t('web.explore.componentsAll', { count: COMPONENT_COUNT })
                  : t('web.explore.componentsDescription', { built: BUILT_COMPONENT_COUNT, count: COMPONENT_COUNT })}
              </ItemDescription>
            </ItemContent>
            <ItemChevron />
          </Link>
        </Item>
      </ItemGroup>

      <ItemGroup title={t('web.explore.demos')}>
        {WEB_DEMOS.map(demo => (
          <Item key={demo.id} asChild>
            <Link to={demo.to} data-testid={`explore-demo-${demo.id}`}>
              {demo.icon !== undefined && (
                <ItemMedia>
                  <Icon name={demo.icon} />
                </ItemMedia>
              )}
              <ItemContent>
                <ItemTitle>{demoLabel(demo)}</ItemTitle>
              </ItemContent>
              <ItemChevron />
            </Link>
          </Item>
        ))}
      </ItemGroup>
    </>
  )
}

function Results({
  hits,
  count,
  query,
  demoLabel,
  onClear,
}: {
  hits: ExploreHits
  count: number
  query: string
  demoLabel: (demo: WebDemo) => string
  onClear: () => void
}) {
  const { t } = useTranslation()
  if (count === 0) {
    return (
      <EmptyState
        icon="search"
        title={t('web.explore.noMatches')}
        description={t('web.explore.noMatchesDescription', { query })}
        action={<Button preset="outline" onClick={onClear}>{t('web.explore.clearSearch')}</Button>}
      />
    )
  }
  const kind = (label: string) => (
    <Text as="span" semantic="caption">
      {label}
    </Text>
  )
  return (
    <ItemGroup title={t('web.explore.results', { count })} data-testid="explore-results">
      {hits.components.map(component => (
        <Item key={`component:${component.id}`} asChild>
          <Link to="/components/$id" params={{ id: component.id }}>
            <ItemContent>
              <ItemTitle>{component.name}</ItemTitle>
              {component.purpose !== undefined && <ItemDescription>{component.purpose.useFor}</ItemDescription>}
            </ItemContent>
            <ItemActions>
              {kind(t('web.explore.kinds.component'))}
              <ItemChevron />
            </ItemActions>
          </Link>
        </Item>
      ))}
      {hits.demos.map(demo => (
        <Item key={`demo:${demo.id}`} asChild>
          <Link to={demo.to}>
            <ItemContent>
              <ItemTitle>{demoLabel(demo)}</ItemTitle>
            </ItemContent>
            <ItemActions>
              {kind(t('web.explore.kinds.demo'))}
              <ItemChevron />
            </ItemActions>
          </Link>
        </Item>
      ))}
    </ItemGroup>
  )
}
