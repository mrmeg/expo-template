import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'

import Config from '@/client/config'
import { isAuthEnabled } from '@/client/features/app/isAuthEnabled'
import { useAuthStore } from '@/client/features/auth/stores/authStore'
import { useBillingActions, type BillingActionResult } from '@/client/features/billing/hooks/useBillingActions'
import { useBillingSummary } from '@/client/features/billing/hooks/useBillingSummary'
import { derivePricingPlan, type PlanDisplay } from '@/client/features/billing/lib/pricing'
import type { BillingProblem } from '@/client/features/billing/lib/problem'
import { FREE_PLAN_ID, type BillingInterval, type BillingSummary, type PlanDefinition } from '@/client/features/billing/types'

import { Badge, Button, Icon, notify, SectionHeader, Separator, Text, ToggleGroup, ToggleGroupItem } from '@mrmeg/web-ui'

import styles from './PricingPage.module.css'

const DEMO_CATALOG: readonly PlanDefinition[] = [
  {
    id: 'free',
    label: 'Free',
    stripePriceIdMonth: null,
    stripePriceIdYear: null,
    features: ['Up to 3 projects', 'Basic analytics', 'Community support'],
  },
  {
    id: 'pro',
    label: 'Pro',
    stripePriceIdMonth: 'price_demo_pro_month',
    stripePriceIdYear: 'price_demo_pro_year',
    features: [
      'Unlimited projects',
      'Advanced analytics',
      'Priority support',
      'Custom domains',
      'Team collaboration',
    ],
  },
  {
    id: 'enterprise',
    label: 'Enterprise',
    stripePriceIdMonth: 'price_demo_enterprise_month',
    stripePriceIdYear: 'price_demo_enterprise_year',
    features: [
      'Unlimited projects',
      'Advanced analytics',
      'Dedicated support',
      'Custom domains',
      'Team collaboration',
      'White-label branding',
    ],
  },
]

const PLAN_DISPLAY: Record<string, Record<BillingInterval, PlanDisplay>> = {
  free: {
    month: { price: '$0' },
    year: { price: '$0' },
  },
  pro: {
    month: { price: '$19', highlighted: true },
    year: { price: '$180', highlighted: true, badge: 'Save 20%' },
  },
  enterprise: {
    month: { price: '$49' },
    year: { price: '$468', badge: 'Save 20%' },
  },
}

function messagesForProblem(problem: BillingProblem): string[] {
  switch (problem.kind) {
    case 'unauthorized':
      return ['Sign in to continue.']
    case 'billing-disabled':
      return ["Billing isn't enabled in this environment."]
    case 'no-customer':
      return ["We couldn't find a Stripe customer for your account yet."]
    case 'configuration-missing':
      return ["This plan isn't configured for the selected interval.", problem.message].filter((m): m is string => Boolean(m))
    case 'unknown-plan':
      return ["This plan isn't available right now."]
    case 'billing-conflict':
      return ['Your account is linked to multiple Stripe customers. Contact support.']
    case 'bad-request':
      return [problem.message || "We couldn't process that request."]
    case 'network-error':
      return ['Connection interrupted. Try again.']
    case 'server-error':
    default:
      return [problem.message || 'Something went wrong. Please try again.']
  }
}

function announceResult(result: BillingActionResult): void {
  if (result.status === 'failed' && result.problem) {
    const messages = messagesForProblem(result.problem)
    notify.error(messages[0] ?? 'Something went wrong.', {
      messages: messages.slice(1),
      duration: 4000,
    })
    return
  }
  if (result.status === 'cancel') {
    notify.info('Checkout canceled. No charge was made.', { duration: 2500 })
  }
}

