import splashIcon from '@/assets/images/splash-icon.png?url'

import { Button, SectionHeader, Text } from '@mrmeg/web-ui'

import styles from './HeroPage.module.css'

export function HeroPage() {
  return (
    <div className={styles.screen} data-testid="hero-screen">
      <div className={styles.label}>
        <Text semantic="eyebrow">Centered</Text>
      </div>
      <section className={styles.centeredHero}>
        <SectionHeader
          as="h1"
          align="center"
          title="A starting point for your app"
          description="Sign-in, billing and media uploads are wired up, and a library of components covers the rest of the screens."
        />
        <div className={styles.actions}>
          <Button size="lg" onClick={() => window.alert('Browse the templates')}>
            Browse the templates
          </Button>
        </div>
      </section>

      <div className={styles.label}>
        <Text semantic="eyebrow">Full-bleed</Text>
      </div>
      <section className={styles.fullBleedHero}>
        <img src={splashIcon} alt="" aria-hidden className={styles.fullBleedImage} />
        <div className={styles.scrim} aria-hidden />
        <div className={styles.fullBleedContent}>
          <SectionHeader
            as="h2"
            align="center"
            title="Hero with an image"
            description="The image fills the screen behind a flat scrim, so the text stays readable. Pass your own image."
          />
          <div className={styles.actions}>
            <Button size="lg" onClick={() => window.alert('Choose an image')}>
              Choose an image
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
