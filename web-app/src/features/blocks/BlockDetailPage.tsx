import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { neighbours } from '@/client/logic/showcase/filters'
import { BLOCK_USAGE, COMPONENT_PURPOSE } from '@/client/showcase/docs.generated'
import { BLOCKS, COMPONENTS } from '@/client/showcase/registry'
import { Button, EmptyState, Item, ItemContent, ItemDescription, ItemGroup, ItemTitle, Text } from '@mrmeg/web-ui'

import styles from './BlockDetailPage.module.css'
import { CodeSnippet } from './CodeSnippet'
import { renderBlockStage } from './components/blockStages'
import { Pager } from './Pager'
import { Stage } from './Stage'

export function BlockDetailPage({ id }: { id: string }) {
  const { t } = useTranslation()
  const entry = BLOCKS.find(block => block.id === id)

  if (!entry) {
    return (
      <div className={styles.missing} data-testid="block-detail-missing">
        <EmptyState
          icon="search"
          title={t('web.blocks.notFoundTitle')}
          description={id ? t('web.blocks.notFoundDescription', { id }) : t('web.blocks.notFoundNone')}
          action={(
            <Button asChild data-testid="block-detail-back">
              <Link to="/blocks">{t('web.blocks.backToBlocks')}</Link>
            </Button>
          )}
        />
      </div>
    )
  }

  const usage = BLOCK_USAGE[entry.id]
  const stage = renderBlockStage(entry.id)
  const { previous, next } = neighbours(entry.id, BLOCKS)

  return (
    <div className={styles.page} data-testid="block-detail">
      <div className={styles.column}>
        <div data-testid="block-detail-purpose">
          <Text as="h1" size="xl" weight="bold" className={styles.lede}>
            {entry.description}
          </Text>
          {usage && (
            <Text size="base" className={styles.summary}>
              {usage.summary}
            </Text>
          )}
        </div>

        {stage && (
          <div className={styles.section}>
            <Stage layout="bleed" minHeight={0} data-testid="block-detail-stage">
              {stage}
            </Stage>
          </div>
        )}

        <section className={styles.section}>
          <Text as="h2" size="lg" weight="bold" className={styles.heading}>
            {t('web.blocks.inYourApp')}
          </Text>
          {usage && (
            <CodeSnippet
              label={t('web.blocks.usage')}
              code={usage.code}
              data-testid="block-detail-usage"
            />
          )}
          <div className={usage ? styles.snippetGap : undefined}>
            <CodeSnippet
              label={t('web.blocks.folderToCopy')}
              code={`client/blocks/${entry.id}/`}
              data-testid="block-detail-folder"
            />
          </div>
        </section>

        <section className={styles.section} data-testid="block-detail-recipe">
          <Text as="h2" size="lg" weight="bold" className={styles.rowsHeading}>
            {t('web.blocks.builtFrom')}
          </Text>
          <ItemGroup>
            {entry.recipe.map((componentId) => {
              const known = COMPONENTS.some(component => component.id === componentId)
              const purpose = COMPONENT_PURPOSE[componentId]
              const content = (
                <ItemContent>
                  <ItemTitle>{componentId}</ItemTitle>
                  {purpose && <ItemDescription>{purpose.useFor}</ItemDescription>}
                </ItemContent>
              )
              if (known) {
                return (
                  <Item key={componentId} asChild data-testid={`block-detail-component-${componentId}`}>
                    <Link to="/components/$id" params={{ id: componentId }}>
                      {content}
                    </Link>
                  </Item>
                )
              }
              return (
                <Item key={componentId} data-testid={`block-detail-component-${componentId}`}>
                  {content}
                </Item>
              )
            })}
          </ItemGroup>
        </section>

        <Pager
          data-testid="block-detail-pager"
          previous={previous ? { label: previous.label, to: '/blocks/$id', params: { id: previous.id } } : undefined}
          next={next ? { label: next.label, to: '/blocks/$id', params: { id: next.id } } : undefined}
        />
      </div>
    </div>
  )
}