function PricingContent({ summary }: { summary: BillingSummary | undefined }) {
  const router = useRouter()
  const [interval, setInterval] = useState<BillingInterval>('month')
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null)
  const authState = useAuthStore(s => s.state)
  const isAuthenticated = authState === 'authenticated'
  const actions = useBillingActions()
  const billingDisabled = !Config.billingEnabled

  async function handleAction(planId: string, action: 'upgrade' | 'manage'): Promise<void> {
    if (!isAuthEnabled()) {
      notify.info('Sign-in is not configured in this environment.', { duration: 3000 })
      return
    }
    if (!isAuthenticated) {
      notify.info('Sign in to choose a plan.', { duration: 2500 })
      void router.navigate({ to: '/profile' })
      return
    }

    setPendingPlanId(planId)
    try {
      const result = action === 'manage'
        ? await actions.startPortal()
        : await actions.startCheckout({ planId, interval })
      announceResult(result)
    } finally {
      setPendingPlanId(null)
    }
  }

  const plans = DEMO_CATALOG.map((plan) => {
    const display = PLAN_DISPLAY[plan.id]?.[interval] ?? { price: '—' }
    const envDisabledReason = billingDisabled && plan.id !== FREE_PLAN_ID
      ? 'Billing is not enabled in this environment.'
      : undefined

    const derived = derivePricingPlan({
      plan,
      summary,
      interval,
      display,
      loading: pendingPlanId === plan.id,
      disabledReason: envDisabledReason,
      isAuthenticated,
      onSelect: () => {
        if (derived.isCurrent) return
        if (derived.actionState === 'upgrade' && plan.id === FREE_PLAN_ID) {
          notify.info("You're already on the free plan.", { duration: 2500 })
          return
        }
        const action = derived.actionState === 'manage' || derived.actionState === 'downgrade-disabled'
          ? 'manage'
          : 'upgrade'
        void handleAction(plan.id, action)
      },
    })

    return derived
  })

  return (
    <div className={styles.screen} data-testid="pricing-screen">
      <div className={styles.header}>
        <SectionHeader
          as="h1"
          align="center"
          title="Choose your plan"
          description={
            billingDisabled
              ? 'Billing is disabled in this environment, so the buttons are preview-only.'
              : 'Start free, upgrade when you need more.'
          }
        />
      </div>

      <div className={styles.toggle}>
        <ToggleGroup
          type="single"
          variant="outline"
          value={interval}
          onValueChange={(value) => {
            if (value === 'year' || value === 'month') setInterval(value)
          }}
          aria-label="Billing interval"
        >
          <ToggleGroupItem value="month">Monthly</ToggleGroupItem>
          <ToggleGroupItem value="year">Yearly</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className={styles.plans}>
        {plans.map((plan, index) => (
          <div key={plan.name} className={styles.planSection}>
            {index > 0 && <Separator />}
            <div>
              <div className={styles.planHeader}>
                <div className={styles.planNameRow}>
                  <Text
                    as="h2"
                    size="lg"
                    weight="bold"
                    className={plan.highlighted ? styles.planNameHighlighted : undefined}
                  >
                    {plan.name}
                  </Text>
                  {plan.badge && (
                    <Badge variant={plan.highlighted ? 'default' : 'outline'}>
                      {plan.badge}
                    </Badge>
                  )}
                </div>
                <div className={styles.priceRow}>
                  <Text as="span" size="display" weight="bold">{plan.price}</Text>
                  {plan.period && (
                    <Text as="span" size="base" tone="dim" className={styles.period}>
                      /{plan.period}
                    </Text>
                  )}
                </div>
              </div>

              <div className={styles.features}>
                {plan.features.map(feature => (
                  <div key={feature.label} className={styles.featureRow}>
                    <Icon
                      name={feature.included ? 'check' : 'x'}
                      size={16}
                      className={feature.included ? styles.featureIncludedIcon : styles.featureExcludedIcon}
                    />
                    <Text as="span" size="base" tone={feature.included ? 'default' : 'dim'}>
                      {feature.label}
                    </Text>
                  </div>
                ))}
              </div>

              <Button
                preset={plan.isCurrent ? 'outline' : plan.highlighted ? 'default' : 'outline'}
                fullWidth
                disabled={plan.isCurrent || Boolean(plan.disabledReason) || plan.loading}
                loading={plan.loading}
                onClick={plan.onSelect}
              >
                {plan.actionLabel ?? (plan.isCurrent ? 'Current plan' : `Choose ${plan.name}`)}
              </Button>
              {plan.disabledReason && !plan.isCurrent && (
                <Text size="sm" tone="dim" align="center" className={styles.disabledReason}>
                  {plan.disabledReason}
                </Text>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className={styles.footer}>
        <Text size="sm" tone="dim" align="center">
          Subscriptions are processed by Stripe. You can cancel any time from your account.
        </Text>
      </div>
    </div>
  )
}

function LivePricingPage() {
  const billingQuery = useBillingSummary()
  return <PricingContent summary={billingQuery.data} />
}

export function PricingPage() {
  return Config.billingEnabled ? <LivePricingPage /> : <PricingContent summary={undefined} />
}
