import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { BillingReturnPage, parseReturnStatus, type ReturnStatus } from '~/features/billing/BillingReturnPage'

type ReturnSearch = { status?: Exclude<ReturnStatus, 'unknown'> }

export const Route = createFileRoute('/billing/return')({
  // An unknown or missing status becomes `undefined` rather than `status=unknown`, so a bare
  // /billing/return renders without a canonicalizing redirect. The key stays (as undefined)
  // because the router merges the raw search under the validated one, so an omitted key
  // would let `status=bogus` through.
  validateSearch: (search: Record<string, unknown>): ReturnSearch => {
    const status = parseReturnStatus(search.status)
    return { status: status === 'unknown' ? undefined : status }
  },
  head: ({ match }) => pageHead(match.context.i18n, 'web.billing.return.pageTitle'),
  component: BillingReturnRoute,
})

function BillingReturnRoute() {
  return <BillingReturnPage status={Route.useSearch().status ?? 'unknown'} />
}
