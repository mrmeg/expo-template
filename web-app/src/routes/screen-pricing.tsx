import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { PricingPage } from '~/features/templates/PricingPage'

export const Route = createFileRoute('/screen-pricing')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.pricing.title', 'web.templates.routes.pricing.description'),
  component: PricingPage,
})
