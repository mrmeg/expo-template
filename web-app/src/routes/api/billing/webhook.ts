/** `/api/billing/webhook`: Stripe's signed events. The Expo app's route module answers. */
import { createFileRoute } from '@tanstack/react-router'

import * as route from '@/app/api/billing/webhook+api'

export const Route = createFileRoute('/api/billing/webhook')({
  server: {
    handlers: {
      OPTIONS: ({ request }) => route.OPTIONS(request),
      POST: ({ request }) => route.POST(request),
    },
  },
})
