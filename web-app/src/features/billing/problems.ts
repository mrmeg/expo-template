/**
 * The Expo profile's copy for each billing problem (`messagesForProblem` in
 * `app/(main)/(tabs)/profile.tsx`), through `t()`. The problem union itself is
 * the shared client's (`client/features/billing`).
 */
import type { BillingProblem } from '@/client/features/billing/lib/problem'

import type { TranslateFn } from '@/client/features/auth/components/validators'

export function problemMessage(t: TranslateFn, problem: BillingProblem): string {
  const k = (name: string) => t(`web.billing.problems.${name}`)
  switch (problem.kind) {
    case 'unauthorized':
      return k('unauthorized')
    case 'billing-disabled':
      return k('billingDisabled')
    case 'no-customer':
      return k('noCustomer')
    case 'billing-conflict':
      return k('conflict')
    case 'configuration-missing':
      return problem.message || k('configurationMissing')
    case 'unknown-plan':
      return k('unknownPlan')
    case 'bad-request':
      return problem.message || k('badRequest')
    case 'network-error':
      return k('network')
    case 'server-error':
    default:
      return ('message' in problem && problem.message) || k('server')
  }
}
