import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ALL_CATEGORIES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  countByCategory,
  filterTemplates,
  toWebRoute as templateWebPath,
  type CategoryFilter,
} from '@/client/logic/showcase/filters'
import { SCREEN_TEMPLATES } from '@/client/showcase/registry'
import type { ScreenTemplateCategory } from '@/client/templates/types'
import {
  cx,
  EmptyState,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Text,
} from '@mrmeg/web-ui'

import styles from './TemplatesPage.module.css'

export function TemplatesPage() {
  const { t } = useTranslation()
  const [category, setCategory] = useState<CategoryFilter<ScreenTemplateCategory>>(ALL_CATEGORIES)

  const counts = useMemo(
    () => countByCategory(SCREEN_TEMPLATES, TEMPLATE_CATEGORIES),
    [],
  )

  const chips = useMemo(() => [
    { value: ALL_CATEGORIES as CategoryFilter<ScreenTemplateCategory>, label: t('web.templates.gallery.all'), count: SCREEN_TEMPLATES.length },
    ...TEMPLATE_CATEGORIES
      .filter(cat => counts[cat] > 0)
      .map(cat => ({
        value: cat as CategoryFilter<ScreenTemplateCategory>,
        label: t(`web.templates.gallery.categories.${cat}`, { defaultValue: TEMPLATE_CATEGORY_LABELS[cat] }),
        count: counts[cat],
      })),
  ], [counts, t])

  const templates = useMemo(() => filterTemplates(category), [category])

  return (
    <div className={styles.screen} data-testid="templates-gallery">
      <div className={styles.gutter}>
        <Text size="base" className={styles.intro}>
          {t('web.templates.gallery.introBeforePath', { count: SCREEN_TEMPLATES.length })}
          <code className={styles.mono}>client/templates/&lt;id&gt;/</code>
          {t('web.templates.gallery.introBetween')}
          <code className={styles.mono}>bun run gen:templates</code>
          {t('web.templates.gallery.introAfterCmd')}
        </Text>
      </div>

      <div className={cx(styles.gutter, styles.chipRow)}>
        <div
          role="tablist"
          aria-label={t('web.templates.gallery.filterLabel')}
          className={styles.chips}
          data-testid="templates-chips"
        >
          {chips.map((chip) => {
            const active = chip.value === category
            return (
              <button
                key={chip.value}
                type="button"
                role="tab"
                aria-selected={active}
                className={styles.chipTarget}
                data-testid={`templates-chips-${chip.value}`}
                onClick={() => setCategory(chip.value)}
              >
                <span className={cx(styles.chip, active && styles.chipActive)}>
                  <span>{chip.label}</span>
                  <span className={cx(styles.count, active && styles.countActive)}>{chip.count}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {templates.length === 0 ? (
        <div className={styles.gutter}>
          <EmptyState
            icon="panels-top-left"
            title={t('web.templates.gallery.emptyTitle')}
            description={t('web.templates.gallery.emptyDescription', {
              category: TEMPLATE_CATEGORY_LABELS[category as ScreenTemplateCategory],
            })}
          />
        </div>
      ) : (
        <ItemGroup data-testid="templates-rows">
          {templates.map(entry => (
            <Item key={entry.id} asChild data-testid={`template-card-${entry.id}`}>
              <Link to={templateWebPath(entry.route)}>
                <ItemContent>
                  <ItemTitle className={styles.rowTitle}>{entry.label}</ItemTitle>
                  {entry.description ? <ItemDescription>{entry.description}</ItemDescription> : null}
                  <Text as="span" size="xs" family="mono" className={styles.rowId}>
                    {entry.id}
                  </Text>
                </ItemContent>
                <ItemActions>
                  <ItemChevron />
                </ItemActions>
              </Link>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  )
}
