/**
 * `/components/<id>`: component detail page, ported from Expo's
 * `client/showcase/ComponentDetailScreen.tsx`.
 *
 * Top to bottom:
 * 1. Purpose lede + summary + "Use it instead of:" (the sticky stack header
 *    already carries the component's name).
 * 2. Interactive Playground (or Stage preview when no playground exists).
 * 3. Examples (seeded grouped variants, or the media component's dedicated
 *    demo module for Image, Video, AudioPlayer, MediaViewer, Carousel).
 * 4. "In your app": copyable Import + Usage snippets + doc path.
 * 5. "Used in" blocks list.
 * 6. Previous / Next pager in gallery order.
 */
import { Link } from '@tanstack/react-router'
import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'

import {
  WEB_SHOWCASE_ROUTES as SHOWCASE_ROUTES,
  blocksUsingComponent,
  componentsInGalleryOrder,
  neighbours,
  webBlockDetailRoute as blockDetailRoute,
  webComponentDetailRoute as componentDetailRoute,
} from '@/client/logic/showcase/filters'
import { COMPONENT_PURPOSE } from '@/client/showcase/docs.generated'
import { COMPONENTS } from '@/client/showcase/registry'
import {
  EmptyState,
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Skeleton,
} from '@mrmeg/web-ui'

import { CodeSnippet } from './CodeSnippet'
import styles from './ComponentPage.module.css'
import type { GalleryComponent } from './components'
import { getComponentDetail, groupVariants, importSnippet } from './details'
import { Pager } from './Pager'
import { Playground } from './Playground'
import { getPlayground } from './playgrounds'
import { renderCardPreview } from './previews'
import { Stage } from './Stage'

/**
 * Media components whose dedicated demo files (`demos/<Id>.tsx`) are maintained
 * separately and rendered in the Examples section on their detail page.
 */
const MEDIA_DEMO_IDS = new Set(['Image', 'Video', 'AudioPlayer', 'MediaViewer', 'Carousel'])

export function ComponentPage({ component }: { component: GalleryComponent }) {
  const { t } = useTranslation()
  const entry = COMPONENTS.find(item => item.id === component.id)

  if (entry === undefined) {
    return (
      <div className={styles.missing} data-testid="component-detail-missing">
        <EmptyState
          icon="search"
          title={t('web.gallery.notFoundTitle')}
          description={t('web.gallery.notFoundDescription', { id: component.id })}
        />
        <Link to={SHOWCASE_ROUTES.components} className={styles.cta} data-testid="component-detail-back">
          {t('web.gallery.back')}
        </Link>
      </div>
    )
  }

  const detail = getComponentDetail(entry.id)
  const playground = getPlayground(entry.id)
  const purpose = COMPONENT_PURPOSE[entry.id]
  const MediaDemo = MEDIA_DEMO_IDS.has(entry.id) ? component.Demo : undefined
  const preview = playground !== null || detail !== null || MediaDemo !== undefined ? null : renderCardPreview(entry.id)
  const usedIn = blocksUsingComponent(entry.id)
  const { previous, next } = neighbours(entry.id, componentsInGalleryOrder())

  return (
    <div className={styles.root} data-testid="component-detail">
      <div className={styles.column}>
        <div data-testid="component-detail-purpose">
          <h2 className={styles.lede}>{purpose?.useFor ?? entry.id}</h2>
          {detail?.summary !== undefined && <p className={styles.summary}>{detail.summary}</p>}
          {purpose?.insteadOf !== undefined && (
            <p className={styles.replaces}>
              <span className={styles.replacesLabel}>{t('web.gallery.useInsteadOf')}</span>
              {purpose.insteadOf}
            </p>
          )}
        </div>

        {playground !== null ? (
          <section className={styles.section}>
            <Playground key={entry.id} spec={playground} name={entry.id} testID="component-detail-playground" />
          </section>
        ) : preview !== null ? (
          <section className={styles.section}>
            <Stage testID="component-detail-preview">{preview}</Stage>
          </section>
        ) : null}

        {detail !== null && (
          <section className={styles.section} data-testid="component-detail-variants">
            <h3 className={styles.heading}>{t('web.gallery.examples')}</h3>
            {groupVariants(detail.variants).map(({ group, variants }) => (
              <div key={group ?? 'examples'} className={styles.group}>
                {group !== null && <p className={styles.groupLabel}>{group}</p>}
                <Stage layout="start" minHeight={0}>
                  <div className={styles.specimens}>
                    {variants.map(variant => (
                      <div key={variant.label} className={styles.specimen}>
                        {variant.render()}
                        <span className={styles.specimenLabel}>{variant.label}</span>
                      </div>
                    ))}
                  </div>
                </Stage>
              </div>
            ))}
            {detail.variantsNote !== undefined && (
              <p className={styles.variantsNote}>{detail.variantsNote}</p>
            )}
          </section>
        )}

        {MediaDemo !== undefined && (
          <section className={styles.section} data-testid="component-detail-samples">
            <h3 className={styles.heading}>{t('web.gallery.examples')}</h3>
            <div className={styles.mediaDemoWrap}>
              <Suspense fallback={<DemoSkeleton />}>
                <MediaDemo />
              </Suspense>
            </div>
          </section>
        )}

        <section className={styles.section}>
          <h3 className={styles.heading}>{t('web.gallery.inYourApp')}</h3>
          <CodeSnippet
            label={t('web.gallery.importLabel')}
            code={importSnippet(entry.id, entry.importPath)}
            testID="component-detail-import"
          />
          {detail !== null && (
            <div className={styles.snippetGap}>
              <CodeSnippet
                label={t('web.gallery.usageLabel')}
                code={detail.usage}
                testID="component-detail-usage"
              />
            </div>
          )}
          {purpose !== undefined && (
            <p className={styles.docLine}>
              {t('web.gallery.rulesAndEdgeCases')}
              <span className={styles.docPath}>{purpose.doc}</span>
            </p>
          )}
        </section>

        {usedIn.length > 0 && (
          <section className={styles.section} data-testid="component-detail-used-in">
            <h3 className={styles.rowsHeading}>{t('web.gallery.usedIn')}</h3>
            <ItemGroup className={styles.rows}>
              {usedIn.map(block => (
                <Item key={block.id} asChild>
                  <Link
                    to={blockDetailRoute(block.id) as never}
                    data-testid={`component-detail-block-${block.id}`}
                  >
                    <ItemContent>
                      <ItemTitle className={styles.rowTitle}>{block.label}</ItemTitle>
                      <ItemDescription className={styles.rowDesc}>{block.description}</ItemDescription>
                    </ItemContent>
                  </Link>
                </Item>
              ))}
            </ItemGroup>
          </section>
        )}

        <Pager
          testID="component-detail-pager"
          previous={previous !== undefined ? { label: previous.id, href: componentDetailRoute(previous.id) } : undefined}
          next={next !== undefined ? { label: next.id, href: componentDetailRoute(next.id) } : undefined}
        />
      </div>
    </div>
  )
}

function DemoSkeleton() {
  return (
    <div className={styles.skeleton}>
      <Skeleton width={160} height={24} />
      <Skeleton height={36} />
    </div>
  )
}
