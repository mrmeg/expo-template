import { Link, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { BLOCKS } from '@/client/blocks/registry.generated'
import { SCREEN_TEMPLATES } from '@/client/templates/registry.generated'

import {
  Button,
  cx,
  Icon,
  IconButton,
  Item,
  ItemContent,
  ItemGroup,
  ItemTitle,
  Text,
} from '@mrmeg/web-ui'

import styles from './DetailHeroPage.module.css'

const TEMPLATE_COUNT = SCREEN_TEMPLATES.length
const BLOCK_COUNT = BLOCKS.length
const HERO_HEIGHT = 250
const BAR_THRESHOLD = HERO_HEIGHT * 0.65

const FOLDER_ITEMS = [
  'Screen.tsx, the component you copy',
  'demo.tsx, the sample this route renders',
  'meta.ts, its entry in the gallery',
  'README.md, how to use it',
]

export function DetailHeroPage() {
  const router = useRouter()
  const [scrollY, setScrollY] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(media.matches)
    const onMotion = () => setReducedMotion(media.matches)
    media.addEventListener('change', onMotion)

    const onScroll = () => setScrollY(window.scrollY)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      media.removeEventListener('change', onMotion)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  const pastHero = scrollY > BAR_THRESHOLD
  const heroProgress = Math.min(1, Math.max(0, scrollY / (HERO_HEIGHT * 0.6)))
  const heroParallax = reducedMotion ? 0 : Math.min(HERO_HEIGHT / 2, scrollY / 2)
  const heroOpacity = reducedMotion ? 1 : 1 - heroProgress

  function goBack() {
    if (window.history.length > 1) router.history.back()
    else void router.navigate({ to: '/templates' })
  }

  return (
    <div className={styles.screen} data-testid="detail-hero-screen">
      <div
        className={cx(styles.stickyHeader, !pastHero && styles.stickyHidden)}
        aria-hidden={!pastHero}
      >
        <IconButton
          icon="arrow-left"
          size="lg"
          label="Go back"
          onClick={goBack}
          disabled={!pastHero}
          tabIndex={pastHero ? 0 : -1}
        />
        <Text as="span" size="base" weight="bold" className={styles.stickyTitle}>
          Screen templates
        </Text>
        <div className={styles.barSpacer} />
      </div>

      <div className={styles.hero}>
        <div className={cx(styles.backButton, pastHero && styles.backHidden)} aria-hidden={pastHero}>
          <IconButton
            icon="arrow-left"
            preset="secondary"
            size="lg"
            label="Go back"
            onClick={goBack}
            disabled={pastHero}
            tabIndex={pastHero ? -1 : 0}
            className={styles.circleButton}
          />
        </div>

        <div
          className={styles.heroInner}
          style={{
            transform: heroParallax > 0 ? `translateY(${heroParallax}px)` : undefined,
            opacity: heroOpacity,
          }}
        >
          <Icon name="panels-top-left" size={48} className={styles.heroIcon} />
          <Text as="h1" semantic="title" align="center" className={styles.heroTitle}>
            Screen templates
          </Text>
          <Text align="center" className={styles.heroSubtitle}>
            Whole screens you copy into an app
          </Text>
        </div>
      </div>

      <div className={styles.sheet}>
        <div className={styles.statsRow}>
          <div className={styles.statItem}>
            <Text as="span" size="xl" weight="bold">{TEMPLATE_COUNT}</Text>
            <Text as="span" size="sm" tone="dim">
              {TEMPLATE_COUNT === 1 ? 'Template' : 'Templates'}
            </Text>
          </div>
          <div className={styles.statItem}>
            <Text as="span" size="xl" weight="bold">{BLOCK_COUNT}</Text>
            <Text as="span" size="sm" tone="dim">
              {BLOCK_COUNT === 1 ? 'Block' : 'Blocks'}
            </Text>
          </div>
        </div>

        <section className={styles.section}>
          <Text as="h2" size="lg" weight="bold">About</Text>
          <Text size="base" tone="dim">
            Each template is one folder under client/templates. Copy the folder into your app, keep Screen.tsx, and replace the sample data in demo.tsx with your own. Blocks are smaller sections, one folder each under client/blocks.
          </Text>
        </section>

        <ItemGroup title="In each template folder" className={styles.list}>
          {FOLDER_ITEMS.map(entry => (
            <Item key={entry}>
              <ItemContent>
                <ItemTitle className={styles.itemTitle}>{entry}</ItemTitle>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>

        <div className={styles.actions}>
          <Button asChild preset="default" size="lg" fullWidth>
            <Link to="/templates">Browse templates</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
