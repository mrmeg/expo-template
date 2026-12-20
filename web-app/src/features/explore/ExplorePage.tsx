/**
 * `/`: Overview (Explore), the three-scale home ported from Expo's
 * `app/(main)/(tabs)/index.tsx`.
 *
 * Structure:
 * 1. Full-width "Search the library…" field (filters across components, blocks,
 *    templates, looks, and tools; typing replaces the scale sections with
 *    results, clearing restores them).
 * 2. Components horizontal rail (8 live preview cards) with "46 →".
 * 3. Blocks spotlight (`stat-row` with recipe) with "6 →".
 * 4. Templates preview rows (first 4 screen templates) with "17 →".
 * 5. Looks horizontal rail (5 swatch cards) with "5 →".
 * 6. Demos & tools flat rows (all 7 demos).
 */
import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  EXPLORE_BLOCK_SPOTLIGHT_ID,
  EXPLORE_RAIL_IDS,
  EXPLORE_TEMPLATE_PREVIEW_COUNT,
  WEB_SHOWCASE_ROUTES as SHOWCASE_ROUTES,
  pickComponents,
  pickSpotlightBlock,
  searchRegistries,
  toWebRoute,
  webComponentDetailRoute as componentDetailRoute,
  webLookRoute as lookRoute,
  type SearchHit,
} from '@/client/logic/showcase/filters'
import { DEMO_LOOKS, type DemoLook } from '@/client/showcase/looks'
import {
  BLOCKS,
  COMPONENTS,
  DEMOS,
  SCREEN_TEMPLATES,
  type ComponentEntry,
} from '@/client/showcase/registry'

import { renderCardPreview } from '~/features/gallery/previews'
import {
  EmptyState,
  Icon,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  TextInput,
} from '@mrmeg/web-ui'

import styles from './ExplorePage.module.css'
import { LookSwatchStrip } from './LookSwatchStrip'
import { StatRowSpotlight } from './StatRowSpotlight'

const RAIL_CARD_WIDTH = 124
const RAIL_WELL_WIDTH = RAIL_CARD_WIDTH - 2 - 16
const RAIL_PREVIEW_WIDTH: Partial<Record<string, number>> = {
  Badge: 150,
  Button: 160,
  InputOTP: 212,
  Skeleton: 136,
  Tabs: 248,
}

