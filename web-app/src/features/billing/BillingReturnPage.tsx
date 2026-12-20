/**
 * Where Stripe Checkout and the Billing Portal send the browser back to
 * (`/billing/return?status=…`), as the Expo app's `app/billing/return.tsx`:
 * centered in the viewport, marks the billing summary stale so the next read
 * is the server's, says what is happening, and offers the way on.
 *
 * The status is a hint from the URL, not proof of payment: the webhook is the
 * source of truth, and this page changes nothing on its word. The way on is
 * an explicit page rather than the Expo screen's `router.back()`: after a
 * full-page round trip through Stripe, the previous history entry is Stripe's.
 */
import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuthStore } from '@/client/features/auth/stores/authStore'
import { billingSummaryQueryKey } from '@/client/features/billing/hooks/useBillingSummary'

import { Button, cx, Icon, Text, type IconName } from '@mrmeg/web-ui'

import styles from './BillingReturnPage.module.css'
import { PRICING_PATH, useHasPricingPage } from './pricing'

export type ReturnStatus = 'success' | 'cancel' | 'portal' | 'unknown'

/** The `status` search parameter, read leniently: anything unexpected is `unknown`. */
export function parseReturnStatus(raw: unknown): ReturnStatus {
  const value = Array.isArray(raw) ? raw[0] : raw
  return value === 'success' || value === 'cancel' || value === 'portal' ? value : 'unknown'
}

const ICONS: Record<ReturnStatus, { icon: IconName; tone: string | undefined }> = {
  success: { icon: 'circle-check-big', tone: styles.success },
  cancel: { icon: 'circle-x', tone: styles.muted },
  portal: { icon: 'arrow-left', tone: undefined },
  unknown: { icon: 'info', tone: styles.muted },
}

export function BillingReturnPage({ status }: { status: ReturnStatus }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const userId = useAuthStore(s => s.user?.userId ?? null)
  const hasPricingPage = useHasPricingPage()

  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: billingSummaryQueryKey(userId) })
  }, [queryClient, userId])

  // Cancel goes back to pricing when the web app has that page; everything else goes to the account.
  const toPricing = status === 'cancel' && hasPricingPage
  const cta = status === 'cancel' && !hasPricingPage ? t('web.billing.return.account') : t(`web.billing.return.${status}.cta`)
  const { icon, tone } = ICONS[status]

  return (
    <div className={styles.screen} data-testid={`billing-return-${status}`}>
      <div className={styles.iconWrap}>
        <Icon name={icon} size={40} className={cx(styles.icon, tone)} />
      </div>
      <Text as="h1" size="xl" weight="bold" align="center" className={styles.title}>
        {t(`web.billing.return.${status}.title`)}
      </Text>
      <Text size="base" tone="dim" align="center" className={styles.description}>
        {t(`web.billing.return.${status}.description`)}
      </Text>
      <Button asChild size="md" className={styles.cta}>
        {/* The pricing page is another route's, found at run time, so it is a plain link. */}
        {toPricing ? <a href={PRICING_PATH}>{cta}</a> : <Link to="/profile">{cta}</Link>}
      </Button>
    </div>
  )
}
