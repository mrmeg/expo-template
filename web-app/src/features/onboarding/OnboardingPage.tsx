/**
 * `/onboarding`: the Expo app's onboarding flow
 * (`client/features/onboarding/OnboardingFlow.tsx`) as a demo page. The same
 * three pages and labels; one page at a time instead of a swiped list, with
 * Back, Next and Skip as buttons, and the dots as buttons that jump to a step.
 *
 * The web app has no onboarding gate, so finishing or skipping writes no
 * "seen" flag. The Expo store (`onboardingStore.ts`) loads here, but nothing
 * in this app reads its flag or its cookie, so writing them would change
 * nothing on this site. It goes back where the visitor came from, or
 * to Explore when the flow was the first page they opened.
 *
 * The position is announced on each change ("Step 2 of 3: …"). Focus stays on
 * the button that was pressed; Back is not drawn on the first step, so going
 * back to it moves focus to Next. The one motion is the active dot widening,
 * which the reduced-motion setting makes instant (`global.css`).
 */
import { useCanGoBack, useRouter } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, cx, Icon, Page, Text } from '~/kit'

import styles from './OnboardingPage.module.css'
import { ONBOARDING_STEPS, type OnboardingStep } from './pages'

export function OnboardingPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const [index, setIndex] = useState(0)
  const nextButton = useRef<HTMLButtonElement>(null)

  const count = ONBOARDING_STEPS.length
  const step = ONBOARDING_STEPS[index] as OnboardingStep
  const isFirst = index === 0
  const isLast = index === count - 1
  const title = (of: OnboardingStep) => t(`web.onboarding.pages.${of.id}.title`)

  const leave = () => {
    if (canGoBack) router.history.back()
    else void router.navigate({ to: '/' })
  }

  const back = () => {
    // Back is not drawn on the first step: keep focus on the flow, not on a button that is about to go.
    if (index === 1) nextButton.current?.focus()
    setIndex(index - 1)
  }

  return (
    <Page width="narrow" data-testid="onboarding-page">
      <div className={styles.flow}>
        <h1 className="visually-hidden">{t('web.onboarding.title')}</h1>
        <p className="visually-hidden" aria-live="polite" data-testid="onboarding-position">
          {t('web.onboarding.position', { step: index + 1, count, title: title(step) })}
        </p>

        <div className={styles.topBar}>
          {!isFirst && (
            <Button preset="ghost" leftIcon="chevron-left" onClick={back} data-testid="onboarding-back">
              {t('web.onboarding.back')}
            </Button>
          )}
          {!isLast && (
            <Button preset="ghost" className={styles.skip} onClick={leave} data-testid="onboarding-skip">
              {t('web.onboarding.skip')}
            </Button>
          )}
        </div>

        <div className={styles.step} data-testid="onboarding-step">
          <Icon name={step.icon} size={80} className={styles.icon} />
          <Text as="h2" semantic="title" align="center">
            {title(step)}
          </Text>
          <Text tone="dim" align="center" className={styles.description}>
            {t(`web.onboarding.pages.${step.id}.description`)}
          </Text>
        </div>

        <div className={styles.controls}>
          <div role="group" aria-label={t('web.onboarding.steps')} className={styles.dots}>
            {ONBOARDING_STEPS.map((each, position) => (
              <button
                key={each.id}
                type="button"
                className={styles.dotButton}
                aria-label={t('web.onboarding.goToStep', { step: position + 1, count, title: title(each) })}
                aria-current={position === index ? 'step' : undefined}
                onClick={() => setIndex(position)}
                data-testid={`onboarding-dot-${position}`}
              >
                <span className={cx(styles.dot, position === index && styles.activeDot)} />
              </button>
            ))}
          </div>
          <Button
            ref={nextButton}
            fullWidth
            size="lg"
            onClick={isLast ? leave : () => setIndex(index + 1)}
            data-testid="onboarding-next"
          >
            {isLast ? t('web.onboarding.done') : t('web.onboarding.next')}
          </Button>
        </div>
      </div>
    </Page>
  )
}
