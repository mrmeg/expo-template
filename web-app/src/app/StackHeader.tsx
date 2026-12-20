/**
 * Sticky stack header bar for non-headerless web routes, ported from Expo's
 * `WebMainLayout.tsx` + `WebBackButton.tsx`.
 *
 * Carries `data-web-stack-header="sticky"` so the shell stylesheet offsets it
 * under the top bar in overlay/collapsed modes and slides it on scroll down
 * while keeping it on screen whenever keyboard focus is inside it.
 */
import { useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Icon } from '@mrmeg/web-ui'

import styles from './Shell.module.css'

export const WEB_STACK_HEADER_ATTRIBUTE = 'data-web-stack-header'

export function StackHeader({ title }: { title: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const navigate = useNavigate()

  function handleBack(): void {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    if (canGoBack) {
      router.history.back()
    } else {
      void navigate({ to: '/', replace: true })
    }
  }

  return (
    <header
      className={styles.stackHeader}
      data-web-stack-header="sticky"
      data-chrome="stack-header"
      data-testid="web-stack-header"
    >
      <button
        type="button"
        onClick={handleBack}
        aria-label={t('web.nav.goBack')}
        data-testid="web-stack-back"
        className={styles.backButton}
      >
        <Icon name="chevron-left" size={24} />
      </button>
      <h1 className={styles.stackTitle}>{title}</h1>
    </header>
  )
}
