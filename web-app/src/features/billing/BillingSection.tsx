/**
 * The plan rows of the Profile page's "Account info" group, through the Expo
 * app's billing client unchanged: `useBillingSummary` (the summary query,
 * free for a server with billing off) and `useBillingActions` (the portal
 * session and its handoff, which on the web is a full-page navigation to
 * Stripe and back to `/billing/return`).
 *
 * States: the summary loading (skeleton values), its error (a retry), billing
 * off in this environment (a footer naming what to set), no session to ask
 * for (the free plan), and the plan itself with its warnings and its one
 * action.
 *
 * With billing off the query is never mounted: every account is on the free
 * plan then, and the Expo hook (gated on sign-in only) would ask a server that
 * can only refuse, leaving a failed request in the console on every visit.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Config from '@/client/config'
// Deep imports: the billing barrel also re-exports the pricing view-model, whose types come from an Expo view.
import { useBillingActions } from '@/client/features/billing/hooks/useBillingActions'
import { useBillingSummary } from '@/client/features/billing/hooks/useBillingSummary'
import { FREE_PLAN_ID, isEntitled, type BillingSummary } from '@/client/features/billing/types'
import { freeBillingSummary } from '@/shared/billing'

import { useTranslate } from '~/features/auth/fields'
import {
  Button,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  notify,
  Skeleton,
} from '@mrmeg/web-ui'

import styles from './BillingSection.module.css'
import { PRICING_PATH, useHasPricingPage } from './pricing'
import { problemMessage } from './problems'

export interface BillingSectionProps {
  title: ReactNode
  /** Rows above the plan's: the account's own (its id). */
  children?: ReactNode
}

export function BillingSection(props: BillingSectionProps) {
  return Config.billingEnabled ? <LiveBilling {...props} /> : <BillingOff {...props} />
}

function BillingOff({ title, children }: BillingSectionProps) {
  return (
    <ItemGroup title={title} data-testid="billing-section">
      {children}
      <PlanRows billing={FREE_SUMMARY} />
    </ItemGroup>
  )
}

function LiveBilling({ title, children }: BillingSectionProps) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const query = useBillingSummary()
  const actions = useBillingActions()
  const hasPricingPage = useHasPricingPage()

  // The placeholder is the free summary, shown by the Expo app as fact; here it is a loading state
  // while the summary is on its way. Without a session the query never runs (sign-in not set up,
  // or signed out), and the free summary is then the answer.
  const pending = query.isPlaceholderData && query.fetchStatus !== 'idle'
  const billing = pending ? undefined : query.data
  const failed = query.isError && billing === undefined

  // Stays set once the browser is on its way to Stripe; a page restored from the back-forward cache resets it.
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setLeaving(false)
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  const entitled = billing ? isEntitled(billing) : false
  const canManage = entitled || Boolean(billing?.customerId)
  const action = billing === undefined ? null : canManage ? 'manage' : hasPricingPage ? 'upgrade' : null
  const opening = actions.isCreatingPortal || leaving

  const manage = async () => {
    const result = await actions.startPortal()
    if (result.status === 'failed') {
      if (result.problem) notify.error(problemMessage(tr, result.problem))
      return
    }
    setLeaving(true)
  }

  return (
    <ItemGroup title={title} data-testid="billing-section">
      {children}
      <PlanRows billing={billing} pending={pending} failed={failed} />

      {failed && (
        <Item data-testid="billing-error">
          <ItemMedia><Icon name="circle-exclamation-point" size={20} className={styles.error} /></ItemMedia>
          <ItemContent><ItemDescription>{t('web.billing.loadError')}</ItemDescription></ItemContent>
          <ItemActions>
            <Button preset="outline" size="sm" loading={query.isFetching} onClick={() => void query.refetch()}>
              {t('web.billing.retry')}
            </Button>
          </ItemActions>
        </Item>
      )}

      {billing?.cancelAtPeriodEnd && (
        <Item>
          <ItemMedia><Icon name="triangle-exclamation-point" size={20} className={styles.warning} /></ItemMedia>
          <ItemContent><ItemDescription>{t('web.billing.scheduledToEnd')}</ItemDescription></ItemContent>
        </Item>
      )}
      {billing?.status === 'past_due' && (
        <Item>
          <ItemMedia><Icon name="triangle-exclamation-point" size={20} className={styles.warning} /></ItemMedia>
          <ItemContent><ItemDescription>{t('web.billing.pastDue')}</ItemDescription></ItemContent>
        </Item>
      )}

      {action === 'manage' && (
        <Item onClick={() => void manage()} disabled={opening} aria-busy={opening || undefined} data-testid="billing-manage">
          <ItemContent>
            <ItemTitle className={styles.action}>{opening ? t('web.billing.opening') : t('web.billing.manage')}</ItemTitle>
          </ItemContent>
          <ItemActions><Icon name="chevron-right" size={18} className={styles.action} /></ItemActions>
        </Item>
      )}
      {action === 'upgrade' && (
        // A plain link: the pricing page is another route's, found at run time (`useHasPricingPage`).
        <Item asChild>
          <a href={PRICING_PATH} data-testid="billing-upgrade">
            <ItemContent><ItemTitle className={styles.action}>{t('web.billing.upgrade')}</ItemTitle></ItemContent>
            <ItemActions><Icon name="chevron-right" size={18} className={styles.action} /></ItemActions>
          </a>
        </Item>
      )}
    </ItemGroup>
  )
}

