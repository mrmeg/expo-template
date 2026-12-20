/**
 * `/components`: the live component gallery, ported from Expo's
 * `client/showcase/ComponentsGalleryScreen.tsx`.
 */
import { Link, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ALL_CATEGORIES,
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_DESCRIPTIONS,
  COMPONENT_CATEGORY_LABELS,
  countByCategory,
  filterComponents,
  groupComponentsByCategory,
  packGalleryRows,
  webComponentDetailRoute as componentDetailRoute,
  type CategoryFilter,
  type GalleryRow,
} from '@/client/logic/showcase/filters'
import { COMPONENT_PURPOSE } from '@/client/showcase/docs.generated'
import { COMPONENTS, type ComponentCategory, type ComponentEntry } from '@/client/showcase/registry'
import { cx, EmptyState, Icon, IconButton, TextInput } from '@mrmeg/web-ui'
import { useViewport } from '@mrmeg/web-ui/ssr'

import styles from './ComponentsPage.module.css'
import { buildCategoryChips, GalleryChips } from './GalleryChips'
import { renderCardPreview } from './previews'

const PHONE_MAX_WIDTH = 600
const THREE_COLUMN_MIN_WIDTH = 1200

const FULL_ROW_ON_PHONE = new Set([
  'AudioPlayer',
  'Image',
  'InputOTP',
  'Item',
  'Label',
  'SegmentedControl',
  'Tabs',
  'TextInput',
  'ThemeSelector',
  'UploadQueue',
])

export interface ComponentsSearch {
  category?: CategoryFilter<ComponentCategory>
}

export function parseCategoryParam(value: unknown): CategoryFilter<ComponentCategory> | null {
  if (typeof value !== 'string') return null
  if (value === ALL_CATEGORIES) return ALL_CATEGORIES
  return (COMPONENT_CATEGORIES as readonly string[]).includes(value)
    ? (value as ComponentCategory)
    : null
}

export function validateComponentsSearch(search: Record<string, unknown>): ComponentsSearch {
  const category = parseCategoryParam(search.category)
  return category === null || category === ALL_CATEGORIES ? {} : { category }
}

export function matchComponents(entries: ComponentEntry[], query: string): ComponentEntry[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return entries
  return entries.filter((entry) => {
    const purpose = COMPONENT_PURPOSE[entry.id]
    return [entry.id, COMPONENT_CATEGORY_LABELS[entry.category], purpose?.useFor, purpose?.insteadOf].some(
      field => field?.toLowerCase().includes(needle),
    )
  })
}

interface GallerySection {
  category: ComponentCategory
  rows: GalleryRow<ComponentEntry>[]
  count: number
}

export function ComponentsPage({ initialCategory }: { initialCategory?: CategoryFilter<ComponentCategory> }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { width } = useViewport()
  const paramCategory = initialCategory ?? ALL_CATEGORIES

  const [category, setCategory] = useState<CategoryFilter<ComponentCategory>>(paramCategory)
  const [query, setQuery] = useState('')

  const [prevParamCategory, setPrevParamCategory] = useState(paramCategory)
  if (paramCategory !== prevParamCategory) {
    setPrevParamCategory(paramCategory)
    setCategory(paramCategory)
  }

  function selectCategory(next: CategoryFilter<ComponentCategory>): void {
    setCategory(next)
    void navigate({
      to: '/components',
      search: next === ALL_CATEGORIES ? {} : { category: next },
      replace: true,
      resetScroll: false,
    })
  }

  const counts = useMemo(() => countByCategory(COMPONENTS, COMPONENT_CATEGORIES), [])
  const chips = useMemo(
    () =>
      buildCategoryChips(
        COMPONENT_CATEGORIES,
        COMPONENT_CATEGORY_LABELS,
        counts,
        t('web.gallery.all'),
        COMPONENTS.length,
      ),
    [counts, t],
  )

  const phone = width < PHONE_MAX_WIDTH
  const columns = width >= THREE_COLUMN_MIN_WIDTH ? 3 : 2

  const sections = useMemo<GallerySection[]>(() => {
    const matched = matchComponents(filterComponents(category), query)
    return groupComponentsByCategory(matched).map(group => ({
      category: group.category,
      count: group.entries.length,
      rows: packGalleryRows(group.entries, columns, entry => phone && FULL_ROW_ON_PHONE.has(entry.id)),
    }))
  }, [category, query, columns, phone])

  return (
    <div className={styles.root} data-testid="components-gallery">
      <div className={styles.column}>
        <TextInput
          type="search"
          leftIcon="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder={t('web.gallery.filterPlaceholder')}
          aria-label={t('web.gallery.filterLabel')}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          data-testid="components-search"
          trailing={
            query ? (
              <IconButton
                icon="x"
                size="sm"
                label={t('web.gallery.clearFilter')}
                data-testid="components-search-clear"
                onClick={() => setQuery('')}
              />
            ) : undefined
          }
        />

        <div className={styles.chips}>
          <GalleryChips
            chips={chips}
            selected={category}
            onSelect={selectCategory}
            label={t('web.gallery.filterByCategory')}
            testID="components-chips"
          />
        </div>

        {sections.length === 0 ? (
          <div className={styles.empty} data-testid="components-empty">
            <EmptyState
              icon="search"
              title={t('web.gallery.noMatches')}
              description={
                category === ALL_CATEGORIES
                  ? t('web.gallery.noMatchesAll', { query: query.trim() })
                  : t('web.gallery.noMatchesCategory', {
                      category: COMPONENT_CATEGORY_LABELS[category],
                      query: query.trim(),
                    })
              }
            />
          </div>
        ) : (
          sections.map(section => (
            <section key={section.category} className={styles.section}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionTitle}>{COMPONENT_CATEGORY_LABELS[section.category]}</h2>
                <span className={styles.sectionCount}>{section.count}</span>
              </div>
              <p className={styles.sectionDesc}>{COMPONENT_CATEGORY_DESCRIPTIONS[section.category]}</p>
              <div className={styles.grid}>
                {section.rows.map(row => (
                  <div key={row.entries[0]?.id} className={styles.row}>
                    {row.entries.map(entry => (
                      <ComponentCard key={entry.id} entry={entry} />
                    ))}
                    {!row.wide &&
                      Array.from({ length: columns - row.entries.length }, (_, index) => (
                        <div key={`spacer-${index}`} className={cx(styles.cell, styles.spacer)} aria-hidden />
                      ))}
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  )
}

function ComponentCard({ entry }: { entry: ComponentEntry }) {
  const preview = useMemo(() => renderCardPreview(entry.id), [entry.id])
  const purpose = COMPONENT_PURPOSE[entry.id]?.useFor

  return (
    <Link
      to={componentDetailRoute(entry.id) as never}
      aria-label={purpose ? `${entry.id}. ${purpose}` : entry.id}
      data-testid={`component-card-${entry.id}`}
      className={cx(styles.cell, styles.card)}
    >
      <div className={styles.cardPreview} inert>
        {preview ?? <Icon name="box" size={22} />}
      </div>
      <div className={styles.cardMeta}>
        <span className={styles.cardName}>{entry.id}</span>
        {purpose !== undefined && <span className={styles.cardPurpose}>{purpose}</span>}
      </div>
    </Link>
  )
}
