import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ALL_CATEGORIES,
  BLOCK_CATEGORIES,
  countByCategory,
  filterBlocks,
  type CategoryFilter,
} from '@/client/logic/showcase/filters'
import { BLOCKS, COMPONENTS, type BlockCategory, type BlockEntry } from '@/client/showcase/registry'
import { EmptyState, Icon, Text } from '@mrmeg/web-ui'

import styles from './BlocksGalleryPage.module.css'
import { renderBlockStage } from './components/blockStages'
import { buildCategoryChips, GalleryChips } from './GalleryChips'
import { Stage } from './Stage'

export function BlocksGalleryPage() {
  const { t } = useTranslation()
  const [category, setCategory] = useState<CategoryFilter<BlockCategory>>(ALL_CATEGORIES)

  const categoryLabels = useMemo<Record<BlockCategory, string>>(
    () => ({
      marketing: t('web.blocks.categories.marketing'),
      data: t('web.blocks.categories.data'),
      'social-proof': t('web.blocks.categories.social-proof'),
      auth: t('web.blocks.categories.auth'),
      content: t('web.blocks.categories.content'),
    }),
    [t],
  )

  const counts = useMemo(() => countByCategory(BLOCKS, BLOCK_CATEGORIES), [])
  const chips = useMemo(
    () => buildCategoryChips(BLOCK_CATEGORIES, categoryLabels, counts, t('web.blocks.all'), BLOCKS.length),
    [categoryLabels, counts, t],
  )
  const blocks = useMemo(() => filterBlocks(category), [category])

  return (
    <div className={styles.page} data-testid="blocks-gallery">
      <div className={styles.column}>
        <Text size="base" className={styles.intro}>
          {t('web.blocks.intro')}
        </Text>

        <div className={styles.chipRow}>
          <GalleryChips
            chips={chips}
            selected={category}
            onSelect={setCategory}
            label={t('web.blocks.filterLabel')}
            data-testid="blocks-chips"
          />
        </div>

        {blocks.length === 0
          ? (
              <EmptyState
                icon="layers"
                title={t('web.blocks.emptyTitle')}
                description={t('web.blocks.emptyDescription', {
                  category: categoryLabels[category as BlockCategory],
                })}
              />
            )
          : blocks.map(entry => (
              <BlockSection
                key={entry.id}
                entry={entry}
                categoryLabel={categoryLabels[entry.category]}
              />
            ))}
      </div>
    </div>
  )
}

function BlockSection({ entry, categoryLabel }: { entry: BlockEntry; categoryLabel: string }) {
  const { t } = useTranslation()
  const stage = useMemo(() => renderBlockStage(entry.id), [entry.id])

  return (
    <section className={styles.block} data-testid={`block-card-${entry.id}`}>
      <Link
        to="/blocks/$id"
        params={{ id: entry.id }}
        className={styles.blockHead}
        aria-label={`${entry.label}. ${entry.description}`}
        data-testid={`block-open-${entry.id}`}
      >
        <div className={styles.blockHeadText}>
          <Text as="h2" size="lg" weight="bold" className={styles.blockLabel}>
            {entry.label}
          </Text>
          <Text size="sm" className={styles.blockDescription}>
            {`${categoryLabel} · ${entry.description}`}
          </Text>
        </div>
        <Icon name="chevron-right" size={16} className={styles.chevron} />
      </Link>

      <Stage layout="bleed" minHeight={0}>
        {stage ?? <Text className={styles.stageMissing}>{entry.description}</Text>}
      </Stage>

      <div className={styles.recipe}>
        <Text as="span" size="sm" className={styles.recipeLabel}>
          {t('web.blocks.builtFrom')}
        </Text>
        {entry.recipe.map(componentId => (
          <RecipeLink key={componentId} componentId={componentId} />
        ))}
      </div>
    </section>
  )
}

function RecipeLink({ componentId }: { componentId: string }) {
  const known = COMPONENTS.some(component => component.id === componentId)

  if (!known) {
    return (
      <span className={styles.recipeTarget}>
        <span className={`${styles.recipeChip} ${styles.recipeChipText}`}>{componentId}</span>
      </span>
    )
  }

  return (
    <Link
      to="/components/$id"
      params={{ id: componentId }}
      className={styles.recipeTarget}
      aria-label={`${componentId} component`}
      data-testid={`recipe-chip-${componentId}`}
    >
      <span className={`${styles.recipeChip} ${styles.recipeChipLink}`}>{componentId}</span>
    </Link>
  )
}