/** Plan, renewal and status: skeleton values while the summary loads, a placeholder when it failed. */
function PlanRows({ billing, pending = false, failed = false }: { billing: BillingSummary | undefined; pending?: boolean; failed?: boolean }) {
  const { t, i18n } = useTranslation()
  const value = (content: ReactNode) => (pending ? <Skeleton width={72} height="1em" /> : failed ? '—' : content)
  return (
    <>
      <Item>
        <ItemContent><ItemTitle>{t('web.billing.plan')}</ItemTitle></ItemContent>
        <ItemActions>
          <ItemDescription>{value(billing ? planLabel(billing, t('web.billing.free')) : null)}</ItemDescription>
        </ItemActions>
      </Item>
      <Item>
        <ItemContent><ItemTitle>{t('web.billing.renews')}</ItemTitle></ItemContent>
        <ItemActions>
          <ItemDescription>{value(formatPeriodEnd(billing, i18n.language, date => t('web.billing.endsOn', { date })))}</ItemDescription>
        </ItemActions>
      </Item>
      <Item>
        <ItemContent><ItemTitle>{t('web.billing.status')}</ItemTitle></ItemContent>
        <ItemActions>
          <ItemDescription className={statusClass(billing)} data-testid="billing-status">
            {value(t(`web.billing.statuses.${billing?.status ?? 'free'}`))}
          </ItemDescription>
        </ItemActions>
      </Item>
    </>
  )
}

const FREE_SUMMARY: BillingSummary = freeBillingSummary({ sourceUpdatedAt: new Date(0).toISOString() })

function planLabel(billing: BillingSummary, free: string): string {
  return billing.planId === FREE_PLAN_ID ? free : billing.planLabel
}

function statusClass(billing: BillingSummary | undefined): string | undefined {
  if (!billing) return undefined
  if (isEntitled(billing) && billing.status !== 'past_due') return styles.success
  if (billing.status === 'past_due') return styles.warning
  return undefined
}

function formatPeriodEnd(billing: BillingSummary | undefined, language: string, ends: (date: string) => string): string {
  const iso = billing?.currentPeriodEnd
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const formatted = date.toLocaleDateString(language, { month: 'short', day: 'numeric', year: 'numeric' })
  return billing?.cancelAtPeriodEnd ? ends(formatted) : formatted
}