export function ExplorePage({ query }: { query: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(query)
  const [typed, setTyped] = useState(false)
  const written = useRef(query)

  useEffect(() => {
    if (query === written.current) return
    written.current = query
    setDraft(query)
  }, [query])

  function handleQueryChange(value: string): void {
    setDraft(value)
    setTyped(true)
    const q = value.trim() === '' ? undefined : value
    written.current = q ?? ''
    void navigate({ to: '/', search: q === undefined ? {} : { q }, replace: true, resetScroll: false })
  }

  const searching = draft.trim().length > 0
  const hits = useMemo(
    () => searchRegistries(draft, { looks: DEMO_LOOKS, normalizeRoute: toWebRoute }),
    [draft],
  )
  const rail = useMemo(() => pickComponents(EXPLORE_RAIL_IDS), [])
  const spotlight = useMemo(() => pickSpotlightBlock(EXPLORE_BLOCK_SPOTLIGHT_ID), [])
  const templates = useMemo(() => SCREEN_TEMPLATES.slice(0, EXPLORE_TEMPLATE_PREVIEW_COUNT), [])

  return (
    <div className={styles.root} data-testid="explore-screen">
      <div className={styles.searchWrapper}>
        <form role="search" onSubmit={event => event.preventDefault()}>
          <TextInput
            type="search"
            leftIcon="search"
            aria-label={t('web.explore.searchLabel')}
            placeholder={t('web.explore.searchPlaceholder')}
            value={draft}
            onChange={event => handleQueryChange(event.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            data-testid="explore-search"
          />
        </form>
      </div>

      <p className="visually-hidden" role="status">
        {typed && searching
          ? (hits.length === 0 ? t('web.explore.noMatches') : t('web.explore.results', { count: hits.length }))
          : ''}
      </p>

      {searching ? (
        <SearchResults hits={hits} query={draft} />
      ) : (
        <>
          {/* ── Scale 01 · Components ───────────────────────────── */}
          <section className={styles.section}>
            <SectionHead
              title={t('web.explore.components')}
              count={COMPONENTS.length}
              to={SHOWCASE_ROUTES.components}
              testID="explore-components-link"
            />
            <div className={styles.rail} data-testid="explore-component-rail">
              {rail.map(entry => (
                <RailCard key={entry.id} entry={entry} />
              ))}
            </div>
          </section>

          {/* ── Scale 02 · Blocks ───────────────────────────────── */}
          {spotlight !== undefined && (
            <section className={styles.section}>
              <SectionHead
                title={t('web.explore.blocks')}
                count={BLOCKS.length}
                to={SHOWCASE_ROUTES.blocks}
                testID="explore-blocks-link"
              />
              <Link
                to={SHOWCASE_ROUTES.blocks as never}
                aria-label={`${spotlight.label} block, ${spotlight.description}`}
                data-testid={`explore-block-${spotlight.id}`}
                className={styles.spotlight}
              >
                <div className={styles.spotlightWell} inert>
                  <StatRowSpotlight />
                </div>
                <span className={styles.spotlightRecipe}>{spotlight.recipe.join(' + ')}</span>
              </Link>
            </section>
          )}

          {/* ── Scale 03 · Templates ────────────────────────────── */}
          <section className={styles.section}>
            <SectionHead
              title={t('web.explore.templates')}
              count={SCREEN_TEMPLATES.length}
              to={SHOWCASE_ROUTES.templates}
              testID="explore-templates-link"
            />
            <ItemGroup data-testid="explore-template-rows">
              {templates.map(item => (
                <Item key={item.id} asChild>
                  <Link to={toWebRoute(item.route) as never} data-testid={`explore-template-${item.id}`}>
                    <ItemContent>
                      <ItemTitle className={styles.rowTitle}>{item.label}</ItemTitle>
                      {item.description !== undefined && (
                        <ItemDescription className={styles.rowDesc}>{item.description}</ItemDescription>
                      )}
                    </ItemContent>
                    <ItemActions>
                      <ItemChevron />
                    </ItemActions>
                  </Link>
                </Item>
              ))}
            </ItemGroup>
          </section>

          {/* ── Looks ───────────────────────────────────────────── */}
          <section className={styles.section}>
            <SectionHead
              title={t('web.explore.looks')}
              count={DEMO_LOOKS.length}
              to={SHOWCASE_ROUTES.looks}
              testID="explore-looks-link"
            />
            <div className={styles.rail} data-testid="explore-look-rail">
              {DEMO_LOOKS.map(demo => (
                <LookRailCard key={demo.look.id} look={demo.look} />
              ))}
            </div>
          </section>

          {/* ── Demos & tools ───────────────────────────────────── */}
          <ItemGroup title={t('web.explore.demos')} className={styles.section}>
            {DEMOS.map(item => (
              <Item key={item.id} asChild>
                <Link to={toWebRoute(item.route) as never} data-testid={`explore-demo-${item.id}`}>
                  <ItemContent>
                    <ItemTitle className={styles.rowTitle}>{item.label}</ItemTitle>
                  </ItemContent>
                  <ItemActions>
                    <ItemChevron />
                  </ItemActions>
                </Link>
              </Item>
            ))}
          </ItemGroup>
        </>
      )}
    </div>
  )
}

function SectionHead({
  title,
  count,
  to,
  testID,
}: {
  title: string
  count: number
  to: string
  testID: string
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.sectionHead}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <Link
        to={to as never}
        aria-label={t('web.explore.allCount', { count, section: title.toLowerCase() })}
        data-testid={testID}
        className={styles.sectionLink}
      >
        <span>{count}</span>
        <Icon name="arrow-right" size={13} />
      </Link>
    </div>
  )
}

function RailCard({ entry }: { entry: ComponentEntry }) {
  const needs = RAIL_PREVIEW_WIDTH[entry.id]
  const scale = needs !== undefined ? RAIL_WELL_WIDTH / needs : 1
  const preview = useMemo(() => renderCardPreview(entry.id), [entry.id])

  return (
    <Link
      to={componentDetailRoute(entry.id) as never}
      aria-label={entry.id}
      data-testid={`explore-rail-${entry.id}`}
      className={styles.railCard}
    >
      <div className={styles.railPreview} inert>
        <div
          className={styles.railPreviewInner}
          style={
            needs !== undefined
              ? { width: needs, transform: `scale(${scale})`, transformOrigin: 'center center' }
              : undefined
          }
        >
          {preview ?? <Icon name="box" size={20} />}
        </div>
      </div>
      <span className={styles.railName}>{entry.id}</span>
    </Link>
  )
}

function LookRailCard({ look }: { look: DemoLook['look'] }) {
  return (
    <Link
      to={lookRoute(look.id) as never}
      aria-label={`${look.name} look`}
      data-testid={`explore-look-${look.id}`}
      className={styles.lookCard}
    >
      <div className={styles.lookSwatches}>
        <LookSwatchStrip look={look} scheme="light" height={22} />
        <LookSwatchStrip look={look} scheme="dark" height={22} />
      </div>
      <span className={styles.railName}>{look.name}</span>
    </Link>
  )
}

function SearchResults({ hits, query }: { hits: SearchHit[]; query: string }) {
  const { t } = useTranslation()

  if (hits.length === 0) {
    return (
      <div className={styles.insetSection} data-testid="explore-search-empty">
        <EmptyState
          icon="search"
          title={t('web.explore.noMatches')}
          description={t('web.explore.noMatchesDescription', { query: query.trim() })}
        />
      </div>
    )
  }

  return (
    <ItemGroup
      title={t('web.explore.results', { count: hits.length })}
      className={styles.section}
      data-testid="explore-search-results"
    >
      {hits.map(hit => (
        <Item key={`${hit.kind}:${hit.id}`} asChild>
          <Link to={hit.route as never} data-testid={`explore-hit-${hit.kind}-${hit.id}`}>
            <ItemContent>
              <ItemTitle className={styles.rowTitle}>{hit.label}</ItemTitle>
              {hit.description !== undefined && (
                <ItemDescription className={styles.rowDesc}>{hit.description}</ItemDescription>
              )}
            </ItemContent>
            <ItemActions>
              <ItemDescription className={styles.rowDesc}>
                {t(`web.explore.kinds.${hit.kind}`)}
              </ItemDescription>
              <ItemChevron />
            </ItemActions>
          </Link>
        </Item>
      ))}
    </ItemGroup>
  )
}
