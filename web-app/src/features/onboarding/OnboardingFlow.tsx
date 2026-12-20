/**
 * The onboarding flow shared by the first-visit gate (`OnboardingGate.tsx`)
 * and the `/onboarding` demo page (`OnboardingPage.tsx`), matching Expo's
 * `client/features/onboarding/OnboardingFlow.tsx` and `ScreenGlow.tsx`.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ONBOARDING_STEPS, type OnboardingStep } from '@/client/logic/onboarding/pages'
import { Button, cx, Icon, Text } from '@mrmeg/web-ui'

import styles from './OnboardingPage.module.css'

export interface OnboardingFlowProps {
  onComplete: () => void
  onSkip?: () => void
  /** Full viewport without the navigation shell (the root first-visit gate). */
  fullViewport?: boolean
  testId?: string
}

export function OnboardingFlow({
  onComplete,
  onSkip,
  fullViewport = false,
  testId = 'onboarding-flow',
}: OnboardingFlowProps) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)

  const count = ONBOARDING_STEPS.length
  const step = ONBOARDING_STEPS[index] as OnboardingStep
  const isLast = index === count - 1
  const title = (of: OnboardingStep) => t(`web.onboarding.pages.${of.id}.title`)

  const handleSkip = () => {
    if (onSkip) onSkip()
    else onComplete()
  }

  const handleNext = () => {
    if (isLast) onComplete()
    else setIndex(index + 1)
  }

  return (
    <div className={cx(styles.container, fullViewport && styles.fullViewport)} data-testid={testId}>
      <div className={styles.glow} aria-hidden />
      <div className={styles.flow}>
        <h1 className="visually-hidden">{t('web.onboarding.title')}</h1>
        <p className="visually-hidden" aria-live="polite" data-testid="onboarding-position">
          {t('web.onboarding.position', { step: index + 1, count, title: title(step) })}
        </p>

        <div className={styles.topBar}>
          {!isLast && (
            <Button preset="ghost" className={styles.skip} onClick={handleSkip} data-testid="onboarding-skip">
              {t('web.onboarding.skip')}
            </Button>
          )}
        </div>

        <div className={styles.step} data-testid="onboarding-step">
          <Icon name={step.icon} size={80} className={styles.icon} />
          <Text as="h2" semantic="title" align="center" className={styles.title}>
            {title(step)}
          </Text>
          <Text tone="dim" align="center" className={styles.description}>
            {t(`web.onboarding.pages.${step.id}.description`)}
          </Text>
        </div>

        <div className={styles.bottomControls}>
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
            <Button fullWidth size="lg" onClick={handleNext} data-testid="onboarding-next">
              {isLast ? t('web.onboarding.done') : t('web.onboarding.next')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
